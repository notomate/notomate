package handler

import (
	"log"
	"net/http"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/notomate/notomate/internal/model"
	"github.com/notomate/notomate/internal/notefile"
	"github.com/notomate/notomate/internal/noteversion"
	"github.com/notomate/notomate/internal/search"
	"github.com/notomate/notomate/internal/util"

	"github.com/labstack/echo/v4"
)

type CreateNoteRequest struct {
	Visibility string `json:"visibility"  validate:"required"`
	Title      string `json:"title"`
	Content    string `json:"content"`
	ParentID   string `json:"parent_id"`
	// ReuseBlank returns a blank note the user left behind, if there is one,
	// instead of adding another.
	ReuseBlank bool `json:"reuse_blank"`
}

type UpdateNoteRequest struct {
	Title    string `json:"title"`
	Content  string `json:"content"`
	ParentID string `json:"parent_id"`
}

type GetNoteResponse struct {
	ID                 string   `json:"id"`
	WorkspaceID        string   `json:"workspace_id"`
	ParentID           string   `json:"parent_id"`
	Visibility         string   `json:"visibility"`
	Pinned             bool     `json:"pinned"`
	ArchivedAt         *string  `json:"archived_at"` // null unless archived
	Title              string   `json:"title"`
	Content            string   `json:"content"`
	Tags               []string `json:"tags"`
	Files              []string `json:"files"`
	CreatedAt          string   `json:"created_at"`
	CreatedBy          string   `json:"created_by"`
	CreatedByID        string   `json:"created_by_id"`
	CreatedByAvatarUrl string   `json:"created_by_avatar_url"`
	UpdatedAt          string   `json:"updated_at"`
	UpdatedBy          string   `json:"updated_by"`
	// CommentCount is set by the list and search endpoints only.
	CommentCount *int64 `json:"comment_count,omitempty"`
}

// commentCounts counts the notes' comments in one query and returns a lookup
// by note ID, for GetNoteResponse.CommentCount.
func (h Handler) commentCounts(notes []model.Note) (func(noteID string) *int64, error) {
	ids := make([]string, len(notes))
	for i, n := range notes {
		ids[i] = n.ID
	}
	counts, err := h.db.CountNoteComments(ids)
	if err != nil {
		return nil, echo.NewHTTPError(http.StatusInternalServerError, err.Error())
	}
	return func(noteID string) *int64 {
		n := counts[noteID]
		return &n
	}, nil
}

// Helper function to get username by user ID
func (h Handler) getUserNameByID(userID string) string {
	if userID == "" {
		return ""
	}
	user, err := h.db.FindUserByID(userID)
	if err != nil {
		return userID // Return ID if user not found
	}
	return user.Name
}

// Helper function to get a user's display name and avatar URL by user ID
func (h Handler) getUserInfoByID(userID string) (name string, avatarUrl string) {
	if userID == "" {
		return "", ""
	}
	user, err := h.db.FindUserByID(userID)
	if err != nil {
		return userID, "" // Return ID if user not found
	}
	return user.Name, user.AvatarUrl
}

// Helper function to check if a user is a member of a workspace
func (h Handler) isUserWorkspaceMember(userID string, workspaceID string) bool {
	if userID == "" || workspaceID == "" {
		return false
	}

	users, err := h.db.FindWorkspaceUsers(model.WorkspaceUserFilter{WorkspaceID: workspaceID})
	if err != nil {
		return false
	}

	for _, u := range users {
		if u.UserID == userID {
			return true
		}
	}

	return false
}

var blockTypePattern = regexp.MustCompile(`^[A-Za-z][A-Za-z0-9]{0,63}$`)

const maxBlockTypes = 32

