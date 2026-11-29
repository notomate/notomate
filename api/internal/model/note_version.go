package model

// NoteVersion is a past state of a note, saved before a write replaced it.
type NoteVersion struct {
	ID          string `json:"id"`
	WorkspaceID string `json:"workspace_id"`
	NoteID      string `json:"note_id"`
	Title       string `json:"title"`
	Content     string `json:"content,omitempty"`
	// CreatedAt is when the version was taken; EditedAt and CreatedBy are
	// when and by whom this state was last edited.
	CreatedAt string `json:"created_at"`
	EditedAt  string `json:"edited_at"`
	CreatedBy string `json:"created_by"`
}

type NoteVersionFilter struct {
	NoteID string
	// Before keeps versions created strictly before this RFC3339 time (paging).
	Before string
	Limit  int
}
