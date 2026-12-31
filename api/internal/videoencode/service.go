// Package videoencode makes a smaller copy of uploaded videos for playback.
// The api queues videos and serves the copies; the optional video encoder
// (cmd/video-encoder) makes them, one at a time. They are stored next to the
// originals, which stay as they are for downloads and exports.
package videoencode

import (
	"context"
	"errors"
	"io"
	"log"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"time"

	"github.com/notomate/notomate/internal/model"
	"github.com/notomate/notomate/internal/storage"
)

const (
	storageRoot = "_video"
	tmpPrefix   = "notomate-video-"
	// maxAttempts stops a video that takes the encoder down with it, e.g. by
	// running out of memory, from doing so after every restart.
	maxAttempts = 2
	// scanInterval is how often to look for newly uploaded videos.
	scanInterval = 5 * time.Second
)

// Exts are the extensions of files treated as videos.
var Exts = []string{".mp4", ".m4v", ".mov", ".webm", ".mkv", ".avi", ".ogv", ".wmv", ".flv", ".mpg", ".mpeg", ".3gp"}

// IsVideo reports whether files with this extension are videos.
func IsVideo(ext string) bool {
	ext = strings.ToLower(ext)
	for _, e := range Exts {
		if e == ext {
			return true
		}
	}
	return false
}

// FileStore is the part of the database the service needs.
type FileStore interface {
	FindFileByName(workspaceID, name string) (model.File, error)
	FindPendingVideos(maxAttempts, limit int) ([]model.File, error)
	UpdateVideoState(id, state string, attempts int) error
	QueueVideos(exts []string) (int, error)
}

type Options struct {
	// TmpDir holds the video being worked on.
	TmpDir string
	// Threads is how many CPU threads to use; 0 is half of the cores, at most 4.
	Threads int
	// MaxBitrate caps the picture's data rate, in megabits per second.
	MaxBitrate float64
	// MaxResolution caps the shorter side in pixels, upright or sideways.
	MaxResolution int
	// Existing also encodes videos uploaded before the api made copies.
	Existing bool
}

type Service struct {
	storage storage.Storage
	files   FileStore
}

func NewService(s storage.Storage, files FileStore) *Service {
	return &Service{storage: s, files: files}
}

// Ready reports whether a file has a copy to play instead.
func (s *Service) Ready(workspaceID, name string) bool {
	if !IsVideo(filepath.Ext(name)) {
		return false
	}
	f, err := s.files.FindFileByName(workspaceID, name)
	return err == nil && f.VideoState == model.VideoStateReady
}

// Open opens the copy of a file. It also returns a name for content type
// detection.
func (s *Service) Open(workspaceID, name string) (io.ReadSeekCloser, string, error) {
	f, err := s.storage.Load(segments(workspaceID, name))
	return f, copyName(name), err
}

// Delete removes the copy of a file, if there is one.
func (s *Service) Delete(workspaceID, name string) {
	if IsVideo(filepath.Ext(name)) {
		// Most videos that are small enough have none; that is expected.
		_ = s.storage.Delete(segments(workspaceID, name))
	}
}

// Run encodes queued videos until ctx is cancelled. Only one process should
// do so: two would work on the same video.
func (s *Service) Run(ctx context.Context, opts Options) error {
	if !installed() {
		return errors.New("ffmpeg and ffprobe are not installed")
	}
	// Written so that NaN fails too.
	if !(opts.MaxBitrate >= 0.1 && opts.MaxBitrate <= 100) {
		return errors.New("VIDEO_COMPRESS_MAX_BITRATE must be a number of Mbps from 0.1 to 100")
	}
	if opts.MaxResolution < 144 || opts.MaxResolution > 4320 {
		return errors.New("VIDEO_COMPRESS_MAX_RESOLUTION must be a whole number from 144 to 4320")
	}
	log.Printf("videoencode: at most %g Mbps and %dp", opts.MaxBitrate, opts.MaxResolution)
	if opts.Threads < 1 {
		// More threads add memory, but hardly any speed.
		opts.Threads = min(4, max(1, runtime.NumCPU()/2))
	}
	if err := os.MkdirAll(opts.TmpDir, 0o755); err != nil {
		return err
	}
	// Left behind by a process that was killed.
	old, _ := filepath.Glob(filepath.Join(opts.TmpDir, tmpPrefix+"*"))
	for _, dir := range old {
		_ = os.RemoveAll(dir)
	}

	ticker := time.NewTicker(scanInterval)
	defer ticker.Stop()
	queueExisting := opts.Existing
	for {
		if queueExisting {
			// Fails until the api has migrated the database.
			n, err := s.files.QueueVideos(Exts)
			if err != nil {
				log.Printf("videoencode: queue existing videos: %v", err)
			} else {
				queueExisting = false
				log.Printf("videoencode: queued %d existing videos", n)
			}
		}
		s.encodePending(ctx, opts)
		select {
		case <-ctx.Done():
			return nil
		case <-ticker.C:
		}
	}
}