// applyNoteListFilters reads the filters shared by the note list endpoints:
// sort, order ("asc" for oldest first; newest first otherwise), creatorId, types (comma-separated TipTap node types, matching any),
// dateField ("created" or "updated") and from/to (RFC3339 instants, to exclusive).
func applyNoteListFilters(c echo.Context, f *model.NoteFilter) error {
	f.SortBy = "created_at"
	if c.QueryParam("sort") == "updated_at" {
		f.SortBy = "updated_at"
	}
	f.SortAsc = c.QueryParam("order") == "asc"
	f.CreatedBy = c.QueryParam("creatorId")

	if types := c.QueryParam("types"); types != "" {
		for _, t := range strings.Split(types, ",") {
			t = strings.TrimSpace(t)
			if t == "" {
				continue
			}
			if !blockTypePattern.MatchString(t) {
				return echo.NewHTTPError(http.StatusBadRequest, "Invalid block type: "+t)
			}
			f.BlockTypes = append(f.BlockTypes, t)
		}
		if len(f.BlockTypes) > maxBlockTypes {
			return echo.NewHTTPError(http.StatusBadRequest, "Too many block types")
		}
	}

	f.DateField = "created_at"
	if c.QueryParam("dateField") == "updated" {
		f.DateField = "updated_at"
	}
	const layout = "2006-01-02T15:04:05"
	for param, dst := range map[string]*string{"from": &f.DateFrom, "to": &f.DateTo} {
		v := c.QueryParam(param)
		if v == "" {
			continue
		}
		ts, err := time.Parse(time.RFC3339, v)
		if err != nil {
			return echo.NewHTTPError(http.StatusBadRequest, "Invalid "+param+" date")
		}
		*dst = ts.UTC().Format(layout)
	}
	return nil
}

func (h Handler) GetPublicNotes(c echo.Context) error {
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

	query := c.QueryParam("query")

	filter := model.NoteFilter{
		PageSize:   pageSize,
		PageNumber: pageNumber,
		Terms:      search.Terms(query),
		ParentID:   "null",
	}
	if err := applyNoteListFilters(c, &filter); err != nil {
		return err
	}

	notes, err := h.db.FindNotes(filter)
	if err != nil {
		return echo.NewHTTPError(http.StatusInternalServerError, err.Error())
	}
	commentCount, err := h.commentCounts(notes)
	if err != nil {
		return err
	}
	users := h.newUserLookup()

	res := make([]GetNoteResponse, 0)
	for _, b := range notes {
		createdByName, createdByAvatarUrl := users.info(b.CreatedBy)
		res = append(res, GetNoteResponse{
			ID:                 b.ID,
			WorkspaceID:        b.WorkspaceID,
			ParentID:           b.ParentID,
			Visibility:         b.Visibility,
			Pinned:             b.Pinned,
			Title:              b.Title,
			Content:            b.Content,
			CreatedAt:          b.CreatedAt,
			CreatedBy:          createdByName,
			CreatedByID:        b.CreatedBy,
			CreatedByAvatarUrl: createdByAvatarUrl,
			UpdatedAt:          b.UpdatedAt,
			UpdatedBy:          users.name(b.UpdatedBy),
			CommentCount:       commentCount(b.ID),
		})
	}

	return c.JSON(http.StatusOK, res)
}

// GetPublicNote returns a single public note to anyone, signed in or not.
// Non-public notes answer 404 so their existence isn't revealed.
func (h Handler) GetPublicNote(c echo.Context) error {
	id := c.Param("id")
	if id == "" {
		return echo.NewHTTPError(http.StatusBadRequest, "Note id is required")
	}

	b, err := h.db.FindNote(model.Note{ID: id})
	if err != nil || b.Visibility != "public" {
		return echo.NewHTTPError(http.StatusNotFound, "Note not found")
	}

	createdByName, createdByAvatarUrl := h.getUserInfoByID(b.CreatedBy)
	res := GetNoteResponse{
		ID:                 b.ID,
		WorkspaceID:        b.WorkspaceID,
		ParentID:           b.ParentID,
		Visibility:         b.Visibility,
		Pinned:             b.Pinned,
		Title:              b.Title,
		Content:            b.Content,
		CreatedAt:          b.CreatedAt,
		CreatedBy:          createdByName,
		CreatedByID:        b.CreatedBy,
		CreatedByAvatarUrl: createdByAvatarUrl,
		UpdatedAt:          b.UpdatedAt,
		UpdatedBy:          h.getUserNameByID(b.UpdatedBy),
	}

	return c.JSON(http.StatusOK, res)
}

