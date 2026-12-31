package videoencode

import (
	"bytes"
	"context"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"testing"

	"github.com/notomate/notomate/internal/model"
	"github.com/notomate/notomate/internal/storage"
	"github.com/notomate/notomate/internal/storage/localfile"
)

type fakeFiles struct{ file *model.File }

func (f *fakeFiles) FindFileByName(_, name string) (model.File, error) {
	if f.file == nil || f.file.Name != name {
		return model.File{}, os.ErrNotExist
	}
	return *f.file, nil
}

func (f *fakeFiles) FindPendingVideos(maxAttempts, _ int) ([]model.File, error) {
	if f.file == nil || f.file.VideoState != model.VideoStatePending || f.file.VideoAttempts >= maxAttempts {
		return nil, nil
	}
	return []model.File{*f.file}, nil
}

func (f *fakeFiles) UpdateVideoState(_, state string, attempts int) error {
	if f.file != nil {
		f.file.VideoState, f.file.VideoAttempts = state, attempts
	}
	return nil
}

func (f *fakeFiles) QueueVideos([]string) (int, error) { return 0, nil }

// remote hides that files are on the local disk, as with S3.
type remote struct{ storage.Storage }

func (r remote) Load(segments []string) (io.ReadSeekCloser, error) {
	f, err := r.Storage.Load(segments)
	return struct{ io.ReadSeekCloser }{f}, err
}

func newService(t *testing.T, name string, data []byte) (*Service, *fakeFiles, Options) {
	t.Helper()
	if !installed() {
		t.Skip("ffmpeg is not installed")
	}
	s := localfile.NewLocalFileStorage(filepath.ToSlash(t.TempDir()) + "/")
	if err := s.Save([]string{"ws", name}, bytes.NewReader(data)); err != nil {
		t.Fatal(err)
	}
	files := &fakeFiles{&model.File{ID: "1", WorkspaceID: "ws", Name: name, Size: int64(len(data)), VideoState: model.VideoStatePending}}
	return NewService(s, files), files, Options{TmpDir: t.TempDir(), Threads: 2, MaxBitrate: 5, MaxResolution: 1080}
}

func video(t *testing.T, ext string, args ...string) []byte {
	t.Helper()
	if !installed() {
		t.Skip("ffmpeg is not installed")
	}
	path := filepath.Join(t.TempDir(), "v"+ext)
	out, err := exec.Command("ffmpeg", append(append([]string{"-v", "error"}, args...), path)...).CombinedOutput()
	if err != nil {
		t.Fatalf("%v: %s", err, out)
	}
	data, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	return data
}

func TestEncodesLargeVideo(t *testing.T) {
	// Upright, larger than 1080p, with an odd side after scaling.
	data := video(t, ".mov", "-f", "lavfi", "-i", "testsrc2=s=1442x2562:d=1", "-f", "lavfi", "-i", "sine=d=1",
		"-c:v", "libx264", "-preset", "ultrafast", "-qp", "5", "-metadata", "location=+25.0+121.5/")
	s, files, opts := newService(t, "a.mov", data)
	s.storage = remote{s.storage}

	s.encodePending(context.Background(), opts)
	if files.file.VideoState != model.VideoStateReady || !s.Ready("ws", "a.mov") {
		t.Fatalf("state %q", files.file.VideoState)
	}
	f, name, err := s.Open("ws", "a.mov")
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	if name != "a.mov.mp4" {
		t.Errorf("name %q", name)
	}
	encoded, _ := io.ReadAll(f)
	if len(encoded) >= len(data) {
		t.Errorf("%d bytes from %d", len(encoded), len(data))
	}
	if moov, mdat := bytes.Index(encoded, []byte("moov")), bytes.Index(encoded, []byte("mdat")); moov < 0 || moov > mdat {
		t.Errorf("index at %d, data at %d", moov, mdat)
	}
	if bytes.Contains(encoded, []byte("+25.0")) {
		t.Error("the copy tells where the video was taken")
	}
	path := filepath.Join(t.TempDir(), "out")
	if err := os.WriteFile(path, encoded, 0o600); err != nil {
		t.Fatal(err)
	}
	info, err := probe(context.Background(), path)
	if err != nil || info.codec != "h264" || info.pixFmt != "yuv420p" || info.width != 1080 || info.height%2 != 0 {
		t.Errorf("%+v err %v", info, err)
	}
	if left, _ := os.ReadDir(opts.TmpDir); len(left) > 0 {
		t.Errorf("left %v behind", left)
	}

	s.Delete("ws", "a.mov")
	if f, _, err := s.Open("ws", "a.mov"); err == nil {
		f.Close()
		t.Error("the copy was not deleted")
	}
}

