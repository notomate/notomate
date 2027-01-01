// Package dbtest holds repository tests shared by the database drivers.
package dbtest

import (
	"fmt"
	"sort"
	"strings"
	"testing"

	"github.com/notomate/notomate/internal/db"
	"github.com/notomate/notomate/internal/model"
	"github.com/notomate/notomate/internal/search"
)

func noteContent(tags []string, lat, lng float64, text string) string {
	quoted := make([]string, len(tags))
	for i, t := range tags {
		quoted[i] = fmt.Sprintf("%q", t)
	}
	return fmt.Sprintf(`{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":%q}]},`+
		`{"type":"tagsNode","attrs":{"tags":[%s]}},`+
		`{"type":"locationNode","attrs":{"lat":%v,"lng":%v,"name":"Place","address":""}}]}`,
		text, strings.Join(quoted, ","), lat, lng)
}

func ids(notes []model.Note) string {
	out := make([]string, len(notes))
	for i, n := range notes {
		out[i] = n.ID
	}
	sort.Strings(out)
	return strings.Join(out, ",")
}

func indexAll(t *testing.T, s db.DB) {
	t.Helper()
	ix := search.NewIndexer(s, search.Options{})
	pending, err := s.FindNotesToIndex(100)
	if err != nil {
		t.Fatal(err)
	}
	for _, id := range pending {
		if err := ix.IndexNote(id); err != nil {
			t.Fatalf("index %s: %v", id, err)
		}
	}
	if left, _ := s.FindNotesToIndex(100); len(left) != 0 {
		t.Fatalf("still pending after indexing: %v", left)
	}
}