// archivedParam reads the archived parameter: "true" lists the archived notes
// only; they are left out otherwise.
func archivedParam(c echo.Context) string {
	if c.QueryParam("archived") == "true" {
		return model.ArchivedOnly
	}
	return model.ArchivedExclude
}

func (h Handler) GetNotes(c echo.Context) error {
	workspaceId := c.Param("workspaceId")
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

	query := c.QueryParam("query")
	parentID := c.QueryParam("parentId")
	pinnedOnly := c.QueryParam("pinned") == "true"

	user := c.Get("user").(model.User)

	// Outside visitors get the workspace's public notes only.
	visibleTo := user.ID
	if !h.isUserWorkspaceMember(user.ID, workspaceId) {
		visibleTo = ""
	}

	filter := model.NoteFilter{
		WorkspaceID: workspaceId,
		PageSize:    pageSize,
		PageNumber:  pageNumber,
		UserID:      visibleTo,
		Terms:       search.Terms(query),
		ParentID:    parentID,
		PinnedOnly:  pinnedOnly,
		Archived:    archivedParam(c),
	}
	if err := applyNoteListFilters(c, &filter); err != nil {
		return err
	}

	notes, err := h.db.FindNotes(filter)
	if err != nil {
		return echo.NewHTTPError(http.StatusInternalServerError, err.Error())
	}
	commentCount, err := h.commentCounts(notes)
	if err != nil {
		return err
	}
	users := h.newUserLookup()

	res := make([]GetNoteResponse, 0)

	for _, b := range notes {
		createdByName, createdByAvatarUrl := users.info(b.CreatedBy)
		res = append(res, GetNoteResponse{
			ID:                 b.ID,
			WorkspaceID:        b.WorkspaceID,
			ParentID:           b.ParentID,
			Visibility:         b.Visibility,
			Pinned:             b.Pinned,
			ArchivedAt:         b.ArchivedAt,
			Title:              b.Title,
			Content:            b.Content,
			CreatedAt:          b.CreatedAt,
			CreatedBy:          createdByName,
			CreatedByID:        b.CreatedBy,
			CreatedByAvatarUrl: createdByAvatarUrl,
			UpdatedAt:          b.UpdatedAt,
			UpdatedBy:          users.name(b.UpdatedBy),
			CommentCount:       commentCount(b.ID),
		})
	}

	return c.JSON(http.StatusOK, res)
}

func (h Handler) GetNote(c echo.Context) error {
	workspaceId := c.Param("workspaceId")
	if workspaceId == "" {
		return echo.NewHTTPError(http.StatusBadRequest, "Workspace id is required")
	}

	id := c.Param("id")
	if id == "" {
		return echo.NewHTTPError(http.StatusBadRequest, "Note id is required")
	}

	b := model.Note{WorkspaceID: workspaceId, ID: id}
	b, err := h.db.FindNote(b)
	if err != nil {
		return echo.NewHTTPError(http.StatusBadRequest, err.Error())
	}
	user := c.Get("user").(model.User)

	isVisible := false

	switch b.Visibility {
	case "public", "workspace":
		isVisible = true
	case "private":
		isVisible = b.CreatedBy == user.ID
	}

	if !isVisible {
		return echo.NewHTTPError(http.StatusForbidden, "you do not have permission to see this Note")
	}

	createdByName, createdByAvatarUrl := h.getUserInfoByID(b.CreatedBy)
	res := GetNoteResponse{
		ID:                 b.ID,
		WorkspaceID:        b.WorkspaceID,
		ParentID:           b.ParentID,
		Visibility:         b.Visibility,
		Pinned:             b.Pinned,
		ArchivedAt:         b.ArchivedAt,
		Title:              b.Title,
		Content:            b.Content,
		CreatedAt:          b.CreatedAt,
		CreatedBy:          createdByName,
		CreatedByID:        b.CreatedBy,
		CreatedByAvatarUrl: createdByAvatarUrl,
		UpdatedAt:          b.UpdatedAt,
		UpdatedBy:          h.getUserNameByID(b.UpdatedBy),
	}

	return c.JSON(http.StatusOK, res)
}

