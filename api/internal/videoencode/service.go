// Package videoencode makes a smaller copy of uploaded videos for playback.
// Videos are encoded one at a time in the background and stored next to the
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
	// maxAttempts stops a video that takes the api down with it, e.g. by
	// running out of memory, from doing so after every restart.
	maxAttempts = 2
	// scanInterval picks up videos that another api instance queued.
	scanInterval = 5 * time.Minute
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
	// Existing also encodes videos uploaded before the api made copies.
	Existing bool
}

type Service struct {
	storage storage.Storage
	files   FileStore
	wake    chan struct{}
}

func NewService(s storage.Storage, files FileStore) *Service {
	return &Service{storage: s, files: files, wake: make(chan struct{}, 1)}
}

// Wake tells the service that a video was queued.
func (s *Service) Wake() {
	select {
	case s.wake <- struct{}{}:
	default:
	}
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

// Start encodes queued videos in the background until ctx is cancelled.
// Without ffmpeg they stay queued, and play as uploaded.
func (s *Service) Start(ctx context.Context, opts Options) {
	if !installed() {
		log.Print("videoencode: ffmpeg is not installed, videos play as uploaded")
		return
	}
	if opts.Threads < 1 {
		// More threads add memory, but hardly any speed.
		opts.Threads = min(4, max(1, runtime.NumCPU()/2))
	}
	if err := os.MkdirAll(opts.TmpDir, 0o755); err != nil {
		log.Printf("videoencode: %v, videos play as uploaded", err)
		return
	}
	// Left behind by an api that was killed.
	old, _ := filepath.Glob(filepath.Join(opts.TmpDir, tmpPrefix+"*"))
	for _, dir := range old {
		_ = os.RemoveAll(dir)
	}
	if opts.Existing {
		if n, err := s.files.QueueVideos(Exts); err != nil {
			log.Printf("videoencode: queue existing videos: %v", err)
		} else if n > 0 {
			log.Printf("videoencode: queued %d existing videos", n)
		}
	}
	go func() {
		ticker := time.NewTicker(scanInterval)
		defer ticker.Stop()
		for {
			s.encodePending(ctx, opts)
			select {
			case <-ctx.Done():
				return
			case <-s.wake:
			case <-ticker.C:
			}
		}
	}()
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
	if info.smallEnough() {
		return model.VideoStateOriginal, nil
	}

	started := time.Now()
	dst := filepath.Join(dir, "out.mp4")
	if err := encode(ctx, src, dst, info, opts.Threads); err != nil {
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
