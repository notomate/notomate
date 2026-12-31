package handler

import (
	"bufio"
	"crypto/sha256"
	"encoding/hex"
	"io"
	"log"
	"math/rand"
	"net/http"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"github.com/labstack/echo/v4"
	"github.com/notomate/notomate/internal/imagevariant"
	"github.com/notomate/notomate/internal/model"
	"github.com/notomate/notomate/internal/notefile"
	"github.com/notomate/notomate/internal/util"
	"github.com/notomate/notomate/internal/videoencode"
)

func (h Handler) Upload(c echo.Context) error {
	workspaceId := c.Param("workspaceId")
	if workspaceId == "" {
		return echo.NewHTTPError(http.StatusBadRequest, "Workspace id is required")
	}
	file, err := c.FormFile("file")
	if err != nil {
		return c.String(http.StatusBadRequest, "")
	}

	f, err := file.Open()
	if err != nil {
		return c.String(http.StatusInternalServerError, "")
	}
	defer f.Close()

	user := c.Get("user").(model.User)
	fileModel, err := h.persistWorkspaceFile(workspaceId, user, file.Filename, file.Size, f)
	if err != nil {
		return c.String(http.StatusInternalServerError, "failed to save file")
	}

	return c.JSON(http.StatusOK, echo.Map{
		"id":            fileModel.ID,
		"filename":      fileModel.Name,
		"original_name": fileModel.OriginalFilename,
		"size":          fileModel.Size,
		"ext":           fileModel.Ext,
		"width":         fileModel.Width,
		"height":        fileModel.Height,
		"created_at":    fileModel.CreatedAt,
		"updated_at":    fileModel.UpdatedAt,
	})
}

// persistWorkspaceFile writes r into workspace storage under a generated
// name and records it in the files table. Shared by the multipart upload and
// the resumable (tus) upload.
func (h Handler) persistWorkspaceFile(workspaceId string, user model.User, originalName string, size int64, r io.Reader) (model.File, error) {
	ext := filepath.Ext(originalName)
	// Long enough for an import, which saves thousands of files in a second.
	newFileName := time.Now().Format("20060102150405") + "_" + randStringRunes(12) + ext

	// Peek at the head of images for their dimensions; Save then reads the
	// same buffered stream, so the file is still read only once.
	var width, height *int
	if imagevariant.IsProbeable(ext) {
		br := bufio.NewReaderSize(r, imagevariant.ProbeBytes)
		header, _ := br.Peek(imagevariant.ProbeBytes)
		w, h, ok := imagevariant.ProbeDimensions(header)
		if !ok {
			w, h = 0, 0
		}
		width, height = &w, &h
		r = br
	}

	if err := h.storage.Save([]string{workspaceId, newFileName}, r); err != nil {
		return model.File{}, err
	}

	now := time.Now().Format(time.RFC3339)
	fileModel := model.File{
		WorkspaceID:      workspaceId,
		ID:               util.NewId(),
		Name:             newFileName,
		Ext:              ext,
		Size:             size,
		OriginalFilename: originalName,
		Width:            width,
		Height:           height,
		CreatedAt:        now,
		CreatedBy:        user.ID,
		UpdatedAt:        now,
		UpdatedBy:        user.ID,
	}
	if videoencode.IsVideo(ext) {
		fileModel.VideoState = model.VideoStatePending
	}
	if err := h.db.CreateFile(fileModel); err != nil {
		h.storage.Delete([]string{workspaceId, newFileName})
		return model.File{}, err
	}
	if fileModel.VideoState != "" {
		h.videos.Wake()
	}
	return fileModel, nil
}

func (h Handler) Download(c echo.Context) error {
	workspaceId := c.Param("workspaceId")
	filename := c.Param("id")
	if workspaceId == "" || filename == "" {
		return echo.NewHTTPError(http.StatusBadRequest, "Workspace id and filename are required")
	}

	public, allowed := h.fileAccess(c, workspaceId, filename)
	if !allowed {
		return echo.NewHTTPError(http.StatusNotFound, "file not found")
	}

	// ?w= asks for a downscaled copy of an image, ?compressed= for the copy of
	// a video that GetFilePlayback announced.
	var (
		f   io.ReadSeekCloser
		err error
	)
	servedName := filename
	if w, _ := strconv.Atoi(c.QueryParam("w")); w > 0 {
		f, servedName, err = h.images.Variant(workspaceId, filename, w)
	} else if c.QueryParam("compressed") != "" {
		if !h.videos.Ready(workspaceId, filename) {
			return echo.NewHTTPError(http.StatusNotFound, "the video has no compressed copy")
		}
		f, servedName, err = h.videos.Open(workspaceId, filename)
	} else {
		f, err = h.storage.Load([]string{workspaceId, filename})
	}
	if err != nil {
		return err
	}
	defer f.Close()

	if public {
		setImmutableCache(c)
	} else {
		// Members-only: shared caches (a CDN in front) must not keep a copy.
		c.Response().Header().Set("Cache-Control", "private, max-age=31536000, immutable")
	}
	if err := setFileHeaders(c.Response().Header(), servedName, f); err != nil {
		return err
	}
	c.Response().Header().Set("ETag", fileETag(servedName))
	http.ServeContent(c.Response(), c.Request(), servedName, time.Time{}, f)
	return nil
}