// SearchIndex exercises the search index repository and the indexer on a
// freshly migrated, empty database. Each driver's tests run it.
func SearchIndex(t *testing.T, s db.DB) {
	if err := s.CreateWorkspace(model.Workspace{ID: "ws", Name: "ws"}); err != nil {
		t.Fatal(err)
	}
	for _, n := range []model.Note{
		{ID: "n1", Title: "Alpha 100%", Visibility: "public", CreatedBy: "u1", Content: noteContent([]string{"Work", "urgent"}, 25.03, 121.56, "taipei trip")},
		{ID: "n2", Title: "Beta", Visibility: "workspace", CreatedBy: "u1", Content: noteContent([]string{"work"}, 35.68, 139.76, "tokyo")},
		{ID: "n3", Title: "Gamma", Visibility: "private", CreatedBy: "u2", Content: noteContent([]string{"work"}, 25.1, 121.5, "secret")},
		{ID: "n4", Title: "Delta", Visibility: "public", CreatedBy: "u1", Content: noteContent(nil, 0, 179.5, "fiji")},
		{ID: "n5", Title: "Plans", Visibility: "public", CreatedBy: "u1", Content: `{"type":"doc","content":[` +
			`{"type":"calendarNode","attrs":{"date":"2026-07-15","title":"Launch"}},` +
			`{"type":"ratingNode","attrs":{"rating":4,"maxRating":5,"label":""}},` +
			`{"type":"taskList","content":[{"type":"taskItem","attrs":{"checked":true}},{"type":"taskItem","attrs":{"checked":false}}]}]}`},
		{ID: "n6", Title: "Review", Visibility: "public", CreatedBy: "u1", Content: `{"type":"doc","content":[` +
			`{"type":"calendarNode","attrs":{"date":"2026-08-01","endDate":"2026-08-03","startTime":"09:30","endTime":"17:00","title":"Retro"}},` +
			`{"type":"ratingNode","attrs":{"rating":7,"maxRating":10,"label":"ok"}},` +
			`{"type":"taskList","content":[{"type":"taskItem","attrs":{"checked":true}}]}]}`},
	} {
		n.WorkspaceID = "ws"
		n.CreatedAt, n.UpdatedAt = "2026-01-01T00:00:00Z", "2026-01-01T00:00:00Z"
		if n.ID == "n4" { // Go's time.String() layout, as older rows have
			n.CreatedAt = "2026-03-01 08:00:00.123 +0000 UTC"
		}
		if err := s.CreateNote(n); err != nil {
			t.Fatal(err)
		}
	}
	if pending, _ := s.CountUnindexedNotes("ws"); pending != 6 {
		t.Fatalf("pending before indexing: %d", pending)
	}
	indexAll(t, s)

	find := func(f model.SearchFilter) string {
		t.Helper()
		f.WorkspaceID = "ws"
		if f.UserID == "" {
			f.UserID = "u1"
		}
		f.PageSize, f.PageNumber = 50, 1
		notes, err := s.SearchNotes(f)
		if err != nil {
			t.Fatalf("search %+v: %v", f, err)
		}
		return ids(notes)
	}
	cases := []struct {
		name string
		f    model.SearchFilter
		want string
	}{
		{"tag hides others' private notes", model.SearchFilter{Tags: []string{"work"}}, "n1,n2"},
		{"own private note visible", model.SearchFilter{UserID: "u2", Tags: []string{"work"}}, "n1,n2,n3"},
		{"all tags", model.SearchFilter{Tags: []string{"work", "urgent"}}, "n1"},
		{"any tag", model.SearchFilter{Tags: []string{"work", "urgent"}, MatchAnyTag: true}, "n1,n2"},
		{"keyword in content", model.SearchFilter{Terms: search.Terms("TAIPEI")}, "n1"},
		{"keywords all match", model.SearchFilter{Terms: search.Terms("alpha tokyo")}, ""},
		{"literal percent", model.SearchFilter{Terms: []string{"100%"}}, "n1"},
		{"underscore is not a wildcard", model.SearchFilter{Terms: []string{"1_0"}}, ""},
		{"json keys are not text", model.SearchFilter{Terms: []string{"paragraph"}}, ""},
		{"bbox", model.SearchFilter{BBox: &model.BBox{MinLng: 121, MinLat: 24.5, MaxLng: 122, MaxLat: 25.5}}, "n1"},
		{"bbox across antimeridian", model.SearchFilter{BBox: &model.BBox{MinLng: 170, MinLat: -10, MaxLng: -170, MaxLat: 10}}, "n4"},
		{"bbox and keyword", model.SearchFilter{Terms: []string{"beta"}, BBox: &model.BBox{MinLng: 121, MinLat: 24.5, MaxLng: 122, MaxLat: 25.5}}, ""},
		{"block type", model.SearchFilter{BlockTypes: []string{"locationNode"}}, "n1,n2,n4"},
		{"missing block type", model.SearchFilter{BlockTypes: []string{"image"}}, ""},
		{"created from", model.SearchFilter{DateFrom: "2026-02-01T00:00:00"}, "n4"},
		{"created before", model.SearchFilter{DateTo: "2026-02-01T00:00:00", Tags: []string{"work"}}, "n1,n2"},
		{"updated range", model.SearchFilter{DateField: "updated_at", DateFrom: "2026-02-01T00:00:00"}, ""},
		{"date and keyword", model.SearchFilter{Terms: []string{"fiji"}, DateTo: "2026-02-01T00:00:00"}, ""},
		{"block types match any", model.SearchFilter{BlockTypes: []string{"ratingNode", "tagsNode"}}, "n1,n2,n4,n5,n6"},
		{"nested block type", model.SearchFilter{BlockTypes: []string{"taskItem"}}, "n5,n6"},
		{"event in range", model.SearchFilter{EventFrom: "2026-07-01", EventTo: "2026-07-31"}, "n5"},
		{"event range is inclusive", model.SearchFilter{EventFrom: "2026-07-15", EventTo: "2026-08-01"}, "n5,n6"},
		{"event from only", model.SearchFilter{EventFrom: "2026-07-16"}, "n6"},
		{"event still running", model.SearchFilter{EventFrom: "2026-08-02", EventTo: "2026-08-02"}, "n6"},
		{"event ended", model.SearchFilter{EventFrom: "2026-08-04"}, ""},
		{"open tasks", model.SearchFilter{Tasks: "open"}, "n5"},
		{"all tasks done", model.SearchFilter{Tasks: "done"}, "n6"},
		{"rating at least 4", model.SearchFilter{MinRating: 4}, "n5"},
		{"rating scaled from 10", model.SearchFilter{MinRating: 3.5}, "n5,n6"},
		{"rating and tasks", model.SearchFilter{MinRating: 3, Tasks: "done"}, "n6"},
	}
	for _, c := range cases {
		if got := find(c.f); got != c.want {
			t.Errorf("%s: got %q, want %q", c.name, got, c.want)
		}
	}

	// By event date: the first event within the range, whatever its order in the note.
	for _, c := range []struct {
		asc  bool
		want string
	}{{true, "n5,n6"}, {false, "n6,n5"}} {
		notes, err := s.SearchNotes(model.SearchFilter{WorkspaceID: "ws", UserID: "u1", EventFrom: "2026-07-01",
			SortBy: "event_date", SortAsc: c.asc, PageSize: 50, PageNumber: 1})
		if err != nil || len(notes) != 2 || notes[0].ID+","+notes[1].ID != c.want {
			t.Errorf("sorted by event date, asc %v: got %v err %v, want %s", c.asc, notes, err, c.want)
		}
	}

	// Explore searches every workspace's public notes without a viewer.
	if err := s.CreateWorkspace(model.Workspace{ID: "ws2", Name: "ws2"}); err != nil {
		t.Fatal(err)
	}
	if err := s.CreateNote(model.Note{ID: "m1", WorkspaceID: "ws2", Title: "Other", Visibility: "public", CreatedBy: "u3",
		CreatedAt: "2026-01-01T00:00:00Z", UpdatedAt: "2026-01-01T00:00:00Z",
		Content: noteContent([]string{"work"}, 25.05, 121.52, "taipei")}); err != nil {
		t.Fatal(err)
	}
	indexAll(t, s)
	public := func(f model.SearchFilter) string {
		t.Helper()
		f.PageSize, f.PageNumber = 50, 1
		notes, err := s.SearchNotes(f)
		if err != nil {
			t.Fatalf("public search %+v: %v", f, err)
		}
		return ids(notes)
	}
	for _, c := range []struct {
		name string
		f    model.SearchFilter
		want string
	}{
		{"public across workspaces", model.SearchFilter{Tags: []string{"work"}}, "m1,n1"},
		{"public bbox", model.SearchFilter{BBox: &model.BBox{MinLng: 121, MinLat: 24.5, MaxLng: 122, MaxLat: 25.5}}, "m1,n1"},
		{"public events", model.SearchFilter{EventFrom: "2026-07-01", EventTo: "2026-08-31"}, "n5,n6"},
	} {
		if got := public(c.f); got != c.want {
			t.Errorf("%s: got %q, want %q", c.name, got, c.want)
		}
	}

	tags, err := s.FindTags(model.NoteScope{WorkspaceIDs: []string{"ws"}, UserID: "u1"}, "wo", 10)
	if err != nil || len(tags) != 1 || tags[0].Tag != "Work" && tags[0].Tag != "work" || tags[0].Count != 2 {
		t.Fatalf("tags: %+v err %v", tags, err)
	}

	tagRows, _ := s.FindNoteTags([]string{"n1"})
	locRows, _ := s.FindNoteLocations([]string{"n1"})
	if len(tagRows) != 2 || len(locRows) != 1 || locRows[0].Lat != 25.03 {
		t.Fatalf("note rows: %+v %+v", tagRows, locRows)
	}
	eventRows, err := s.FindNoteEvents([]string{"n5"})
	if err != nil || len(eventRows) != 1 || eventRows[0].Date != "2026-07-15" || eventRows[0].Title != "Launch" {
		t.Fatalf("event rows: %+v err %v", eventRows, err)
	}
	if rows, err := s.FindNoteEvents([]string{"n6"}); err != nil || len(rows) != 1 ||
		rows[0].EndDate != "2026-08-03" || rows[0].StartTime != "09:30" || rows[0].EndTime != "17:00" {
		t.Fatalf("event times: %+v err %v", rows, err)
	}

	for _, c := range []model.Comment{{ID: "c1", NoteID: "n1"}, {ID: "c2", NoteID: "n1"}, {ID: "c3", NoteID: "n2"}} {
		c.WorkspaceID, c.ThreadID, c.Body, c.CreatedBy = "ws", c.ID, "hi", "u1"
		if err := s.CreateComment(c); err != nil {
			t.Fatal(err)
		}
	}
	counts, err := s.CountNoteComments([]string{"n1", "n5"})
	if err != nil || len(counts) != 1 || counts["n1"] != 2 {
		t.Fatalf("comment counts: %v err %v", counts, err)
	}
	if counts, err := s.CountNoteComments(nil); err != nil || len(counts) != 0 {
		t.Fatalf("comment counts of no notes: %v err %v", counts, err)
	}

	// Updating a note marks it pending; the old index keeps serving results
	// until it is rebuilt.
	n1, _ := s.FindNote(model.Note{ID: "n1"})
	n1.Content = noteContent([]string{"done"}, 25.03, 121.56, "taipei trip")
	if err := s.UpdateNote(n1); err != nil {
		t.Fatal(err)
	}
	if pending, _ := s.FindNotesToIndex(10); len(pending) != 1 || pending[0] != "n1" {
		t.Fatalf("pending after update: %v", pending)
	}
	if got := find(model.SearchFilter{Tags: []string{"urgent"}}); got != "n1" {
		t.Fatalf("stale index should still answer: %q", got)
	}
	indexAll(t, s)
	if got := find(model.SearchFilter{Tags: []string{"urgent"}}); got != "" {
		t.Fatalf("reindexed note kept its old tag: %q", got)
	}
	if got := find(model.SearchFilter{Tags: []string{"done"}}); got != "n1" {
		t.Fatalf("new tag not found: %q", got)
	}

	// A change while a note is being indexed leaves it pending.
	n2, _ := s.FindNote(model.Note{ID: "n2"})
	if err := s.MarkNoteUnindexed("n2"); err != nil {
		t.Fatal(err)
	}
	if ok, err := s.ClaimNoteForIndexing("n2"); !ok || err != nil {
		t.Fatalf("claim: %v %v", ok, err)
	}
	if ok, _ := s.ClaimNoteForIndexing("n2"); ok {
		t.Fatal("a claimed note must not be claimed twice")
	}
	if err := s.UpdateNote(n2); err != nil {
		t.Fatal(err)
	}
	marked, err := s.ReplaceNoteSearchIndex("ws", "n2", search.Extract("ws", "n2", n2.Title, n2.Content, nil), "2026-01-02T00:00:00Z")
	if err != nil || marked {
		t.Fatalf("index of a changed note must not be marked done: marked=%v err=%v", marked, err)
	}
	if pending, _ := s.FindNotesToIndex(10); len(pending) != 1 || pending[0] != "n2" {
		t.Fatalf("changed note should stay pending: %v", pending)
	}

	// Claims left by a stopped indexer go back to pending.
	if ok, _ := s.ClaimNoteForIndexing("n2"); !ok {
		t.Fatal("claim n2")
	}
	if err := s.ResetSearchClaims(); err != nil {
		t.Fatal(err)
	}
	if pending, _ := s.FindNotesToIndex(10); len(pending) != 1 {
		t.Fatalf("reset claims: %v", pending)
	}
	indexAll(t, s)

	// Index rows of deleted notes are cleaned up.
	if err := s.DeleteNote(model.Note{ID: "n4"}); err != nil {
		t.Fatal(err)
	}
	removed, err := s.DeleteOrphanSearchIndex()
	if err != nil || removed != 5 { // note_search, note_locations, 3 note_blocks
		t.Fatalf("orphans removed: %d err %v", removed, err)
	}
	if pending, _ := s.CountUnindexedNotes("ws"); pending != 0 {
		t.Fatalf("pending at the end: %d", pending)
	}
}

