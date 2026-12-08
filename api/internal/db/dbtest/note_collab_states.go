package dbtest

import (
	"bytes"
	"errors"
	"testing"

	"github.com/notomate/notomate/internal/db"
	"github.com/notomate/notomate/internal/model"
	"gorm.io/gorm"
)

// NoteCollabStates exercises the note_collab_states repository on a freshly
// migrated, empty database.
func NoteCollabStates(t *testing.T, s db.DB) {
	if err := s.CreateWorkspace(model.Workspace{ID: "ws", Name: "ws"}); err != nil {
		t.Fatal(err)
	}
	if err := s.CreateNote(model.Note{WorkspaceID: "ws", ID: "n1", Visibility: "workspace"}); err != nil {
		t.Fatal(err)
	}
	expect := func(state []byte, hash string) {
		t.Helper()
		st, err := s.FindNoteCollabState("n1")
		if err != nil || !bytes.Equal(st.State, state) || st.ContentHash != hash {
			t.Fatalf("state = %v %q, %v; want %v %q", st.State, st.ContentHash, err, state, hash)
		}
	}
	claim := func(state []byte, hash string, want bool) {
		t.Helper()
		got, err := s.ClaimNoteCollabState(model.NoteCollabState{NoteID: "n1", State: state, ContentHash: hash, UpdatedAt: "now"})
		if err != nil || got != want {
			t.Fatalf("claim %q = %v, %v; want %v", hash, got, err, want)
		}
	}

	if _, err := s.FindNoteCollabState("n1"); !errors.Is(err, gorm.ErrRecordNotFound) {
		t.Fatalf("find before save: %v", err)
	}
	first := []byte{0, 1, 255, 0}
	claim(first, "h1", true)
	claim([]byte{2}, "h1", false)
	expect(first, "h1")
	claim([]byte{3}, "h2", true)
	expect([]byte{3}, "h2")

	large := bytes.Repeat([]byte{0, 200}, 100_000)
	for _, state := range [][]byte{{4}, large} {
		if err := s.SaveNoteCollabState(model.NoteCollabState{NoteID: "n1", State: state, ContentHash: "h2", UpdatedAt: "now"}); err != nil {
			t.Fatal(err)
		}
		expect(state, "h2")
	}

	if err := s.DeleteNoteCollabState("n1"); err != nil {
		t.Fatal(err)
	}
	if _, err := s.FindNoteCollabState("n1"); !errors.Is(err, gorm.ErrRecordNotFound) {
		t.Fatalf("find after delete: %v", err)
	}
}