// fileETag identifies a stored file, which never changes under its name.
// Browsers only keep the parts of a video they have loaded if it has one.
func fileETag(name string) string {
	sum := sha256.Sum256([]byte(name))
	return `"` + hex.EncodeToString(sum[:16]) + `"`
}

// GetFilePlayback tells a player whether to load the compressed copy of a
// video. The copy has its own URL, so a player that began with the original
// never gets parts of both when the copy is finished in the meantime.
func (h Handler) GetFilePlayback(c echo.Context) error {
	workspaceId := c.Param("workspaceId")
	filename := c.Param("id")
	if _, allowed := h.fileAccess(c, workspaceId, filename); !allowed {
		return echo.NewHTTPError(http.StatusNotFound, "file not found")
	}
	ready := h.videos.Ready(workspaceId, filename)
	if ready {
		c.Response().Header().Set("Cache-Control", "private, max-age=86400")
	} else {
		c.Response().Header().Set("Cache-Control", "no-store")
	}
	return c.JSON(http.StatusOK, echo.Map{"compressed": ready})
}

// fileAccess reports whether a public note uses the file, and whether the
// requester may read it: anyone may read files shown in public notes (their
// content or comments), workspace members may read every workspace file.
// Until the note_files backfill has finished, every file stays readable.
func (h Handler) fileAccess(c echo.Context, workspaceID, fileName string) (public, allowed bool) {
	if !notefile.Complete() {
		return true, true
	}
	public, err := h.db.IsFileInPublicNote(workspaceID, fileName)
	if err != nil {
		log.Printf("check public use of file %s/%s: %v", workspaceID, fileName, err)
	}
	if public {
		return true, true
	}
	user, ok := c.Get("user").(model.User)
	return false, ok && h.isUserWorkspaceMember(user.ID, workspaceID)
}

type FileNoteResponse struct {
	ID         string `json:"id"`
	Title      string `json:"title"`
	Visibility string `json:"visibility"`
	Trashed    bool   `json:"trashed"` // in the requester's trash
}

// GetFileNotes lists the notes a file appears in (content or comments) that
// the requester can see.
func (h Handler) GetFileNotes(c echo.Context) error {
	workspaceId := c.Param("workspaceId")
	user, ok := c.Get("user").(model.User)
	if !ok || !h.isUserWorkspaceMember(user.ID, workspaceId) {
		return echo.NewHTTPError(http.StatusForbidden, "you do not have permission to see this file")
	}

	f, err := h.db.FindFileByID(c.Param("id"))
	if err != nil || f.WorkspaceID != workspaceId {
		return echo.NewHTTPError(http.StatusNotFound, "file not found")
	}

	notes, err := h.db.FindNotesUsingFile(workspaceId, f.Name)
	if err != nil {
		return echo.NewHTTPError(http.StatusInternalServerError, err.Error())
	}

	res := make([]FileNoteResponse, 0, len(notes))
	for _, n := range notes {
		if n.Visibility == "private" && n.CreatedBy != user.ID {
			continue
		}
		if n.DeletedAt != nil && n.CreatedBy != user.ID {
			continue
		}
		res = append(res, FileNoteResponse{ID: n.ID, Title: n.Title, Visibility: n.Visibility, Trashed: n.DeletedAt != nil})
	}
	return c.JSON(http.StatusOK, res)
}

// setImmutableCache lets browsers keep a stored file for good: stored names
// are generated per upload and never overwritten.
func setImmutableCache(c echo.Context) {
	c.Response().Header().Set("Cache-Control", "public, max-age=31536000, immutable")
}