func (h Handler) CreateNote(c echo.Context) error {
	workspaceId := c.Param("workspaceId")
	if workspaceId == "" {
		return echo.NewHTTPError(http.StatusBadRequest, "workspace id is required")
	}
	var req CreateNoteRequest
	if err := c.Bind(&req); err != nil {
		return echo.NewHTTPError(http.StatusBadRequest, err.Error())
	}

	if err := c.Validate(req); err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{
			"error": "Validation failed: " + err.Error(),
		})
	}

	var n model.Note
	user := c.Get("user").(model.User)

	// Check if content is markdown and convert to TipTap JSON
	content := req.Content
	contentFormat := c.Request().Header.Get("X-Content-Format")
	if strings.ToLower(contentFormat) == "markdown" {
		tiptapJSON, err := util.MarkdownToTipTap(req.Content)
		if err != nil {
			return echo.NewHTTPError(http.StatusBadRequest, "Failed to convert markdown: "+err.Error())
		}
		content = tiptapJSON
	}

	if req.ReuseBlank && req.ParentID == "" && req.Visibility == "private" && isBlank(req.Title, content) {
		blank, err := h.reusableBlankNote(workspaceId, user.ID)
		if err != nil {
			log.Printf("find blank note to reuse: %v", err)
		} else if blank != nil {
			// It is a new note to the user, so it is dated and sorted as one.
			blank.CreatedAt = time.Now().UTC().Format(time.RFC3339)
			blank.UpdatedAt = blank.CreatedAt
			if err := h.db.UpdateNote(*blank); err != nil {
				return echo.NewHTTPError(http.StatusInternalServerError, err.Error())
			}
			return c.JSON(http.StatusOK, *blank)
		}
	}

	n.WorkspaceID = workspaceId
	n.ID = util.NewId()
	n.ParentID = req.ParentID
	n.Visibility = req.Visibility
	n.Title = req.Title
	n.Content = content
	n.CreatedAt = time.Now().UTC().Format(time.RFC3339)
	n.CreatedBy = user.ID
	n.UpdatedAt = time.Now().UTC().Format(time.RFC3339)
	n.UpdatedBy = user.ID

	err := h.db.CreateNote(n)

	if err != nil {
		return echo.NewHTTPError(http.StatusBadRequest, err.Error())
	}

	notefile.SyncNote(h.db, n)
	h.notifyNoteEvent(model.WorkflowEventNoteCreated, n, user.ID)

	return c.JSON(http.StatusCreated, n)
}

func (h Handler) DeleteNote(c echo.Context) error {
	workspaceId := c.Param("workspaceId")
	id := c.Param("id")
	if id == "" {
		return echo.NewHTTPError(http.StatusBadRequest, "Note id is required")
	}
	Note := model.Note{WorkspaceID: workspaceId, ID: id}

	existingNote, err := h.db.FindNote(Note)

	if err != nil {
		return echo.NewHTTPError(http.StatusBadRequest, err.Error())
	}

	user := c.Get("user").(model.User)

	if existingNote.CreatedBy != user.ID {
		return echo.NewHTTPError(http.StatusForbidden, "you do not have permission to delete this Note")
	}

	// The web app asks for this when someone leaves a note they see as blank.
	if c.QueryParam("if_blank") == "true" {
		ok, err := h.isDisposable(existingNote, user.ID)
		if err != nil {
			return echo.NewHTTPError(http.StatusInternalServerError, err.Error())
		}
		if !ok {
			return echo.NewHTTPError(http.StatusConflict, "the note is not blank")
		}
	}

	if err := h.db.DeleteNote(Note); err != nil {
		return echo.NewHTTPError(http.StatusInternalServerError, err.Error())
	}
	notefile.RemoveNote(h.db, existingNote.ID)
	noteversion.RemoveNote(h.db, existingNote.ID)
	if err := h.db.DeleteNoteCollabState(existingNote.ID); err != nil {
		log.Printf("delete collab state of note %s: %v", existingNote.ID, err)
	}
	search.Remove(h.db, existingNote.ID)

	h.notifyNoteEvent(model.WorkflowEventNoteDeleted, existingNote, user.ID)

	return c.NoContent(http.StatusNoContent)
}

