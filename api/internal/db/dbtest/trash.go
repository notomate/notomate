package dbtest

import (
	"errors"
	"testing"

	"github.com/notomate/notomate/internal/db"
	"github.com/notomate/notomate/internal/model"
	"gorm.io/gorm"
)

// Trash checks that a note in the trash is found nowhere but there, and is
// back everywhere once restored.
func Trash(t *testing.T, s db.DB) {
	must := func(err error) {
		t.Helper()
		if err != nil {
			t.Fatal(err)
		}
	}
	must(s.CreateWorkspace(model.Workspace{ID: "ws", Name: "ws"}))
	for _, id := range []string{"a", "b"} {
		must(s.CreateNote(model.Note{
			ID: id, WorkspaceID: "ws", Title: "Trip " + id, Visibility: "public", CreatedBy: "u1",
			CreatedAt: "2026-01-02T10:00:00Z", UpdatedAt: "2026-01-02T10:00:00Z",
			Content: `{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"#hike"}]},{"type":"taskList","content":[{"type":"taskItem","attrs":{"checked":false}}]}]}`,
		}))
		must(s.ReplaceNoteFiles("ws", id, "", []string{id + ".png"}))
	}
	indexAll(t, s)

	visible := func() map[string]int64 {
		t.Helper()
		got := map[string]int64{}
		notes, err := s.FindNotes(model.NoteFilter{WorkspaceID: "ws", UserID: "u1", Archived: model.ArchivedInclude, PageNumber: 1, PageSize: 10})
		must(err)
		got["list"] = int64(len(notes))
		notes, err = s.FindNotes(model.NoteFilter{PageNumber: 1, PageSize: 10})
		must(err)
		got["explore"] = int64(len(notes))
		notes, err = s.SearchNotes(model.SearchFilter{WorkspaceID: "ws", UserID: "u1", Terms: []string{"trip"}, PageNumber: 1, PageSize: 10})
		must(err)
		got["search"] = int64(len(notes))
		tasks, err := s.CountTasks(model.NoteScope{WorkspaceIDs: []string{"ws"}, UserID: "u1"})
		must(err)
		got["tasks"] = int64(tasks.Open)
		counts, err := s.GetNoteCountsByDate(model.NoteScope{WorkspaceIDs: []string{"ws"}, UserID: "u1"}, "2026-01-01", 0)
		must(err)
		got["dates"] = int64(counts["2026-01-02"])
		public, err := s.IsFileInPublicNote("ws", "a.png")
		must(err)
		got["file"] = 1
		if public {
			got["file"] = 2
		}
		return got
	}
	expect := func(when string, want int64) {
		t.Helper()
		for name, n := range visible() {
			if n != want {
				t.Errorf("%s: %s sees %d, want %d", when, name, n, want)
			}
		}
	}
	expect("before", 2)

	at := "2026-02-01T00:00:00Z"
	must(s.SetNoteDeletedAt("a", &at))
	expect("in the trash", 1)
	if _, err := s.FindNote(model.Note{ID: "a"}); !errors.Is(err, gorm.ErrRecordNotFound) {
		t.Errorf("FindNote in the trash: %v", err)
	}
	using, err := s.FindNotesUsingFile("ws", "a.png")
	must(err)
	if len(using) != 1 || using[0].DeletedAt == nil {
		t.Errorf("notes using a.png: %+v", using)
	}

	// The indexer leaves the note alone until it is restored.
	must(s.MarkNoteUnindexed("a"))
	pending, err := s.FindNotesToIndex(10)
	must(err)
	n, err := s.CountUnindexedNotes("ws")
	must(err)
	if len(pending) != 0 || n != 0 {
		t.Errorf("pending in the trash: %v, %d", pending, n)
	}

	for _, c := range []struct {
		f    model.TrashFilter
		want int
	}{
		{model.TrashFilter{WorkspaceID: "ws", UserID: "u1"}, 1},
		{model.TrashFilter{NoteID: "a"}, 1},
		{model.TrashFilter{NoteID: "b"}, 0},
		{model.TrashFilter{WorkspaceID: "ws", UserID: "u2"}, 0},
		{model.TrashFilter{WorkspaceID: "other"}, 0},
		{model.TrashFilter{DeletedBefore: at}, 0},
		{model.TrashFilter{DeletedBefore: "2026-02-01T00:00:01Z", Limit: 5}, 1},
	} {
		notes, err := s.FindTrashedNotes(c.f)
		must(err)
		if len(notes) != c.want {
			t.Errorf("trash %+v: %d notes, want %d", c.f, len(notes), c.want)
		}
	}

	must(s.SetNoteDeletedAt("a", nil))
	expect("restored", 2)
	if _, err := s.FindNote(model.Note{ID: "a"}); err != nil {
		t.Errorf("FindNote restored: %v", err)
	}
}