func (s *Service) encodePending(ctx context.Context, opts Options) {
	for ctx.Err() == nil {
		files, err := s.files.FindPendingVideos(maxAttempts, 1)
		if err != nil {
			log.Printf("videoencode: find videos: %v", err)
			return
		}
		if len(files) == 0 {
			return
		}
		f := files[0]
		// Counted before the work, as the work may not get to an end.
		if err := s.files.UpdateVideoState(f.ID, model.VideoStatePending, f.VideoAttempts+1); err != nil {
			log.Printf("videoencode: %s: %v", f.Name, err)
			return
		}
		state, err := s.process(ctx, f, opts)
		attempts := f.VideoAttempts + 1
		if ctx.Err() != nil {
			// Stopped by a shutdown, which isn't the video's fault.
			state, attempts = model.VideoStatePending, f.VideoAttempts
		} else if err != nil {
			log.Printf("videoencode: %s plays as uploaded: %v", f.Name, err)
			state = model.VideoStateFailed
		}
		if err := s.files.UpdateVideoState(f.ID, state, attempts); err != nil {
			log.Printf("videoencode: %s: %v", f.Name, err)
			return
		}
		if state == model.VideoStateReady {
			// Deleted in the meantime: nothing else would remove the copy.
			if _, err := s.files.FindFileByName(f.WorkspaceID, f.Name); err != nil {
				s.Delete(f.WorkspaceID, f.Name)
			}
		}
	}
}

// process makes the copy of a video, unless the original is good as it is.
func (s *Service) process(ctx context.Context, f model.File, opts Options) (string, error) {
	dir, err := os.MkdirTemp(opts.TmpDir, tmpPrefix)
	if err != nil {
		return "", err
	}
	defer os.RemoveAll(dir)

	src, err := s.localCopy(f, dir)
	if err != nil {
		return "", err
	}
	info, err := probe(ctx, src)
	if errors.Is(err, errNoVideo) {
		return model.VideoStateOriginal, nil
	}
	if err != nil {
		return "", err
	}
	if info.smallEnough(opts) {
		return model.VideoStateOriginal, nil
	}

	started := time.Now()
	dst := filepath.Join(dir, "out.mp4")
	if err := encode(ctx, src, dst, info, opts); err != nil {
		return "", err
	}
	out, err := os.Open(dst)
	if err != nil {
		return "", err
	}
	defer out.Close()
	stat, err := out.Stat()
	if err != nil {
		return "", err
	}
	if info.playsEverywhere() && stat.Size() > f.Size*9/10 {
		return model.VideoStateOriginal, nil
	}
	if err := s.storage.Save(segments(f.WorkspaceID, f.Name), out); err != nil {
		s.Delete(f.WorkspaceID, f.Name)
		return "", err
	}
	log.Printf("videoencode: %s: %d KB to %d KB in %s", f.Name, f.Size>>10, stat.Size()>>10, time.Since(started).Round(time.Second))
	return model.VideoStateReady, nil
}

// localCopy returns the path of the original for ffmpeg to read. Local
// storage has one already; from S3 it is downloaded into dir.
func (s *Service) localCopy(f model.File, dir string) (string, error) {
	r, err := s.storage.Load([]string{f.WorkspaceID, f.Name})
	if err != nil {
		return "", err
	}
	defer r.Close()
	if file, ok := r.(*os.File); ok {
		return file.Name(), nil
	}
	path := filepath.Join(dir, "in")
	w, err := os.Create(path)
	if err != nil {
		return "", err
	}
	if _, err := io.Copy(w, r); err != nil {
		w.Close()
		return "", err
	}
	return path, w.Close()
}

func segments(workspaceID, name string) []string {
	return []string{storageRoot, workspaceID, copyName(name)}
}

func copyName(name string) string {
	return name + ".mp4"
}
