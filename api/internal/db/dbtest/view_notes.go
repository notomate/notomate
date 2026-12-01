package dbtest

import (
	"fmt"
	"testing"

	"github.com/notomate/notomate/internal/db"
	"github.com/notomate/notomate/internal/model"
)

// ViewNotes checks that the indexer records which notes embed which views,
// and that FindViewNotes lists them per view, hiding notes the user can't see.
func ViewNotes(t *testing.T, s db.DB) {
	if err := s.CreateWorkspace(model.Workspace{ID: "ws", Name: "ws"}); err != nil {
		t.Fatal(err)
	}
	embed := func(viewIDs ...string) string {
		c := `{"type":"doc","content":[`
		for i, id := range viewIDs {
			if i > 0 {
				c += ","
			}
			c += fmt.Sprintf(`{"type":"viewNode","attrs":{"viewId":%q,"viewType":"map"}}`, id)
		}
		return c + "]}"
	}
	for _, n := range []model.Note{
		{ID: "n1", Title: "Beta", Visibility: "workspace", CreatedBy: "u1", Content: embed("v1", "v2")},
		{ID: "n2", Title: "Alpha", Visibility: "workspace", CreatedBy: "u1", Content: embed("v1")},
		{ID: "n3", Title: "Secret", Visibility: "private", CreatedBy: "u2", Content: embed("v1")},
	} {
		n.WorkspaceID = "ws"
		n.CreatedAt, n.UpdatedAt = "2026-01-01T00:00:00Z", "2026-01-01T00:00:00Z"
		if err := s.CreateNote(n); err != nil {
			t.Fatal(err)
		}
	}
	indexAll(t, s)

	got := func(userID string) string {
		t.Helper()
		res, err := s.FindViewNotes("ws", userID, []string{"v1", "v2", "v3"})
		if err != nil {
			t.Fatal(err)
		}
		out := ""
		for _, r := range res {
			out += r.ViewID + ":" + r.NoteID + "(" + r.Title + ") "
		}
		return out
	}
	if g := got("u1"); g != "v1:n2(Alpha) v1:n1(Beta) v2:n1(Beta) " && g != "v1:n2(Alpha) v2:n1(Beta) v1:n1(Beta) " {
		t.Errorf("u1 (another user's private note hidden): %s", g)
	}
	if g := got("u2"); g != "v1:n2(Alpha) v1:n1(Beta) v2:n1(Beta) v1:n3(Secret) " && g != "v1:n2(Alpha) v2:n1(Beta) v1:n1(Beta) v1:n3(Secret) " {
		t.Errorf("u2 (own private note shown): %s", g)
	}
	if res, err := s.FindViewNotes("ws", "u1", nil); err != nil || len(res) != 0 {
		t.Errorf("no views: %v %v", res, err)
	}
}
