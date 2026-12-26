package handler

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/go-playground/validator/v10"
	"github.com/labstack/echo/v4"
	"github.com/notomate/notomate/internal/api/validate"
	"github.com/notomate/notomate/internal/model"
)

const blankDoc = `{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":""}]}]}`

func TestIsBlank(t *testing.T) {
	doc := func(nodes string) string { return `{"type":"doc","content":[` + nodes + `]}` }
	for _, c := range []struct {
		title, content string
		want           bool
	}{
		{"", "", true},
		{" ", blankDoc, true},
		{"", doc(`{"type":"heading"},{"type":"bulletList","content":[{"type":"listItem","content":[{"type":"paragraph"}]}]}`), true},
		{"Title", blankDoc, false},
		{"", doc(`{"type":"paragraph","content":[{"type":"text","text":"x"}]}`), false},
		{"", doc(`{"type":"image","attrs":{"src":"a.png"}}`), false},
		{"", doc(`{"type":"horizontalRule"}`), false},
		{"", "plain text", false},
	} {
		if got := isBlank(c.title, c.content); got != c.want {
			t.Errorf("isBlank(%q, %s) = %v", c.title, c.content, got)
		}
	}
}

func TestDeleteBlankNote(t *testing.T) {
	env := setupTusTest(t)
	db := env.h.db
	typed := `{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"hi"}]}]}`

	for _, c := range []struct {
		name    string
		edit    func(n *model.Note)
		extra   func(id string) error
		user    model.User
		deleted bool
	}{
		{name: "blank", deleted: true},
		{name: "title", edit: func(n *model.Note) { n.Title = "T" }},
		{name: "content", edit: func(n *model.Note) { n.Content = typed }},
		{name: "shared", edit: func(n *model.Note) { n.Visibility = "workspace" }},
		{name: "subpage", edit: func(n *model.Note) { n.ParentID = "p" }},
		{name: "pinned", edit: func(n *model.Note) { n.Pinned = true }},
		{name: "other-user", user: env.outsider},
		{name: "child", extra: func(id string) error {
			return db.CreateNote(model.Note{ID: "kid", WorkspaceID: "ws1", ParentID: id, Visibility: "private", CreatedBy: env.member.ID})
		}},
		{name: "archived", edit: func(n *model.Note) { at := "2026-01-01T00:00:00Z"; n.ArchivedAt = &at }},
		{name: "archived-child", extra: func(id string) error {
			at := "2026-01-01T00:00:00Z"
			return db.CreateNote(model.Note{ID: "archived-kid", WorkspaceID: "ws1", ParentID: id, Visibility: "private", CreatedBy: env.member.ID, ArchivedAt: &at})
		}},
		{name: "comment", extra: func(id string) error {
			return db.CreateComment(model.Comment{ID: "c1", WorkspaceID: "ws1", NoteID: id, Body: "hey"})
		}},
		{name: "view", extra: func(id string) error {
			return db.CreateView(model.View{ID: "v1", WorkspaceID: "ws1", NoteID: id, Type: "kanban", Visibility: "private"})
		}},
		{name: "emptied", extra: func(id string) error {
			return db.CreateNoteVersion(model.NoteVersion{ID: "ver1", WorkspaceID: "ws1", NoteID: id, Content: typed})
		}},
		{name: "blank-version", deleted: true, extra: func(id string) error {
			return db.CreateNoteVersion(model.NoteVersion{ID: "ver2", WorkspaceID: "ws1", NoteID: id, Content: blankDoc})
		}},
	} {
		t.Run(c.name, func(t *testing.T) {
			n := model.Note{ID: c.name, WorkspaceID: "ws1", Visibility: "private", Content: blankDoc, CreatedBy: env.member.ID}
			if c.edit != nil {
				c.edit(&n)
			}
			if err := db.CreateNote(n); err != nil {
				t.Fatal(err)
			}
			if c.extra != nil {
				if err := c.extra(n.ID); err != nil {
					t.Fatal(err)
				}
			}
			user := c.user
			if user.ID == "" {
				user = env.member
			}
			ctx := echo.New().NewContext(httptest.NewRequest(http.MethodDelete, "/?if_blank=true", nil), httptest.NewRecorder())
			ctx.SetParamNames("workspaceId", "id")
			ctx.SetParamValues("ws1", n.ID)
			ctx.Set("user", user)
			err := env.h.DeleteNote(ctx)
			_, findErr := db.FindNote(model.Note{ID: n.ID})
			if (err == nil) != c.deleted || (findErr != nil) != c.deleted {
				t.Fatalf("deleted = %v (err %v), want %v", findErr != nil, err, c.deleted)
			}
		})
	}
}

func TestCreateNoteReusesBlank(t *testing.T) {
	env := setupTusTest(t)
	if err := env.h.db.CreateNote(model.Note{ID: "left", WorkspaceID: "ws1", Visibility: "private", Content: blankDoc, CreatedBy: env.member.ID, CreatedAt: "2026-01-01T00:00:00Z"}); err != nil {
		t.Fatal(err)
	}
	create := func(reuse bool, user model.User) model.Note {
		t.Helper()
		body, _ := json.Marshal(map[string]any{"visibility": "private", "content": blankDoc, "reuse_blank": reuse})
		req := httptest.NewRequest(http.MethodPost, "/", strings.NewReader(string(body)))
		req.Header.Set("Content-Type", "application/json")
		rec := httptest.NewRecorder()
		e := echo.New()
		e.Validator = &validate.CustomValidator{Validator: validator.New()}
		ctx := e.NewContext(req, rec)
		ctx.SetParamNames("workspaceId")
		ctx.SetParamValues("ws1")
		ctx.Set("user", user)
		if err := env.h.CreateNote(ctx); err != nil {
			t.Fatal(err)
		}
		var n model.Note
		if err := json.Unmarshal(rec.Body.Bytes(), &n); err != nil {
			t.Fatal(err)
		}
		return n
	}
	if n := create(true, env.outsider); n.ID == "left" {
		t.Fatal("reused someone else's note")
	}
	n := create(true, env.member)
	if n.ID != "left" {
		t.Fatalf("got a new note %s", n.ID)
	}
	if stored, _ := env.h.db.FindNote(n); stored.CreatedAt == "2026-01-01T00:00:00Z" || stored.CreatedAt != n.CreatedAt {
		t.Fatalf("created_at not refreshed: %s", stored.CreatedAt)
	}
	if n := create(false, env.member); n.ID == "left" {
		t.Fatal("reused without being asked")
	}
}
