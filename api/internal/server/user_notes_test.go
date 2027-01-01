package server

import (
	"encoding/json"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/notomate/notomate/internal/api/auth"
	"github.com/notomate/notomate/internal/model"
)

// TestUserNotes checks what the pages of a user's notes tell to whom.
func TestUserNotes(t *testing.T) {
	e, db := newTestServer(t)
	must := func(err error) {
		t.Helper()
		if err != nil {
			t.Fatal(err)
		}
	}
	users := map[string]model.User{}
	must(db.CreateWorkspace(model.Workspace{ID: "ws1", Name: "ws1"}))
	for _, name := range []string{"ann", "bob", "left", "quiet"} {
		u := model.User{ID: name, Email: name + "@example.com", Name: name}
		users[name] = u
		must(db.CreateUser(u))
	}
	for _, name := range []string{"ann", "bob"} {
		must(db.CreateWorkspaceUser(model.WorkspaceUser{WorkspaceID: "ws1", UserID: name, Role: model.WorkspaceUserRoleUser}))
	}
	for _, n := range []model.Note{
		{ID: "1", Visibility: "public", CreatedBy: "ann"},
		{ID: "2", Visibility: "workspace", CreatedBy: "ann"},
		{ID: "3", Visibility: "private", CreatedBy: "ann"},
		{ID: "4", Visibility: "workspace", CreatedBy: "left"},
		{ID: "5", Visibility: "private", CreatedBy: "quiet"},
	} {
		n.WorkspaceID = "ws1"
		n.CreatedAt = time.Now().UTC().Format(time.RFC3339)
		must(db.CreateNote(n))
	}

	get := func(viewer, path string, res any) int {
		t.Helper()
		req := httptest.NewRequest("GET", "/api/v1"+path, nil)
		if u, ok := users[viewer]; ok {
			cookie, err := auth.CreateUserCookie(u, req)
			must(err)
			req.AddCookie(cookie)
		}
		rec := httptest.NewRecorder()
		e.ServeHTTP(rec, req)
		if strings.Contains(rec.Body.String(), "@example.com") {
			t.Errorf("%s holds an email address: %s", path, rec.Body)
		}
		if rec.Code == 200 {
			must(json.Unmarshal(rec.Body.Bytes(), res))
		}
		return rec.Code
	}

	// How many of each user's notes a viewer sees; -1 if they can't tell the user exists.
	for _, c := range []struct {
		viewer, user string
		want         int
	}{
		{"", "ann", 1},
		{"left", "ann", 1}, // in no workspace of theirs
		{"bob", "ann", 2},
		{"ann", "ann", 3},
		{"", "bob", -1},
		{"left", "bob", -1},
		{"ann", "bob", 0}, // a member without notes
		{"", "left", -1},
		{"ann", "left", 1}, // gone, but not their shared note
		{"left", "left", 0},
		{"ann", "quiet", -1}, // left only a private note
		{"ann", "nobody", -1},
	} {
		var profile struct{ ID, Name string }
		status, want := get(c.viewer, "/users/"+c.user, &profile), 200
		if c.want < 0 {
			want = 404
		}
		if status != want {
			t.Errorf("%q, profile of %s: status %d, want %d", c.viewer, c.user, status, want)
		}
		var found struct{ Notes []struct{ ID string } }
		var stats struct {
			Notes    int
			Activity []struct{ Count int }
		}
		if get(c.viewer, "/users/"+c.user+"/notes", &found) != 200 || get(c.viewer, "/users/"+c.user+"/stats", &stats) != 200 {
			t.Fatalf("%q, notes of %s failed", c.viewer, c.user)
		}
		created := 0
		for _, a := range stats.Activity {
			created += a.Count
		}
		if n := max(c.want, 0); len(found.Notes) != n || stats.Notes != n || created != n {
			t.Errorf("%q, notes of %s: %d found, %d counted, %d by date; want %d", c.viewer, c.user, len(found.Notes), stats.Notes, created, n)
		}
	}

	// The filters narrow what the viewer may see, and can't widen it.
	for path, want := range map[string]int{"visibility=private": 0, "visibility=workspace": 1, "creatorId=left": 2} {
		var found struct{ Notes []struct{ ID string } }
		if get("bob", "/users/ann/notes?"+path, &found); len(found.Notes) != want {
			t.Errorf("bob, notes of ann with %s: %d, want %d", path, len(found.Notes), want)
		}
	}

	// An expired session sees what a visitor does.
	req := httptest.NewRequest("GET", "/api/v1/users/ann", nil)
	req.Header.Set("Cookie", "token=expired")
	rec := httptest.NewRecorder()
	if e.ServeHTTP(rec, req); rec.Code != 200 {
		t.Errorf("with an invalid session: status %d, want 200", rec.Code)
	}
}
