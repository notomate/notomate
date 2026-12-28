package model

// Values of the Archived filters. The zero value leaves archived notes out, so
// they only show where they are asked for.
const (
	ArchivedExclude = ""
	ArchivedOnly    = "only"
	ArchivedInclude = "include"
)

type NoteFilter struct {
	WorkspaceID string
	NoteIDs     string
	PageSize    int
	PageNumber  int
	UserID      string
	// Terms are normalized keywords (search.Terms), all matched against the
	// search index.
	Terms      []string
	SortBy     string // "updated_at" or "created_at" (default)
	SortAsc    bool   // oldest first; newest first by default
	ParentID   string // filter by parent note id; use "null" to get root notes
	PinnedOnly bool   // filter to only pinned notes
	CreatedBy  string // filter by creator user id
	Archived   string // ArchivedExclude (default), ArchivedOnly or ArchivedInclude
	// BlockTypes keeps notes with a node of any of these
	// TipTap types (e.g. "image", "taskList"). Names must be plain identifiers.
	BlockTypes []string
	DateField  string // "updated_at" or "created_at" (default); the column From/To apply to
	DateFrom   string // inclusive lower bound, UTC "2006-01-02T15:04:05"
	DateTo     string // exclusive upper bound, UTC "2006-01-02T15:04:05"
}

type TrashFilter struct {
	WorkspaceID   string
	UserID        string // the note's creator
	NoteID        string
	DeletedBefore string // exclusive, RFC3339 in UTC
	Limit         int    // 0 for all
}

type Note struct {
	WorkspaceID string `json:"workspace_id"`
	ID          string `json:"id"`
	ParentID    string `json:"parent_id"`
	Title       string `json:"title"`
	Content     string `json:"content"`
	Visibility  string `json:"visibility"`
	Pinned      bool   `json:"pinned"`
	CreatedAt   string `json:"created_at"`
	CreatedBy   string `json:"created_by"`
	UpdatedAt   string `json:"updated_at"`
	UpdatedBy   string `json:"updated_by"`
	// ArchivedAt is when the note was archived; nil if it isn't. Only
	// SetNoteArchivedAt changes it: UpdateNote leaves it alone, so a save from
	// the collab room can't undo an archive made in the meantime.
	ArchivedAt *string `json:"archived_at"`
	// DeletedAt is when the note was moved to the trash; nil if it wasn't. A
	// note in the trash is only found by FindTrashedNotes; see internal/trash.
	DeletedAt *string `json:"-"`
	// SearchIndexedAt is when the search indexer last processed this note's
	// content; nil means the index is missing or stale. UpdateNote always
	// resets it.
	SearchIndexedAt *string `json:"-"`
}
