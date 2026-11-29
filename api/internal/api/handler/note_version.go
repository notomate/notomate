package handler

import (
	"errors"
	"net/http"
	"strconv"

	"github.com/labstack/echo/v4"
	"github.com/notomate/notomate/internal/model"
	"github.com/notomate/notomate/internal/noteversion"
	"gorm.io/gorm"
)

type NoteVersionResponse struct {
	ID                 string `json:"id"`
	NoteID             string `json:"note_id"`
	Title              string `json:"title"`
	Content            string `json:"content,omitempty"`
	CreatedAt          string `json:"created_at"`
	EditedAt           string `json:"edited_at"`
	CreatedByID        string `json:"created_by_id"`
	CreatedBy          string `json:"created_by"`
	CreatedByAvatarUrl string `json:"created_by_avatar_url"`
}

const (
	defaultNoteVersionPage = 50
	maxNoteVersionPage     = 200
)

// findNoteForVersions loads the note in the URL and checks that the caller
// may edit it: history (and restoring it) is for the note's editors only,
// even when the note itself is public.
func (h Handler) findNoteForVersions(c echo.Context) (model.Note, error) {
	workspaceID := c.Param("workspaceId")
	noteID := c.Param("noteId")
	if workspaceID == "" || noteID == "" {
		return model.Note{}, echo.NewHTTPError(http.StatusBadRequest, "workspace id and note id are required")
	}
	note, err := h.db.FindNote(model.Note{WorkspaceID: workspaceID, ID: noteID})
	if err != nil || note.WorkspaceID != workspaceID {
		if err == nil || errors.Is(err, gorm.ErrRecordNotFound) {
			return model.Note{}, echo.NewHTTPError(http.StatusNotFound, "note not found")
		}
		return model.Note{}, echo.NewHTTPError(http.StatusInternalServerError, err.Error())
	}
	user, ok := c.Get("user").(model.User)
	if !ok || user.ID == "" {
		return model.Note{}, echo.NewHTTPError(http.StatusUnauthorized, "sign in to see a note's history")
	}
	allowed := false
	switch note.Visibility {
	case "private":
		allowed = note.CreatedBy == user.ID
	case "public", "workspace":
		allowed = h.isUserWorkspaceMember(user.ID, workspaceID)
	}
	if !allowed {
		return model.Note{}, echo.NewHTTPError(http.StatusForbidden, "you do not have permission to see this note's history")
	}
	return note, nil
}

func (h Handler) findNoteVersion(c echo.Context, note model.Note) (model.NoteVersion, error) {
	v, err := h.db.FindNoteVersion(c.Param("versionId"))
	if err != nil || v.NoteID != note.ID {
		if err == nil || errors.Is(err, gorm.ErrRecordNotFound) {
			return model.NoteVersion{}, echo.NewHTTPError(http.StatusNotFound, "version not found")
		}
		return model.NoteVersion{}, echo.NewHTTPError(http.StatusInternalServerError, err.Error())
	}
	return v, nil
}

func (h Handler) toNoteVersionResponse(v model.NoteVersion, names map[string][2]string) NoteVersionResponse {
	info, ok := names[v.CreatedBy]
	if !ok {
		name, avatar := h.getUserInfoByID(v.CreatedBy)
		info = [2]string{name, avatar}
		names[v.CreatedBy] = info
	}
	return NoteVersionResponse{
		ID:                 v.ID,
		NoteID:             v.NoteID,
		Title:              v.Title,
		Content:            v.Content,
		CreatedAt:          v.CreatedAt,
		EditedAt:           v.EditedAt,
		CreatedByID:        v.CreatedBy,
		CreatedBy:          info[0],
		CreatedByAvatarUrl: info[1],
	}
}

// GetNoteVersions lists a note's versions newest first, without content.
// Page with ?before=<created_at of the last item>&limit=.
func (h Handler) GetNoteVersions(c echo.Context) error {
	note, err := h.findNoteForVersions(c)
	if err != nil {
		return err
	}
	limit := defaultNoteVersionPage
	if s := c.QueryParam("limit"); s != "" {
		n, err := strconv.Atoi(s)
		if err != nil || n < 1 {
			return echo.NewHTTPError(http.StatusBadRequest, "limit must be a positive number")
		}
		limit = min(n, maxNoteVersionPage)
	}
	versions, err := h.db.FindNoteVersions(model.NoteVersionFilter{
		NoteID: note.ID,
		Before: c.QueryParam("before"),
		Limit:  limit,
	})
	if err != nil {
		return echo.NewHTTPError(http.StatusInternalServerError, err.Error())
	}
	names := map[string][2]string{}
	res := make([]NoteVersionResponse, 0, len(versions))
	for _, v := range versions {
		res = append(res, h.toNoteVersionResponse(v, names))
	}
	return c.JSON(http.StatusOK, res)
}

func (h Handler) GetNoteVersion(c echo.Context) error {
	note, err := h.findNoteForVersions(c)
	if err != nil {
		return err
	}
	v, err := h.findNoteVersion(c, note)
	if err != nil {
		return err
	}
	return c.JSON(http.StatusOK, h.toNoteVersionResponse(v, map[string][2]string{}))
}

// RestoreNoteVersion keeps the note's current state as a version (so the
// restore can be undone) and returns the version to restore. The client
// writes it into the live collab document, which then saves it to the note
// the usual way: writing the row here would be overwritten by an open room.
func (h Handler) RestoreNoteVersion(c echo.Context) error {
	note, err := h.findNoteForVersions(c)
	if err != nil {
		return err
	}
	v, err := h.findNoteVersion(c, note)
	if err != nil {
		return err
	}
	noteversion.Record(h.db, note, v.Title, v.Content, true)
	return c.JSON(http.StatusOK, h.toNoteVersionResponse(v, map[string][2]string{}))
}
