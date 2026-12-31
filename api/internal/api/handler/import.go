package handler

import (
	"context"
	"errors"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"runtime/debug"
	"sync"
	"time"

	"github.com/labstack/echo/v4"
	tusd "github.com/tus/tusd/v2/pkg/handler"

	"github.com/notomate/notomate/internal/config"
	"github.com/notomate/notomate/internal/model"
	"github.com/notomate/notomate/internal/noteimport"
	"github.com/notomate/notomate/internal/util"
)

const (
	importRunning = "running"
	importDone    = "done"
	importFailed  = "failed"

	// How long the outcome of an import can be asked for.
	importKeep = time.Hour
	// Each may hold hundreds of megabytes of text in memory.
	importsAtOnce = 2
)

// ImportStatus is what the client sees of an import.
type ImportStatus struct {
	Status string `json:"status"`
	// Error is "not_archive", "no_notes", "too_large" or "failed".
	Error string `json:"error,omitempty"`
	noteimport.Result
}

type importJob struct {
	workspaceID, userID string
	status              ImportStatus
	finished            time.Time
}

// importJobs holds the running and recent imports. They are lost when the api
// restarts, which also ends the running ones, before they created any note.
type importJobs struct {
	mu    sync.Mutex
	jobs  map[string]*importJob
	slots chan struct{}
}

func newImportJobs() *importJobs {
	return &importJobs{jobs: map[string]*importJob{}, slots: make(chan struct{}, importsAtOnce)}
}

func (j *importJobs) add(workspaceID, userID string) string {
	j.mu.Lock()
	defer j.mu.Unlock()
	for id, job := range j.jobs {
		if !job.finished.IsZero() && time.Since(job.finished) > importKeep {
			delete(j.jobs, id)
		}
	}
	id := util.NewId()
	j.jobs[id] = &importJob{workspaceID: workspaceID, userID: userID, status: ImportStatus{Status: importRunning}}
	return id
}

func (j *importJobs) finish(id string, status ImportStatus) {
	j.mu.Lock()
	defer j.mu.Unlock()
	j.jobs[id].status, j.jobs[id].finished = status, time.Now()
}

func (j *importJobs) find(id, workspaceID, userID string) (ImportStatus, bool) {
	j.mu.Lock()
	defer j.mu.Unlock()
	job := j.jobs[id]
	if job == nil || job.workspaceID != workspaceID || job.userID != userID {
		return ImportStatus{}, false
	}
	return job.status, true
}

// GetImport reports how an import the user started is doing.
func (h Handler) GetImport(c echo.Context) error {
	user := c.Get("user").(model.User)
	status, ok := h.imports.find(c.Param("id"), c.Param("workspaceId"), user.ID)
	if !ok {
		return echo.NewHTTPError(http.StatusNotFound, "import not found")
	}
	return c.JSON(http.StatusOK, status)
}

// startImport imports a finished upload in the background, as a large one
// takes longer than a request may, and then removes it.
func (r *ResumableUploads) startImport(ctx context.Context, upload tusd.Upload, info tusd.FileInfo, user model.User) string {
	id := r.h.imports.add(info.MetaData["workspaceId"], user.ID)
	go func() {
		r.h.imports.slots <- struct{}{}
		defer func() { <-r.h.imports.slots }()
		status := r.runImport(info, user)
		if err := r.store.AsTerminatableUpload(upload).Terminate(ctx); err != nil {
			log.Printf("import: failed to remove staged upload %s: %v", info.ID, err)
		}
		r.h.imports.finish(id, status)
	}()
	return id
}

func (r *ResumableUploads) runImport(info tusd.FileInfo, user model.User) (status ImportStatus) {
	workspaceID := info.MetaData["workspaceId"]
	fail := func(err error) ImportStatus {
		code := "failed"
		switch {
		case errors.Is(err, noteimport.ErrNotArchive):
			code = "not_archive"
		case errors.Is(err, noteimport.ErrNoNotes):
			code = "no_notes"
		case errors.Is(err, noteimport.ErrTooLarge):
			code = "too_large"
		default:
			log.Printf("import into workspace %s: %v", workspaceID, err)
		}
		return ImportStatus{Status: importFailed, Error: code}
	}
	// Outside a request, a panic would take the whole api down.
	defer func() {
		if p := recover(); p != nil {
			status = fail(fmt.Errorf("panic: %v\n%s", p, debug.Stack()))
		}
	}()

	// They may have been removed since the upload began.
	if !r.h.isUserWorkspaceMember(user.ID, workspaceID) {
		return fail(errors.New("no longer a member"))
	}
	f, err := os.Open(filepath.Join(r.dir, info.ID))
	if err != nil {
		return fail(err)
	}
	defer f.Close()
	result, err := noteimport.Run(f, info.Size, info.MetaData["filename"], noteimport.Target{
		DB: r.h.db, WorkspaceID: workspaceID, UserID: user.ID,
		Visibility:  info.MetaData["visibility"],
		MaxFileSize: config.C.GetInt64(config.UPLOAD_MAX_SIZE),
		SaveFile: func(name string, size int64, src io.Reader) (model.File, error) {
			return r.h.persistWorkspaceFile(workspaceID, user, name, size, src)
		},
		DeleteFile: r.h.discardWorkspaceFile,
	})
	if err != nil {
		return fail(err)
	}
	return ImportStatus{Status: importDone, Result: result}
}

func (h Handler) discardWorkspaceFile(f model.File) {
	if err := h.db.DeleteFile(model.FileFilter{WorkspaceID: f.WorkspaceID, ID: f.ID}); err != nil {
		log.Printf("discard file %s: %v", f.ID, err)
		return
	}
	if err := h.storage.Delete([]string{f.WorkspaceID, f.Name}); err != nil {
		log.Printf("discard file %s: %v", f.Name, err)
	}
	h.videos.Delete(f.WorkspaceID, f.Name)
}
