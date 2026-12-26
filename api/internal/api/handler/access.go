package handler

import (
	"net/http"

	"github.com/labstack/echo/v4"
	"github.com/notomate/notomate/internal/model"
	"gorm.io/gorm"
)

// The db looks rows up by ID alone. These also check that the row belongs to
// the workspace (or view) in the URL, which is the one the caller's membership
// was checked against.

func (h Handler) findNoteIn(workspaceID, id string) (model.Note, error) {
	n, err := h.db.FindNote(model.Note{ID: id})
	if err == nil && n.WorkspaceID != workspaceID {
		return model.Note{}, gorm.ErrRecordNotFound
	}
	return n, err
}

func (h Handler) findViewIn(workspaceID, id string) (model.View, error) {
	v, err := h.db.FindView(model.View{ID: id})
	if err == nil && v.WorkspaceID != workspaceID {
		return model.View{}, gorm.ErrRecordNotFound
	}
	return v, err
}

func (h Handler) findViewObjectIn(viewID, id string) (model.ViewObject, error) {
	o, err := h.db.FindViewObject(model.ViewObject{ID: id})
	if err == nil && o.ViewID != viewID {
		return model.ViewObject{}, gorm.ErrRecordNotFound
	}
	return o, err
}

// canReadNote reports whether the user, "" when not signed in, may read the note.
func (h Handler) canReadNote(userID string, n model.Note) bool {
	switch n.Visibility {
	case "public":
		return true
	case "workspace":
		return h.isUserWorkspaceMember(userID, n.WorkspaceID)
	case "private":
		return userID != "" && n.CreatedBy == userID
	}
	return false
}

// checkViewReadable lets members read every view of the workspace, and anyone
// else those that are public or embedded in a public note.
func (h Handler) checkViewReadable(c echo.Context, v model.View) error {
	user, _ := c.Get("user").(model.User)
	if v.Visibility == "public" || h.isUserWorkspaceMember(user.ID, v.WorkspaceID) {
		return nil
	}
	publicNotes, err := h.db.FindViewNotes(v.WorkspaceID, "", []string{v.ID})
	if err != nil {
		return echo.NewHTTPError(http.StatusInternalServerError, err.Error())
	}
	if len(publicNotes) == 0 {
		return echo.NewHTTPError(http.StatusForbidden, "you do not have permission to see this view")
	}
	return nil
}
