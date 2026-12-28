package server

import (
	"database/sql"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/golang-migrate/migrate/v4"
	migratesqlite3 "github.com/golang-migrate/migrate/v4/database/sqlite3"
	_ "github.com/golang-migrate/migrate/v4/source/file"
	"github.com/labstack/echo/v4"
	"github.com/notomate/notomate/internal/api/auth"
	"github.com/notomate/notomate/internal/config"
	"github.com/notomate/notomate/internal/db"
	"github.com/notomate/notomate/internal/db/sqlitedb"
	"github.com/notomate/notomate/internal/model"
	"github.com/notomate/notomate/internal/storage/localfile"
)

// newTestServer runs the real routes on an empty SQLite database.
func newTestServer(t *testing.T) (*echo.Echo, db.DB) {
	t.Helper()
	config.Init()
	dir, err := os.MkdirTemp("", "access-test")
	if err != nil {
		t.Fatal(err)
	}
	dsn := filepath.Join(dir, "test.db")
	config.C.Set(config.DB_DSN, dsn)
	config.C.Set(config.APP_SECRET, "test-secret")
	config.C.Set(config.UPLOAD_TMP_DIR, filepath.Join(dir, "tus"))
	conn, err := sql.Open("sqlite3", dsn)
	if err != nil {
		t.Fatal(err)
	}
	driver, err := migratesqlite3.WithInstance(conn, &migratesqlite3.Config{})
	if err != nil {
		t.Fatal(err)
	}
	m, err := migrate.NewWithDatabaseInstance("file://../../migrations/sqlite3", "main", driver)
	if err != nil {
		t.Fatal(err)
	}
	if err := m.Up(); err != nil {
		t.Fatal(err)
	}
	conn.Close()
	database, err := sqlitedb.NewSqliteDB()
	if err != nil {
		t.Fatal(err)
	}
	e, err := New(database, localfile.NewLocalFileStorage(filepath.ToSlash(dir)+"/uploads/"), nil)
	if err != nil {
		t.Fatal(err)
	}
	return e, database
}