func (h Handler) UpdateNote(c echo.Context) error {
	workspaceId := c.Param("workspaceId")
	if workspaceId == "" {
		return echo.NewHTTPError(http.StatusBadRequest, "workspace id is required")
	}
	id := c.Param("id")
	if id == "" {
		return echo.NewHTTPError(http.StatusBadRequest, "Note id is required")
	}

	var req UpdateNoteRequest
	if err := c.Bind(&req); err != nil {
		return echo.NewHTTPError(http.StatusBadRequest, err.Error())
	}

	if err := c.Validate(req); err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{
			"error": "Validation failed: " + err.Error(),
		})
	}

	existingNote, err := h.db.FindNote(model.Note{WorkspaceID: workspaceId, ID: id})

	if err != nil {
		return echo.NewHTTPError(http.StatusBadRequest, err.Error())
	}

	user := c.Get("user").(model.User)

	switch existingNote.Visibility {
	case "private":
		if existingNote.CreatedBy != user.ID {
			return echo.NewHTTPError(http.StatusForbidden, "you do not have permission to edit this Note")
		}
	case "public", "workspace":
		if !h.isUserWorkspaceMember(user.ID, workspaceId) {
			return echo.NewHTTPError(http.StatusForbidden, "you do not have permission to edit this Note")
		}
	}

	// Check if content is markdown and convert to TipTap JSON
	content := req.Content
	contentFormat := c.Request().Header.Get("X-Content-Format")
	if strings.ToLower(contentFormat) == "markdown" {
		tiptapJSON, err := util.MarkdownToTipTap(req.Content)
		if err != nil {
			return echo.NewHTTPError(http.StatusBadRequest, "Failed to convert markdown: "+err.Error())
		}
		content = tiptapJSON
	}

	var n model.Note

	n.WorkspaceID = workspaceId
	n.ID = existingNote.ID
	n.ParentID = req.ParentID
	n.Title = req.Title
	n.Content = content
	n.Visibility = existingNote.Visibility
	n.Pinned = existingNote.Pinned
	n.CreatedAt = existingNote.CreatedAt
	n.CreatedBy = existingNote.CreatedBy
	n.UpdatedAt = time.Now().UTC().Format(time.RFC3339)
	n.UpdatedBy = user.ID

	noteversion.Record(h.db, existingNote, n.Title, n.Content, false)
	err = h.db.UpdateNote(n)

	if err != nil {
		return echo.NewHTTPError(http.StatusBadRequest, err.Error())
	}

	notefile.SyncNote(h.db, n)
	h.notifyNoteEvent(model.WorkflowEventNoteUpdated, n, user.ID)

	return c.JSON(http.StatusOK, existingNote)
}