// SearchWorkspaces checks that WorkspaceIDs limits a search, and its tag
// filter, to those workspaces: the home page searches only the viewer's own.
func SearchWorkspaces(t *testing.T, s db.DB) {
	for _, ws := range []string{"wa", "wb", "wc"} {
		if err := s.CreateWorkspace(model.Workspace{ID: ws, Name: ws}); err != nil {
			t.Fatal(err)
		}
		n := model.Note{ID: ws + "-n", WorkspaceID: ws, Title: ws, Visibility: "public", CreatedBy: "u1",
			Content:   noteContent([]string{"shared"}, 0, 0, "common words"),
			CreatedAt: "2026-01-01T00:00:00Z", UpdatedAt: "2026-01-01T00:00:00Z"}
		if err := s.CreateNote(n); err != nil {
			t.Fatal(err)
		}
	}
	indexAll(t, s)

	for name, f := range map[string]model.SearchFilter{
		"all":   {},
		"terms": {Terms: []string{"common"}},
		"tags":  {Tags: []string{"shared"}},
	} {
		f.UserID = "u2"
		f.WorkspaceIDs = []string{"wa", "wb"}
		f.PageSize = 20
		f.PageNumber = 1
		notes, err := s.SearchNotes(f)
		if err != nil {
			t.Fatalf("%s: %v", name, err)
		}
		if got := ids(notes); got != "wa-n,wb-n" {
			t.Errorf("%s: got %q, want wa-n,wb-n", name, got)
		}
	}

	blocks, err := s.CountBlocks(model.NoteScope{WorkspaceIDs: []string{"wa", "wb"}, UserID: "u2"})
	if err != nil {
		t.Fatal(err)
	}
	notesWithTags := 0
	for _, b := range blocks {
		if b.Type == "tagsNode" {
			notesWithTags = b.Notes
		}
	}
	if notesWithTags != 2 {
		t.Errorf("CountBlocks: tagsNode in %d notes, want 2 (got %+v)", notesWithTags, blocks)
	}
	if tags, err := s.FindTags(model.NoteScope{WorkspaceIDs: []string{"wa", "wb"}, UserID: "u2"}, "", 10); err != nil || len(tags) != 1 || tags[0].Count != 2 {
		t.Errorf("FindTags: %+v, %v, want shared in 2 notes", tags, err)
	}
	if none, err := s.FindTags(model.NoteScope{UserID: "u2"}, "", 10); err != nil || len(none) != 0 {
		t.Errorf("FindTags without workspaces: %+v, %v", none, err)
	}
	if none, err := s.CountBlocks(model.NoteScope{UserID: "u2"}); err != nil || len(none) != 0 {
		t.Errorf("CountBlocks without workspaces: %+v, %v", none, err)
	}
	if tasks, err := s.CountTasks(model.NoteScope{WorkspaceIDs: []string{"wa", "wb"}, UserID: "u2"}); err != nil || tasks != (model.TaskCount{}) {
		t.Errorf("CountTasks: %+v, %v", tasks, err)
	}
}
