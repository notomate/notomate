package handler

import (
	"net/http"

	"github.com/labstack/echo/v4"
	"github.com/notomate/notomate/internal/model"
)

const (
	homeRecentNotes = 12
	homePinnedNotes = 50
)

type HomeWorkspace struct {
	ID   string `json:"id"`
	Name string `json:"name"`
}

type HomeResponse struct {
	Workspaces []HomeWorkspace      `json:"workspaces"`
	Recent     []SearchNoteResponse `json:"recent"`
	Pinned     []SearchNoteResponse `json:"pinned"`
	Channels   []model.Channel      `json:"channels"`
}

// memberWorkspaces lists the workspaces the user belongs to. The home
// endpoints must scope every query to these: a search without a workspace
// would otherwise cover every workspace's public notes, as Explore does.
func (h Handler) memberWorkspaces(userID string) ([]model.Workspace, []string, error) {
	members, err := h.db.FindWorkspaceUsers(model.WorkspaceUserFilter{UserID: userID})
	if err != nil || len(members) == 0 {
		return nil, nil, err
	}
	ids := make([]string, len(members))
	for i, m := range members {
		ids[i] = m.WorkspaceID
	}
	workspaces, err := h.db.FindWorkspaces(model.WorkspaceFilter{WorkspaceIDs: ids})
	return workspaces, ids, err
}

// GetHome gathers, across every workspace the user belongs to, the notes
// edited most recently, the pinned notes and the messaging channels.
func (h Handler) GetHome(c echo.Context) error {
	user := c.Get("user").(model.User)
	workspaces, ids, err := h.memberWorkspaces(user.ID)
	if err != nil {
		return echo.NewHTTPError(http.StatusInternalServerError, err.Error())
	}
	res := HomeResponse{
		Workspaces: make([]HomeWorkspace, 0, len(workspaces)),
		Recent:     []SearchNoteResponse{},
		Pinned:     []SearchNoteResponse{},
		Channels:   []model.Channel{},
	}
	if len(ids) == 0 {
		return c.JSON(http.StatusOK, res)
	}
	for _, w := range workspaces {
		res.Workspaces = append(res.Workspaces, HomeWorkspace{ID: w.ID, Name: w.Name})
	}

	for _, part := range []struct {
		dst    *[]SearchNoteResponse
		filter model.SearchFilter
	}{
		{&res.Recent, model.SearchFilter{SortBy: "updated_at", PageSize: homeRecentNotes}},
		{&res.Pinned, model.SearchFilter{SortBy: "updated_at", PinnedOnly: true, PageSize: homePinnedNotes}},
	} {
		f := part.filter
		f.WorkspaceIDs, f.UserID, f.PageNumber = ids, user.ID, 1
		notes, err := h.db.SearchNotes(f)
		if err != nil {
			return echo.NewHTTPError(http.StatusInternalServerError, err.Error())
		}
		if *part.dst, err = h.searchNoteResponses(notes); err != nil {
			return err
		}
	}

	channels, err := h.db.FindChannels(model.ChannelFilter{WorkspaceIDs: ids})
	if err != nil {
		return echo.NewHTTPError(http.StatusInternalServerError, err.Error())
	}
	if channels != nil {
		res.Channels = channels
	}
	return c.JSON(http.StatusOK, res)
}

// SearchHome searches every workspace the user belongs to. It takes the
// parameters of SearchNotes; pending adds up all those workspaces.
func (h Handler) SearchHome(c echo.Context) error {
	user := c.Get("user").(model.User)
	f, err := parseSearchFilter(c)
	if err != nil {
		return err
	}
	_, ids, err := h.memberWorkspaces(user.ID)
	if err != nil {
		return echo.NewHTTPError(http.StatusInternalServerError, err.Error())
	}
	if len(ids) == 0 {
		return c.JSON(http.StatusOK, SearchNotesResponse{Notes: []SearchNoteResponse{}})
	}
	f.WorkspaceIDs = ids
	f.UserID = user.ID
	f.ParentID = c.QueryParam("parentId")
	f.PinnedOnly = c.QueryParam("pinned") == "true"

	notes, err := h.db.SearchNotes(f)
	if err != nil {
		return echo.NewHTTPError(http.StatusInternalServerError, err.Error())
	}
	items, err := h.searchNoteResponses(notes)
	if err != nil {
		return err
	}
	var pending int64
	for _, id := range ids {
		n, err := h.db.CountUnindexedNotes(id)
		if err != nil {
			return echo.NewHTTPError(http.StatusInternalServerError, err.Error())
		}
		pending += n
	}
	return c.JSON(http.StatusOK, SearchNotesResponse{Notes: items, Pending: pending})
}
