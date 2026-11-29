package dbtest

import (
	"testing"
	"time"

	"github.com/notomate/notomate/internal/db"
	"github.com/notomate/notomate/internal/model"
	"github.com/notomate/notomate/internal/noteversion"
)

// NoteVersions exercises the note_versions repository and the
// noteversion.Record rules on a freshly migrated, empty database.
func NoteVersions(t *testing.T, s db.DB) {
	if err := s.CreateWorkspace(model.Workspace{ID: "ws", Name: "ws"}); err != nil {
		t.Fatal(err)
	}
	note := model.Note{WorkspaceID: "ws", ID: "n1", Title: "v0", Content: "c0", Visibility: "workspace",
		CreatedBy: "u1", UpdatedBy: "u1", CreatedAt: "2026-01-01T00:00:00Z", UpdatedAt: "2026-01-01T00:00:00Z"}
	if err := s.CreateNote(note); err != nil {
		t.Fatal(err)
	}

	clock := time.Date(2026, 3, 1, 9, 0, 0, 0, time.UTC)
	restore := noteversion.Now
	noteversion.Now = func() time.Time { return clock }
	t.Cleanup(func() { noteversion.Now = restore })

	// write applies an edit the way the write paths do.
	write := func(title, content, by string, force bool) bool {
		t.Helper()
		cur, err := s.FindNote(model.Note{ID: note.ID})
		if err != nil {
			t.Fatal(err)
		}
		created := noteversion.Record(s, cur, title, content, force)
		cur.Title, cur.Content, cur.UpdatedBy = title, content, by
		cur.UpdatedAt = clock.Format(time.RFC3339)
		if err := s.UpdateNote(cur); err != nil {
			t.Fatal(err)
		}
		return created
	}
	list := func() []model.NoteVersion {
		t.Helper()
		vs, err := s.FindNoteVersions(model.NoteVersionFilter{NoteID: note.ID})
		if err != nil {
			t.Fatal(err)
		}
		return vs
	}

	if noteversion.Record(s, note, note.Title, note.Content, false) {
		t.Error("unchanged write made a version")
	}
	if !write("v1", "c1", "u2", false) {
		t.Fatal("first change made no version")
	}
	clock = clock.Add(time.Minute)
	if write("v2", "c2", "u2", false) {
		t.Error("change within Interval made a version")
	}
	clock = clock.Add(noteversion.Interval)
	if !write("v3", "c3", "u3", false) {
		t.Error("change after Interval made no version")
	}

	vs := list()
	if len(vs) != 2 {
		t.Fatalf("got %d versions, want 2: %+v", len(vs), vs)
	}
	// Newest first; each holds the state before the write that took it.
	if vs[0].Title != "v2" || vs[0].CreatedBy != "u2" || vs[1].Title != "v0" || vs[1].CreatedBy != "u1" {
		t.Errorf("unexpected versions: %+v", vs)
	}
	if vs[0].Content != "" {
		t.Error("list returned content")
	}
	if vs[1].EditedAt != "2026-01-01T00:00:00Z" {
		t.Errorf("edited_at = %q, want the note's old updated_at", vs[1].EditedAt)
	}
	full, err := s.FindNoteVersion(vs[0].ID)
	if err != nil || full.Content != "c2" {
		t.Errorf("FindNoteVersion = %+v, %v", full, err)
	}
	latest, err := s.FindLatestNoteVersion(note.ID)
	if err != nil || latest.ID != vs[0].ID {
		t.Errorf("FindLatestNoteVersion = %+v, %v", latest, err)
	}

	// force (restore) ignores Interval but not a duplicate of the newest version.
	clock = clock.Add(time.Second)
	if !write("v2", "c2", "u1", true) {
		t.Error("forced change made no version")
	}
	if got := list(); len(got) != 3 || got[0].Title != "v3" {
		t.Errorf("after restore: %+v", got)
	}
	clock = clock.Add(time.Second)
	cur, _ := s.FindNote(model.Note{ID: note.ID})
	cur.Title = "v3"
	cur.Content = "c3"
	if noteversion.Record(s, cur, "x", "y", true) {
		t.Error("forced copy of the newest version made a version")
	}

	page, err := s.FindNoteVersions(model.NoteVersionFilter{NoteID: note.ID, Limit: 2})
	if err != nil || len(page) != 2 {
		t.Fatalf("page 1: %+v, %v", page, err)
	}
	rest, err := s.FindNoteVersions(model.NoteVersionFilter{NoteID: note.ID, Before: page[1].CreatedAt})
	if err != nil || len(rest) != 1 || rest[0].Title != "v0" {
		t.Errorf("page 2: %+v, %v", rest, err)
	}

	noteversion.RemoveNote(s, note.ID)
	if got := list(); len(got) != 0 {
		t.Errorf("after RemoveNote: %+v", got)
	}
}