// TestWorkspaceAccess sends requests through the real routes as a member of
// ws1, as someone who only belongs to ws2, and signed out.
func TestWorkspaceAccess(t *testing.T) {
	e, db := newTestServer(t)

	must := func(err error) {
		t.Helper()
		if err != nil {
			t.Fatal(err)
		}
	}
	users := map[string]model.User{}
	for name, ws := range map[string]string{"member": "ws1", "outsider": "ws2"} {
		u := model.User{ID: name, Email: name + "@example.com", Name: name}
		users[name] = u
		must(db.CreateUser(u))
		must(db.CreateWorkspace(model.Workspace{ID: ws, Name: ws}))
		must(db.CreateWorkspaceUser(model.WorkspaceUser{WorkspaceID: ws, UserID: name, Role: model.WorkspaceUserRoleOwner}))
	}
	for _, v := range []string{"public", "workspace", "private"} {
		must(db.CreateNote(model.Note{ID: "n-" + v, WorkspaceID: "ws1", Title: v, Visibility: v, CreatedBy: "member"}))
	}
	// v-embedded is shown in the public note, v-internal in the workspace one.
	for id, visibility := range map[string]string{"v-public": "public", "v-embedded": "private", "v-internal": "workspace"} {
		must(db.CreateView(model.View{ID: id, WorkspaceID: "ws1", Name: id, Type: "kanban", Visibility: visibility, CreatedBy: "member"}))
		must(db.CreateViewObject(model.ViewObject{ID: "o-" + id, ViewID: id, Name: "o", Type: "kanban_column"}))
	}
	must(db.CreateView(model.View{ID: "v-other", WorkspaceID: "ws2", Name: "other", Type: "kanban", Visibility: "public", CreatedBy: "outsider"}))
	for note, view := range map[string]string{"n-public": "v-embedded", "n-workspace": "v-internal"} {
		if _, err := db.ReplaceNoteSearchIndex("ws1", note, model.NoteSearchIndex{ViewRefs: []model.NoteViewRef{{WorkspaceID: "ws1", NoteID: note, ViewID: view}}}, "2026-01-01T00:00:00Z"); err != nil {
			t.Fatal(err)
		}
	}
	must(db.CreateFile(model.File{ID: "f1", WorkspaceID: "ws1", Name: "f1.txt", OriginalFilename: "f1.txt"}))

	request := func(user, method, path, body string) int {
		t.Helper()
		req := httptest.NewRequest(method, "/api/v1/workspaces/"+path, strings.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		if u, ok := users[user]; ok {
			cookie, err := auth.CreateUserCookie(u, req)
			if err != nil {
				t.Fatal(err)
			}
			req.AddCookie(cookie)
		}
		rec := httptest.NewRecorder()
		e.ServeHTTP(rec, req)
		return rec.Code
	}
	const note, view, object = `{"visibility":"workspace","title":"x"}`, `{"name":"x","type":"kanban"}`, `{"name":"x","type":"kanban_column"}`

	for _, c := range []struct {
		user, method, path, body string
		want                     int
	}{
		// What a public note shows stays readable.
		{"outsider", "GET", "ws1/notes/n-public", "", 200},
		{"outsider", "GET", "ws1/notes/n-public/comments", "", 200},
		{"", "GET", "ws1/notes/n-public/comments", "", 200},
		{"outsider", "POST", "ws1/notes/n-public/comments", `{"body":"hi"}`, 201},
		{"outsider", "GET", "ws1/views/v-public", "", 200},
		{"outsider", "GET", "ws1/views/v-embedded", "", 200},
		{"outsider", "GET", "ws1/views/v-embedded/objects", "", 200},
		{"outsider", "GET", "ws1/views/v-embedded/objects/o-v-embedded", "", 200},

		// The rest is for members.
		{"outsider", "GET", "ws1", "", 403},
		{"outsider", "GET", "ws1/members", "", 403},
		{"outsider", "GET", "ws1/stats/note-counts-by-date", "", 403},
		{"outsider", "GET", "ws1/notes/n-workspace", "", 403},
		{"outsider", "GET", "ws1/notes/n-workspace/comments", "", 403},
		{"", "GET", "ws1/notes/n-workspace/comments", "", 403},
		{"outsider", "POST", "ws1/notes/n-workspace/comments", `{"body":"hi"}`, 403},
		{"outsider", "POST", "ws1/notes/n-private/comments", `{"body":"hi"}`, 403},
		{"outsider", "POST", "ws1/notes", note, 403},
		{"outsider", "PUT", "ws1/notes/n-public", note, 403},
		{"outsider", "GET", "ws1/notes/n-workspace/views", "", 403},
		{"outsider", "GET", "ws1/views", "", 403},
		{"outsider", "GET", "ws1/views/v-internal", "", 403},
		{"outsider", "GET", "ws1/views/v-internal/objects", "", 403},
		{"outsider", "GET", "ws1/views/v-internal/objects/o-v-internal", "", 403},
		{"outsider", "POST", "ws1/views", view, 403},
		{"outsider", "PUT", "ws1/views/v-public", view, 403},
		{"outsider", "DELETE", "ws1/views/v-public", "", 403},
		{"outsider", "POST", "ws1/views/v-public/objects", object, 403},
		{"outsider", "PUT", "ws1/views/v-public/objects/o-v-public", object, 403},
		{"outsider", "DELETE", "ws1/views/v-public/objects/o-v-public", "", 403},
		{"outsider", "PATCH", "ws1/files/f1", `{"original_filename":"x"}`, 403},
		{"outsider", "DELETE", "ws1/files/f1", "", 403},

		// Nor can they be reached through a workspace the user does belong to.
		{"outsider", "GET", "ws2/notes/n-workspace", "", 400},
		{"outsider", "PUT", "ws2/notes/n-workspace", note, 400},
		{"outsider", "POST", "ws2/notes/n-workspace/comments", `{"body":"hi"}`, 400},
		{"outsider", "GET", "ws2/views/v-internal", "", 400},
		{"outsider", "PUT", "ws2/views/v-internal", view, 400},
		{"outsider", "DELETE", "ws2/views/v-internal", "", 400},
		{"outsider", "GET", "ws2/views/v-internal/objects", "", 404},
		{"outsider", "GET", "ws2/views/v-other/objects/o-v-internal", "", 404},
		{"outsider", "PUT", "ws2/views/v-other/objects/o-v-internal", object, 404},
		{"outsider", "DELETE", "ws2/views/v-other/objects/o-v-internal", "", 404},
		{"outsider", "DELETE", "ws2/files/f1", "", 404},

		// Members keep everything.
		{"member", "GET", "ws1", "", 200},
		{"member", "GET", "ws1/members", "", 200},
		{"member", "GET", "ws1/stats/note-counts-by-date", "", 200},
		{"member", "GET", "ws1/notes/n-workspace", "", 200},
		{"member", "GET", "ws1/notes/n-workspace/comments", "", 200},
		{"member", "POST", "ws1/notes/n-workspace/comments", `{"body":"hi"}`, 201},
		{"member", "GET", "ws1/notes/n-workspace/views", "", 200},
		{"member", "POST", "ws1/notes", note, 201},
		{"member", "PUT", "ws1/notes/n-workspace", note, 200},
		{"member", "GET", "ws1/views", "", 200},
		{"member", "GET", "ws1/views/v-internal/objects/o-v-internal", "", 200},
		{"member", "POST", "ws1/views", view, 201},
		{"member", "PUT", "ws1/views/v-internal", view, 200},
		{"member", "POST", "ws1/views/v-internal/objects", object, 201},
		{"member", "PUT", "ws1/views/v-internal/objects/o-v-internal", object, 200},
		{"member", "DELETE", "ws1/views/v-internal/objects/o-v-internal", "", 204},
		{"member", "DELETE", "ws1/views/v-internal", "", 204},
		{"member", "PATCH", "ws1/files/f1", `{"original_filename":"x"}`, 200},
	} {
		if got := request(c.user, c.method, c.path, c.body); got != c.want {
			t.Errorf("%q %s %s: status %d, want %d", c.user, c.method, c.path, got, c.want)
		}
	}
	if _, err := db.FindFileByID("f1"); err != nil {
		t.Errorf("the file is gone: %v", err)
	}
}
