package handler

import (
	"net/http"

	"github.com/labstack/echo/v4"
	"github.com/notomate/notomate/internal/api/auth"
	"github.com/notomate/notomate/internal/model"
)

// UserProfileResponse is what the page listing a user's notes shows of them,
// to anyone: it must not hold the email address.
type UserProfileResponse struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	AvatarUrl string `json:"avatar_url"`
}

// userNotesScope covers the notes of the user in the path that the viewer may
// see: those on Explore and, signed in, those shared in the workspaces the
// viewer belongs to and the viewer's own private ones. A missing or expired
// session makes a visitor, not an error.
func (h Handler) userNotesScope(c echo.Context) (model.NoteScope, error) {
	scope := model.NoteScope{Public: true, CreatedBy: c.Param("id")}
	cookie, err := c.Cookie("token")
	if err != nil || cookie.Value == "" {
		return scope, nil
	}
	viewer, err := auth.UserFromCookie(cookie, h.db.FindUserByID)
	if err != nil || viewer == nil {
		return scope, nil
	}
	members, err := h.db.FindWorkspaceUsers(model.WorkspaceUserFilter{UserID: viewer.ID})
	if err != nil {
		return scope, echo.NewHTTPError(http.StatusInternalServerError, err.Error())
	}
	scope.UserID = viewer.ID
	for _, m := range members {
		scope.WorkspaceIDs = append(scope.WorkspaceIDs, m.WorkspaceID)
	}
	return scope, nil
}

// knowsUser reports whether the viewer may learn that the user exists: it is
// them, someone in one of their workspaces, or someone with notes they may see.
func (h Handler) knowsUser(scope model.NoteScope) (bool, error) {
	if scope.UserID != "" && scope.UserID == scope.CreatedBy {
		return true, nil
	}
	for _, id := range scope.WorkspaceIDs {
		shared, err := h.db.FindWorkspaceUsers(model.WorkspaceUserFilter{WorkspaceID: id, UserID: scope.CreatedBy})
		if err != nil {
			return false, err
		}
		if len(shared) > 0 {
			return true, nil
		}
	}
	n, err := h.db.CountNotes(scope)
	return n > 0, err
}

// GetUserProfile answers 404 for someone the viewer doesn't know, as for one
// who doesn't exist, so that it doesn't reveal who has an account.
func (h Handler) GetUserProfile(c echo.Context) error {
	scope, err := h.userNotesScope(c)
	if err != nil {
		return err
	}
	known, err := h.knowsUser(scope)
	if err != nil {
		return echo.NewHTTPError(http.StatusInternalServerError, err.Error())
	}
	user, err := h.db.FindUserByID(scope.CreatedBy)
	if err != nil || !known {
		return echo.NewHTTPError(http.StatusNotFound, "User not found")
	}
	return c.JSON(http.StatusOK, UserProfileResponse{ID: user.ID, Name: user.Name, AvatarUrl: user.AvatarUrl})
}

// SearchUserNotes searches the user's notes the viewer may see. It takes the
// parameters of SearchNotes except creatorId and parentId; pending is always 0.
func (h Handler) SearchUserNotes(c echo.Context) error {
	scope, err := h.userNotesScope(c)
	if err != nil {
		return err
	}
	f, err := parseSearchFilter(c)
	if err != nil {
		return err
	}
	f.Public = scope.Public
	f.WorkspaceIDs = scope.WorkspaceIDs
	f.UserID = scope.UserID
	f.CreatedBy = scope.CreatedBy
	f.PinnedOnly = c.QueryParam("pinned") == "true"
	f.Archived = archivedParam(c)
	notes, err := h.db.SearchNotes(f)
	if err != nil {
		return echo.NewHTTPError(http.StatusInternalServerError, err.Error())
	}
	items, err := h.searchNoteResponses(notes)
	if err != nil {
		return err
	}
	return c.JSON(http.StatusOK, SearchNotesResponse{Notes: items})
}

// GetUserStats returns the statistics of the notes SearchUserNotes finds; see noteStats.
func (h Handler) GetUserStats(c echo.Context) error {
	scope, err := h.userNotesScope(c)
	if err != nil {
		return err
	}
	return h.noteStats(c, scope)
}
