package model

// NoteCollabState is the Yjs document of a note's collab room. Rooms are
// restored from it, so a tab that outlived its room merges with the new one
// instead of meeting an unrelated copy of the note.
type NoteCollabState struct {
	NoteID string `gorm:"primaryKey"`
	State  []byte
	// ContentHash identifies the title and content State was saved with; when
	// the note no longer matches, it was written outside the room.
	ContentHash string
	UpdatedAt   string
}
