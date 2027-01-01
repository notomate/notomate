package dbtest

import (
	"testing"

	"github.com/notomate/notomate/internal/db"
	"github.com/notomate/notomate/internal/model"
)

// NoteScopes checks which notes each model.NoteScope covers, in every query
// that takes one.
func NoteScopes(t *testing.T, s db.DB) {
	must := func(err error) {
		t.Helper()
		if err != nil {
			t.Fatal(err)
		}
	}
	for _, ws := range []string{"wa", "wb"} {
		must(s.CreateWorkspace(model.Workspace{ID: ws, Name: ws}))
	}
	archivedAt := "2026-01-03T00:00:00Z"
	for _, n := range []model.Note{
		{ID: "a-public", WorkspaceID: "wa", Visibility: "public", CreatedBy: "u1"},
		{ID: "a-child", WorkspaceID: "wa", Visibility: "public", CreatedBy: "u1", ParentID: "a-public"},
		{ID: "a-workspace", WorkspaceID: "wa", Visibility: "workspace", CreatedBy: "u1"},
		{ID: "a-private", WorkspaceID: "wa", Visibility: "private", CreatedBy: "u1"},
		{ID: "a-other", WorkspaceID: "wa", Visibility: "public", CreatedBy: "u2"},
		{ID: "b-public", WorkspaceID: "wb", Visibility: "public", CreatedBy: "u1"},
		{ID: "b-archived", WorkspaceID: "wb", Visibility: "public", CreatedBy: "u1"},
	} {
		n.Title = n.ID
		n.Content = noteContent([]string{"shared"}, 0, 0, "words")
		n.CreatedAt = "2026-01-02T10:00:00Z"
		n.UpdatedAt = n.CreatedAt
		must(s.CreateNote(n))
	}
	must(s.SetNoteArchivedAt("b-archived", &archivedAt))
	indexAll(t, s)

	for _, c := range []struct {
		name  string
		scope model.NoteScope
		want  int
		// archived ones that only the counts per date include
		archived int
	}{
		{"nothing", model.NoteScope{UserID: "u1", CreatedBy: "u1"}, 0, 0},
		{"workspace, author", model.NoteScope{WorkspaceIDs: []string{"wa"}, UserID: "u1"}, 5, 0},
		{"workspace, other member", model.NoteScope{WorkspaceIDs: []string{"wa"}, UserID: "u2"}, 4, 0},
		{"member's notes, seen by another", model.NoteScope{WorkspaceIDs: []string{"wa"}, UserID: "u2", CreatedBy: "u1"}, 3, 0},
		{"my notes", model.NoteScope{WorkspaceIDs: []string{"wa", "wb"}, UserID: "u1", CreatedBy: "u1"}, 5, 1},
		{"explore", model.NoteScope{Public: true}, 3, 0},
		{"a user, to a visitor", model.NoteScope{Public: true, CreatedBy: "u1"}, 2, 0},
		{"a user, to someone in no workspace of theirs", model.NoteScope{Public: true, UserID: "u3", WorkspaceIDs: []string{"wc"}, CreatedBy: "u1"}, 2, 0},
		{"a user, to another member of wa", model.NoteScope{Public: true, UserID: "u2", WorkspaceIDs: []string{"wa"}, CreatedBy: "u1"}, 4, 0},
		{"a user, to themselves", model.NoteScope{Public: true, UserID: "u1", WorkspaceIDs: []string{"wa", "wb"}, CreatedBy: "u1"}, 5, 1},
		{"a user who left, to themselves", model.NoteScope{Public: true, UserID: "u1", CreatedBy: "u1"}, 2, 0},
	} {
		n, err := s.CountNotes(c.scope)
		must(err)
		if int(n) != c.want {
			t.Errorf("%s: CountNotes %d, want %d", c.name, n, c.want)
		}
		dates, err := s.GetNoteCountsByDate(c.scope, "2026-01-01", 0)
		must(err)
		if got := dates["2026-01-02"]; got != c.want+c.archived {
			t.Errorf("%s: GetNoteCountsByDate %d, want %d", c.name, got, c.want+c.archived)
		}
		tags, err := s.FindTags(c.scope, "", 10)
		must(err)
		tagged := 0
		for _, tag := range tags {
			tagged += tag.Count
		}
		blocks, err := s.CountBlocks(c.scope)
		must(err)
		withTags := 0
		for _, b := range blocks {
			if b.Type == "tagsNode" {
				withTags = b.Notes
			}
		}
		if tagged != c.want || withTags != c.want {
			t.Errorf("%s: FindTags %d, CountBlocks %d, want %d", c.name, tagged, withTags, c.want)
		}
		// A search of the same scope finds the same notes, by tag too.
		if c.scope.Public {
			for _, tags := range [][]string{nil, {"shared"}} {
				notes, err := s.SearchNotes(model.SearchFilter{Public: true, WorkspaceIDs: c.scope.WorkspaceIDs, UserID: c.scope.UserID, CreatedBy: c.scope.CreatedBy, Tags: tags, PageSize: 20, PageNumber: 1})
				must(err)
				if len(notes) != c.want {
					t.Errorf("%s: SearchNotes with tags %v %q, want %d", c.name, tags, ids(notes), c.want)
				}
			}
		}
		_, err = s.CountTasks(c.scope)
		must(err)
	}

	for visibility, want := range map[string]string{"private": "a-private", "workspace": "a-workspace", "public": "a-child,a-public,b-public"} {
		notes, err := s.SearchNotes(model.SearchFilter{WorkspaceIDs: []string{"wa", "wb"}, UserID: "u1", CreatedBy: "u1", Visibility: visibility, PageSize: 10, PageNumber: 1})
		must(err)
		if got := ids(notes); got != want {
			t.Errorf("visibility %s: %q, want %q", visibility, got, want)
		}
	}

	// Archived notes show to those in the workspace, never as public ones.
	for _, c := range []struct {
		workspaces []string
		want       string
	}{{[]string{"wb"}, "b-archived"}, {nil, ""}} {
		notes, err := s.SearchNotes(model.SearchFilter{Public: true, WorkspaceIDs: c.workspaces, UserID: "u1", CreatedBy: "u1", Archived: model.ArchivedOnly, PageSize: 10, PageNumber: 1})
		must(err)
		if got := ids(notes); got != c.want {
			t.Errorf("archived, in %v: %q, want %q", c.workspaces, got, c.want)
		}
	}
}