func TestFollowsLimits(t *testing.T) {
	data := video(t, ".mp4", "-f", "lavfi", "-i", "testsrc2=s=1280x720:d=5,noise=alls=40:allf=t",
		"-c:v", "libx264", "-preset", "ultrafast", "-qp", "15", "-pix_fmt", "yuv420p")
	s, files, opts := newService(t, "a.mp4", data)
	opts.MaxBitrate, opts.MaxResolution = 0.8, 480
	s.encodePending(context.Background(), opts)
	if files.file.VideoState != model.VideoStateReady {
		t.Fatalf("state %q", files.file.VideoState)
	}
	f, _, err := s.Open("ws", "a.mp4")
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	path := f.(*os.File).Name()
	info, err := probe(context.Background(), path)
	// The buffer allows a little more in a clip this short.
	if err != nil || info.height != 480 || info.bitrate > 1_300_000 {
		t.Errorf("%+v err %v", info, err)
	}
	out, err := exec.Command("ffprobe", "-v", "error", "-skip_frame", "nokey", "-select_streams", "v", "-show_entries", "frame=pts_time", "-of", "csv=p=0", path).Output()
	if n := bytes.Count(out, []byte("\n")); err != nil || n < 3 {
		t.Errorf("%d frames to start from: %s err %v", n, out, err)
	}
}

func TestRefusesBadLimits(t *testing.T) {
	s, _, opts := newService(t, "a.mp4", nil)
	for _, change := range []func(*Options){
		func(o *Options) { o.MaxBitrate = 0 },
		func(o *Options) { o.MaxBitrate = 5000 },
		func(o *Options) { o.MaxResolution = 0 },
	} {
		bad := opts
		change(&bad)
		if s.Run(context.Background(), bad) == nil {
			t.Errorf("accepted %+v", bad)
		}
	}
}

func TestEncodesHDR(t *testing.T) {
	data := video(t, ".mov", "-f", "lavfi", "-i", "testsrc2=s=320x240:d=1", "-vf", "format=yuv420p10le",
		"-c:v", "libx265", "-x265-params", "log-level=error:colorprim=bt2020:transfer=arib-std-b67:colormatrix=bt2020nc",
		"-color_primaries", "bt2020", "-color_trc", "arib-std-b67", "-colorspace", "bt2020nc")
	s, files, opts := newService(t, "a.mov", data)
	s.encodePending(context.Background(), opts)
	if files.file.VideoState != model.VideoStateReady {
		t.Fatalf("state %q", files.file.VideoState)
	}
}

func TestKeepsSmallVideo(t *testing.T) {
	s, files, opts := newService(t, "a.mp4", video(t, ".mp4", "-f", "lavfi", "-i", "color=s=320x240:d=1", "-c:v", "libx264", "-pix_fmt", "yuv420p"))
	s.encodePending(context.Background(), opts)
	if files.file.VideoState != model.VideoStateOriginal || s.Ready("ws", "a.mp4") {
		t.Fatalf("state %q", files.file.VideoState)
	}
}

// An upload named like a video must not make ffmpeg open other files.
func TestRefusesPlaylist(t *testing.T) {
	if !installed() {
		t.Skip("ffmpeg is not installed")
	}
	secret := filepath.Join(t.TempDir(), "secret.ts")
	if err := os.WriteFile(secret, video(t, ".ts", "-f", "lavfi", "-i", "color=s=320x240:d=1"), 0o600); err != nil {
		t.Fatal(err)
	}
	for _, playlist := range []string{
		"#EXTM3U\n#EXT-X-TARGETDURATION:1\n#EXTINF:1,\nfile://" + secret + "\n#EXT-X-ENDLIST\n",
		"ffconcat version 1.0\nfile '" + secret + "'\n",
	} {
		s, files, opts := newService(t, "a.mp4", []byte(playlist))
		s.encodePending(context.Background(), opts)
		if files.file.VideoState != model.VideoStateFailed {
			t.Errorf("state %q for %q", files.file.VideoState, playlist)
		}
	}
}

func TestShutdownDoesNotCount(t *testing.T) {
	s, files, opts := newService(t, "a.mp4", []byte("x"))
	ctx, cancel := context.WithCancel(context.Background())
	s.files = cancelling{files, cancel}
	s.encodePending(ctx, opts)
	if files.file.VideoState != model.VideoStatePending || files.file.VideoAttempts != 0 {
		t.Fatalf("%+v", files.file)
	}
}

// cancelling shuts down as soon as the work on a video begins.
type cancelling struct {
	*fakeFiles
	cancel func()
}

func (c cancelling) UpdateVideoState(id, state string, attempts int) error {
	c.cancel()
	return c.fakeFiles.UpdateVideoState(id, state, attempts)
}
