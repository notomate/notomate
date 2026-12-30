package handler

import (
	"net/http"
	"time"

	"github.com/labstack/echo/v4"
	"github.com/notomate/notomate/internal/model"
	"github.com/notomate/notomate/internal/trash"
)

type TrashedNoteResponse struct {
	GetNoteResponse
	DeletedAt string `json:"deleted_at"`
	// PurgeAt is when the note is deleted for good; null if never.
	PurgeAt *string `json:"purge_at"`
}

// Only a note's creator can delete it, so everyone has their own trash.

func (h Handler) trashedNotes(c echo.Context, noteID string) ([]model.Note, error) {
	user := c.Get("user").(model.User)
	notes, err := h.db.FindTrashedNotes(model.TrashFilter{WorkspaceID: c.Param("workspaceId"), UserID: user.ID, NoteID: noteID})
	if err != nil {
		return nil, echo.NewHTTPError(http.StatusInternalServerError, err.Error())
	}
	return notes, nil
}

func (h Handler) trashedNote(c echo.Context) (model.Note, error) {
	id := c.Param("id")
	if id == "" {
		return model.Note{}, echo.NewHTTPError(http.StatusBadRequest, "Note id is required")
	}
	notes, err := h.trashedNotes(c, id)
	if err != nil {
		return model.Note{}, err
	}
	if len(notes) == 0 {
		return model.Note{}, echo.NewHTTPError(http.StatusNotFound, "Note not found in the trash")
	}
	return notes[0], nil
}

func (h Handler) GetTrash(c echo.Context) error {
	notes, err := h.trashedNotes(c, "")
	if err != nil {
		return err
	}
	users := h.newUserLookup()
	days := trash.RetentionDays()
	res := make([]TrashedNoteResponse, 0, len(notes))
	for _, n := range notes {
		createdByName, createdByAvatarUrl := users.info(n.CreatedBy)
		r := TrashedNoteResponse{
			GetNoteResponse: GetNoteResponse{
				ID:                 n.ID,
				WorkspaceID:        n.WorkspaceID,
				ParentID:           n.ParentID,
				Visibility:         n.Visibility,
				Pinned:             n.Pinned,
				ArchivedAt:         n.ArchivedAt,
				Title:              n.Title,
				Content:            n.Content,
				CreatedAt:          n.CreatedAt,
				CreatedBy:          createdByName,
				CreatedByID:        n.CreatedBy,
				CreatedByAvatarUrl: createdByAvatarUrl,
				UpdatedAt:          n.UpdatedAt,
				UpdatedBy:          users.name(n.UpdatedBy),
			},
			DeletedAt: *n.DeletedAt,
		}
		if at, err := time.Parse(time.RFC3339, r.DeletedAt); err == nil && days > 0 {
			purgeAt := at.AddDate(0, 0, days).Format(time.RFC3339)
			r.PurgeAt = &purgeAt
		}
		res = append(res, r)
	}
	return c.JSON(http.StatusOK, res)
}

func (h Handler) RestoreTrashedNote(c echo.Context) error {
	n, err := h.trashedNote(c)
	if err != nil {
		return err
	}
	if err := h.db.SetNoteDeletedAt(n.ID, nil); err != nil {
		return echo.NewHTTPError(http.StatusInternalServerError, err.Error())
	}
	return c.NoContent(http.StatusNoContent)
}

func (h Handler) DeleteTrashedNote(c echo.Context) error {
	n, err := h.trashedNote(c)
	if err != nil {
		return err
	}
	if err := trash.Purge(h.db, n.ID); err != nil {
		return echo.NewHTTPError(http.StatusInternalServerError, err.Error())
	}
	return c.NoContent(http.StatusNoContent)
}

func (h Handler) EmptyTrash(c echo.Context) error {
	notes, err := h.trashedNotes(c, "")
	if err != nil {
		return err
	}
	for _, n := range notes {
		if err := trash.Purge(h.db, n.ID); err != nil {
			return echo.NewHTTPError(http.StatusInternalServerError, err.Error())
		}
	}
	return c.NoContent(http.StatusNoContent)
}