func (h Handler) UpdateNoteVisibility(c echo.Context) error {
	workspaceId := c.Param("workspaceId")
	if workspaceId == "" {
		return echo.NewHTTPError(http.StatusBadRequest, "workspace id is required")
	}
	id := c.Param("id")
	if id == "" {
		return echo.NewHTTPError(http.StatusBadRequest, "Note id is required")
	}
	visibility := c.Param("visibility")
	if visibility == "" {
		return echo.NewHTTPError(http.StatusBadRequest, "Note visibility is required")
	}

	switch visibility {
	case "public", "workspace", "private":
	default:
		return echo.NewHTTPError(http.StatusBadRequest, "Note visibility is invalid")
	}

	existingNote, err := h.db.FindNote(model.Note{ID: id})

	if err != nil {
		return echo.NewHTTPError(http.StatusBadRequest, err.Error())
	}

	user := c.Get("user").(model.User)

	if existingNote.CreatedBy != user.ID {
		return echo.NewHTTPError(http.StatusUnauthorized)
	}
	var n model.Note

	n.WorkspaceID = workspaceId
	n.ID = existingNote.ID
	n.ParentID = existingNote.ParentID
	n.Visibility = visibility
	n.Pinned = existingNote.Pinned
	n.Title = existingNote.Title
	n.Content = existingNote.Content
	n.CreatedAt = existingNote.CreatedAt
	n.CreatedBy = existingNote.CreatedBy
	n.UpdatedAt = time.Now().UTC().Format(time.RFC3339)
	n.UpdatedBy = user.ID

	err = h.db.UpdateNote(n)

	if err != nil {
		return echo.NewHTTPError(http.StatusBadRequest, err.Error())
	}

	h.notifyNoteEvent(model.WorkflowEventNoteUpdated, n, user.ID)

	return c.JSON(http.StatusOK, n)
}

func (h Handler) UpdateNotePin(c echo.Context) error {
	workspaceId := c.Param("workspaceId")
	if workspaceId == "" {
		return echo.NewHTTPError(http.StatusBadRequest, "workspace id is required")
	}
	id := c.Param("id")
	if id == "" {
		return echo.NewHTTPError(http.StatusBadRequest, "Note id is required")
	}

	var pinned bool
	switch c.Param("pinned") {
	case "true":
		pinned = true
	case "false":
		pinned = false
	default:
		return echo.NewHTTPError(http.StatusBadRequest, "Note pinned value is invalid")
	}

	existingNote, err := h.db.FindNote(model.Note{ID: id})

	if err != nil {
		return echo.NewHTTPError(http.StatusBadRequest, err.Error())
	}

	user := c.Get("user").(model.User)

	if existingNote.CreatedBy != user.ID {
		return echo.NewHTTPError(http.StatusUnauthorized)
	}
	var n model.Note

	n.WorkspaceID = workspaceId
	n.ID = existingNote.ID
	n.ParentID = existingNote.ParentID
	n.Visibility = existingNote.Visibility
	n.Pinned = pinned
	n.Title = existingNote.Title
	n.Content = existingNote.Content
	n.CreatedAt = existingNote.CreatedAt
	n.CreatedBy = existingNote.CreatedBy
	n.UpdatedAt = time.Now().UTC().Format(time.RFC3339)
	n.UpdatedBy = user.ID

	err = h.db.UpdateNote(n)

	if err != nil {
		return echo.NewHTTPError(http.StatusBadRequest, err.Error())
	}

	h.notifyNoteEvent(model.WorkflowEventNoteUpdated, n, user.ID)

	return c.JSON(http.StatusOK, n)
}

// UpdateNoteArchived archives the note or restores it. It is not an edit: the
// note keeps its updated time and no workflow runs.
func (h Handler) UpdateNoteArchived(c echo.Context) error {
	var archivedAt *string
	switch c.Param("archived") {
	case "true":
		now := time.Now().UTC().Format(time.RFC3339)
		archivedAt = &now
	case "false":
	default:
		return echo.NewHTTPError(http.StatusBadRequest, "Note archived value is invalid")
	}

	n, err := h.db.FindNote(model.Note{ID: c.Param("id")})
	if err != nil || n.WorkspaceID != c.Param("workspaceId") {
		return echo.NewHTTPError(http.StatusNotFound, "Note not found")
	}
	user := c.Get("user").(model.User)
	if n.CreatedBy != user.ID {
		return echo.NewHTTPError(http.StatusForbidden, "you do not have permission to archive this Note")
	}

	if err := h.db.SetNoteArchivedAt(n.ID, archivedAt); err != nil {
		return echo.NewHTTPError(http.StatusInternalServerError, err.Error())
	}
	n.ArchivedAt = archivedAt
	return c.JSON(http.StatusOK, n)
}
