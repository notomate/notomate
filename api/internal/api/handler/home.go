package handler

import (
	"net/http"
	"slices"
	"sort"
	"strconv"
	"time"

	"github.com/labstack/echo/v4"
	"github.com/notomate/notomate/internal/model"
)

const (
	homeRecentNotes = 12
	homePinnedNotes = 50
	homeTags        = 30
)

type HomeWorkspace struct {
	ID   string `json:"id"`
	Name string `json:"name"`
}

type HomeResponse struct {
	Workspaces []HomeWorkspace      `json:"workspaces"`
	Recent     []SearchNoteResponse `json:"recent"`
	Pinned     []SearchNoteResponse `json:"pinned"`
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

// homeScope narrows the user's workspaces to the workspaceId parameter, if
// given. One the user doesn't belong to is not found, public notes or not.
func homeScope(c echo.Context, ids []string) ([]string, error) {
	id := c.QueryParam("workspaceId")
	if id == "" {
		return ids, nil
	}
	if !slices.Contains(ids, id) {
		return nil, echo.NewHTTPError(http.StatusNotFound, "workspace not found")
	}
	return []string{id}, nil
}

// GetHome gathers, across every workspace the user belongs to or the one in
// workspaceId, the notes edited most recently and the pinned notes. The
// workspaces listed are always all of them.
func (h Handler) GetHome(c echo.Context) error {
	user := c.Get("user").(model.User)
	workspaces, ids, err := h.memberWorkspaces(user.ID)
	if err != nil {
		return echo.NewHTTPError(http.StatusInternalServerError, err.Error())
	}
	if ids, err = homeScope(c, ids); err != nil {
		return err
	}
	res := HomeResponse{
		Workspaces: make([]HomeWorkspace, 0, len(workspaces)),
		Recent:     []SearchNoteResponse{},
		Pinned:     []SearchNoteResponse{},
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

	return c.JSON(http.StatusOK, res)
}

// SearchHome searches every workspace the user belongs to, or the one in
// workspaceId. It takes the parameters of SearchNotes; pending adds up all
// those workspaces.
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
	if ids, err = homeScope(c, ids); err != nil {
		return err
	}
	if len(ids) == 0 {
		return c.JSON(http.StatusOK, SearchNotesResponse{Notes: []SearchNoteResponse{}})
	}
	f.WorkspaceIDs = ids
	f.UserID = user.ID
	f.ParentID = c.QueryParam("parentId")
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

type HomeStatsResponse struct {
	// Activity counts the notes created per local date, oldest first; days
	// without notes are left out.
	Activity []NoteCountByDateResponse `json:"activity"`
	Blocks   []model.BlockCount        `json:"blocks"`
	Tasks    model.TaskCount           `json:"tasks"`
	// Tags are the most used ones, most used first.
	Tags []model.TagCount `json:"tags"`
}

// GetHomeStats gathers, across every workspace the user belongs to or the one
// in workspaceId, the notes created per day (days, default 365, and timezoneOffset in minutes
// as for GetNoteCountsByDate), the blocks by type, the to-do items and the
// most used tags.
func (h Handler) GetHomeStats(c echo.Context) error {
	user := c.Get("user").(model.User)
	days := 365
	if v, err := strconv.Atoi(c.QueryParam("days")); err == nil && v > 0 && v <= 730 {
		days = v
	}
	tzOffset := 0
	if v, err := strconv.Atoi(c.QueryParam("timezoneOffset")); err == nil && v >= -720 && v <= 840 {
		tzOffset = v
	}

	res := HomeStatsResponse{Activity: []NoteCountByDateResponse{}, Blocks: []model.BlockCount{}, Tags: []model.TagCount{}}
	_, ids, err := h.memberWorkspaces(user.ID)
	if err != nil {
		return echo.NewHTTPError(http.StatusInternalServerError, err.Error())
	}
	if ids, err = homeScope(c, ids); err != nil {
		return err
	}
	if len(ids) == 0 {
		return c.JSON(http.StatusOK, res)
	}

	start := time.Now().UTC().AddDate(0, 0, -days).Format(time.DateOnly)
	perDate := map[string]int{}
	for _, id := range ids {
		counts, err := h.db.GetNoteCountsByDate(id, start, tzOffset)
		if err != nil {
			return echo.NewHTTPError(http.StatusInternalServerError, err.Error())
		}
		for date, n := range counts {
			perDate[date] += n
		}
	}
	for date, n := range perDate {
		res.Activity = append(res.Activity, NoteCountByDateResponse{Date: date, Count: n})
	}
	sort.Slice(res.Activity, func(i, j int) bool { return res.Activity[i].Date < res.Activity[j].Date })

	if blocks, err := h.db.CountBlocks(ids, user.ID); err != nil {
		return echo.NewHTTPError(http.StatusInternalServerError, err.Error())
	} else if blocks != nil {
		res.Blocks = blocks
	}
	if tags, err := h.db.FindTags(ids, user.ID, "", homeTags); err != nil {
		return echo.NewHTTPError(http.StatusInternalServerError, err.Error())
	} else if tags != nil {
		res.Tags = tags
	}
	if res.Tasks, err = h.db.CountTasks(ids, user.ID); err != nil {
		return echo.NewHTTPError(http.StatusInternalServerError, err.Error())
	}
	return c.JSON(http.StatusOK, res)
}
