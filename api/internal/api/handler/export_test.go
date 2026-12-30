package handler

import (
	"archive/zip"
	"bytes"
	"io"
	"mime"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/labstack/echo/v4"
	"github.com/notomate/notomate/internal/model"
)

func TestExportWorkspace(t *testing.T) {
	env := setupTusTest(t)
	must := func(err error) {
		t.Helper()
		if err != nil {
			t.Fatal(err)
		}
	}
	doc := func(inner string) string { return `{"type":"doc","content":[` + inner + `]}` }
	at := "2026-01-02T03:04:05Z"
	for _, n := range []model.Note{
		{ID: "root", Title: "../Trip: Tokyo", Visibility: "workspace", CreatedBy: "u-outsider", Content: doc(
			`{"type":"image","attrs":{"src":"/api/v1/workspaces/ws1/files/stored.png"}},` +
				`{"type":"image","attrs":{"src":"/api/v1/workspaces/ws2/files/stored.png"}},` +
				`{"type":"subPage","attrs":{"noteId":"child","title":"Day 1"}},` +
				`{"type":"viewNode","attrs":{"viewId":"v1","name":"Board"}}`)},
		{ID: "child", ParentID: "root", Title: "Day 1", Visibility: "private", CreatedBy: env.member.ID, ArchivedAt: &at},
		{ID: "same", Title: "../trip: tokyo", Visibility: "public", CreatedBy: env.member.ID},
		{ID: "secret", Title: "Not yours", Visibility: "private", CreatedBy: "u-outsider"},
		{ID: "gone", Title: "Deleted", Visibility: "workspace", CreatedBy: env.member.ID, DeletedAt: &at},
	} {
		n.WorkspaceID = "ws1"
		n.CreatedAt, n.UpdatedAt = at, at
		must(env.h.db.CreateNote(n))
	}
	must(env.h.db.CreateNote(model.Note{ID: "elsewhere", WorkspaceID: "ws2", Title: "Elsewhere", Visibility: "public"}))
	must(env.h.db.CreateView(model.View{ID: "v1", WorkspaceID: "ws1", Name: "Board", Type: "kanban", Data: `{"a":1}`}))
	must(env.h.db.CreateViewObject(model.ViewObject{ID: "o1", ViewID: "v1", Name: "To do", Data: `{"items":[]}`}))
	must(env.h.storage.Save([]string{"ws1", "stored.png"}, strings.NewReader("PNG")))
	must(env.h.db.CreateFile(model.File{ID: "f1", WorkspaceID: "ws1", Name: "stored.png", OriginalFilename: "my cat.png", UpdatedAt: at}))
	must(env.h.db.CreateFile(model.File{ID: "f2", WorkspaceID: "ws1", Name: "lost.pdf", OriginalFilename: "lost.pdf"}))

	rec := httptest.NewRecorder()
	c := echo.New().NewContext(httptest.NewRequest(http.MethodGet, "/", nil), rec)
	c.SetParamNames("workspaceId")
	c.SetParamValues("ws1")
	c.Set("user", env.member)
	must(env.h.ExportWorkspace(c))

	if _, params, err := mime.ParseMediaType(rec.Header().Get("Content-Disposition")); err != nil || !strings.HasSuffix(params["filename"], ".zip") {
		t.Errorf("Content-Disposition: %q, %v", rec.Header().Get("Content-Disposition"), err)
	}
	zr, err := zip.NewReader(bytes.NewReader(rec.Body.Bytes()), int64(rec.Body.Len()))
	must(err)
	got := map[string]string{}
	for _, f := range zr.File {
		r, err := f.Open()
		must(err)
		body, err := io.ReadAll(r)
		must(err)
		got[f.Name] = string(body)
	}

	for name, want := range map[string][]string{
		"notes/Trip Tokyo.md": {
			"title: \"../Trip: Tokyo\"\n", "visibility: \"workspace\"\n",
			"![](../files/my%20cat.png)", "![](/api/v1/workspaces/ws2/files/stored.png)",
			"[Day 1](../notes/Trip%20Tokyo/Day%201.md)", "[Board](../views/Board.json)",
		},
		"notes/Trip Tokyo/Day 1.md": {"archived: "},
		"notes/trip tokyo 2.md":     {"visibility: \"public\"\n"},
		"views/Board.json":          {`"name": "Board"`, `"a": 1`, `"To do"`, `"items": []`},
		"files/my cat.png":          {"PNG"},
		"export-problems.txt":       {"files/lost.pdf"},
		".notomate/root.json":       {`{"type":"viewNode","attrs":{"viewId":"v1","name":"Board"}}`},
		".notomate/child.json":      {},
		".notomate/same.json":       {},
		"notomate.json":             {`"path": "notes/Trip Tokyo/Day 1.md"`, `"parent_id": "root"`, `"name": "stored.png"`, `"path": "views/Board.json"`},
	} {
		body, ok := got[name]
		if !ok {
			t.Errorf("%s is missing", name)
			continue
		}
		for _, w := range want {
			if !strings.Contains(body, w) {
				t.Errorf("%s has no %q:\n%s", name, w, body)
			}
		}
		delete(got, name)
	}
	for name := range got {
		t.Errorf("exported too: %s", name)
	}
}