func (h Handler) Delete(c echo.Context) error {
	workspaceId := c.Param("workspaceId")
	id := c.Param("id")
	if workspaceId == "" || id == "" {
		return echo.NewHTTPError(http.StatusBadRequest, "Workspace id and filename are required")
	}
	filter := model.FileFilter{
		WorkspaceID: workspaceId,
		ID:          id,
	}

	f, err := h.db.FindFileByID(id)

	if err != nil || f.WorkspaceID != workspaceId {
		return echo.NewHTTPError(http.StatusNotFound, "Failed to find file")
	}

	if err := h.db.DeleteFile(filter); err != nil {
		return echo.NewHTTPError(http.StatusInternalServerError, "Failed to delete file record")
	}

	segments := []string{workspaceId, f.Name}

	err = h.storage.Delete(segments)

	if err != nil {
		return c.JSON(http.StatusBadRequest, "failed to delete file")
	}
	h.images.DeleteVariants(workspaceId, f.Name)
	h.videos.Delete(workspaceId, f.Name)

	return c.JSON(http.StatusOK, echo.Map{"message": "File deleted"})
}

func (h Handler) List(c echo.Context) error {
	workspaceId := c.Param("workspaceId")
	if workspaceId == "" {
		return echo.NewHTTPError(http.StatusBadRequest, "Workspace id is required")
	}

	// Get pagination parameters
	pageSize := 20
	pageNumber := 1
	if ps := c.QueryParam("pageSize"); ps != "" {
		if v, err := strconv.Atoi(ps); err == nil && v > 0 {
			pageSize = v
		}
	}
	if pn := c.QueryParam("pageNumber"); pn != "" {
		if v, err := strconv.Atoi(pn); err == nil && v > 0 {
			pageNumber = v
		}
	}

	// Get query parameters
	query := c.QueryParam("q")
	extFilter := c.QueryParam("ext")

	filter := model.FileFilter{
		WorkspaceID: workspaceId,
		Query:       query,
		PageSize:    pageSize,
		PageNumber:  pageNumber,
	}

	// Parse extension filter (split comma-separated extensions)
	if extFilter != "" {
		exts := make([]string, 0)
		for _, ext := range splitAndTrim(extFilter, ",") {
			if ext != "" {
				exts = append(exts, ext)
			}
		}
		if len(exts) > 0 {
			filter.Exts = exts
		}
	}

	files, err := h.db.FindFiles(filter)
	if err != nil {
		c.Logger().Errorf("Failed to list files for workspace %s: %v", workspaceId, err)
		return echo.NewHTTPError(http.StatusInternalServerError, "Failed to list files: "+err.Error())
	}
	fileInfos := make([]map[string]interface{}, 0, len(files))
	for _, f := range files {
		fileInfos = append(fileInfos, map[string]interface{}{
			"id":            f.ID,
			"name":          f.Name,
			"original_name": f.OriginalFilename,
			"size":          f.Size,
			"ext":           f.Ext,
			"width":         f.Width,
			"height":        f.Height,
			"created_at":    f.CreatedAt,
			"updated_at":    f.UpdatedAt,
		})
	}
	return c.JSON(http.StatusOK, echo.Map{"files": fileInfos})
}

func (h Handler) RenameFile(c echo.Context) error {
	workspaceId := c.Param("workspaceId")
	id := c.Param("id")
	if workspaceId == "" || id == "" {
		return echo.NewHTTPError(http.StatusBadRequest, "Workspace id and file id are required")
	}

	var req struct {
		OriginalFilename string `json:"original_filename"`
	}
	if err := c.Bind(&req); err != nil {
		return echo.NewHTTPError(http.StatusBadRequest, "Invalid request body")
	}

	if req.OriginalFilename == "" {
		return echo.NewHTTPError(http.StatusBadRequest, "Original filename is required")
	}

	file, err := h.db.FindFileByID(id)
	if err != nil {
		return echo.NewHTTPError(http.StatusNotFound, "File not found")
	}

	if file.WorkspaceID != workspaceId {
		return echo.NewHTTPError(http.StatusForbidden, "File does not belong to this workspace")
	}

	user := c.Get("user").(model.User)
	file.OriginalFilename = req.OriginalFilename
	file.UpdatedAt = time.Now().Format(time.RFC3339)
	file.UpdatedBy = user.ID

	if err := h.db.UpdateFile(file); err != nil {
		return echo.NewHTTPError(http.StatusInternalServerError, "Failed to rename file")
	}

	return c.JSON(http.StatusOK, echo.Map{
		"id":            file.ID,
		"name":          file.Name,
		"original_name": file.OriginalFilename,
		"size":          file.Size,
		"ext":           file.Ext,
	})
}

var letterRunes = []rune("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789")

func randStringRunes(n int) string {
	b := make([]rune, n)
	for i := range b {
		b[i] = letterRunes[rand.Intn(len(letterRunes))]
	}
	return string(b)
}

func splitAndTrim(s string, sep string) []string {
	parts := strings.Split(s, sep)
	result := make([]string, 0, len(parts))
	for _, part := range parts {
		trimmed := strings.TrimSpace(part)
		if trimmed != "" {
			result = append(result, trimmed)
		}
	}
	return result
}
