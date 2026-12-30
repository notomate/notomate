package handler

import (
	"archive/zip"
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/labstack/echo/v4"

	"github.com/notomate/notomate/internal/model"
)

type zipFile struct{ name, body string }

func makeZip(t *testing.T, files ...zipFile) []byte {
	t.Helper()
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	for _, f := range files {
		w, err := zw.Create(f.name)
		if err != nil {
			t.Fatal(err)
		}
		w.Write([]byte(f.body))
	}
	if err := zw.Close(); err != nil {
		t.Fatal(err)
	}
	return buf.Bytes()
}

func (env tusTestEnv) importStatus(t *testing.T, user model.User, workspaceID, id string) (ImportStatus, error) {
	t.Helper()
	rec := httptest.NewRecorder()
	c := echo.New().NewContext(httptest.NewRequest(http.MethodGet, "/", nil), rec)
	c.SetParamNames("workspaceId", "id")
	c.SetParamValues(workspaceID, id)
	c.Set("user", user)
	var status ImportStatus
	if err := env.h.GetImport(c); err != nil {
		return status, err
	}
	return status, json.Unmarshal(rec.Body.Bytes(), &status)
}

// importFile uploads a file for import and waits for the outcome.
func (env tusTestEnv) importFile(t *testing.T, workspaceID, name, visibility string, body []byte) ImportStatus {
	t.Helper()
	rec := env.do(t, env.member, http.MethodPost, tusBase, map[string]string{
		"Upload-Length":   strconv.Itoa(len(body)),
		"Upload-Metadata": tusMeta("workspaceId", workspaceID, "filename", name, "purpose", "import", "visibility", visibility),
	}, nil)
	if rec.Code != http.StatusCreated {
		t.Fatalf("create: %d %s", rec.Code, rec.Body)
	}
	rec = env.do(t, env.member, http.MethodPatch, rec.Header().Get("Location"), map[string]string{
		"Upload-Offset": "0", "Content-Type": "application/offset+octet-stream",
	}, body)
	id := rec.Header().Get(HeaderImportID)
	if rec.Code != http.StatusNoContent || id == "" || rec.Header().Get(HeaderFileID) != "" {
		t.Fatalf("finish: %d %v", rec.Code, rec.Header())
	}
	if _, err := env.importStatus(t, env.outsider, workspaceID, id); err == nil {
		t.Fatal("someone else can see the import")
	}
	for deadline := time.Now().Add(20 * time.Second); time.Now().Before(deadline); time.Sleep(10 * time.Millisecond) {
		status, err := env.importStatus(t, env.member, workspaceID, id)
		if err != nil {
			t.Fatal(err)
		}
		if status.Status != importRunning {
			if left, _ := os.ReadDir(env.tmpDir); len(left) > 0 {
				t.Errorf("the upload was not removed: %v", left)
			}
			return status
		}
	}
	t.Fatal("the import did not finish")
	return ImportStatus{}
}

func (env tusTestEnv) export(t *testing.T, workspaceID string) []byte {
	t.Helper()
	rec := httptest.NewRecorder()
	c := echo.New().NewContext(httptest.NewRequest(http.MethodGet, "/", nil), rec)
	c.SetParamNames("workspaceId")
	c.SetParamValues(workspaceID)
	c.Set("user", env.member)
	if err := env.h.ExportWorkspace(c); err != nil {
		t.Fatal(err)
	}
	return rec.Body.Bytes()
}

func (env tusTestEnv) addWorkspace(t *testing.T, id string) {
	t.Helper()
	if err := env.h.db.CreateWorkspace(model.Workspace{ID: id, Name: id}); err != nil {
		t.Fatal(err)
	}
	if err := env.h.db.CreateWorkspaceUser(model.WorkspaceUser{WorkspaceID: id, UserID: env.member.ID, Role: model.WorkspaceUserRoleUser}); err != nil {
		t.Fatal(err)
	}
}

func (env tusTestEnv) notesByTitle(t *testing.T, workspaceID string) map[string]model.Note {
	t.Helper()
	notes, err := env.h.db.FindNotes(model.NoteFilter{
		WorkspaceID: workspaceID, UserID: env.member.ID, Archived: model.ArchivedInclude, PageNumber: 1, PageSize: 100,
	})
	if err != nil {
		t.Fatal(err)
	}
	out := map[string]model.Note{}
	for _, n := range notes {
		out[n.Title] = n
	}
	return out
}

// rezip rewrites an archive's files; edit returns false to leave one out.
func rezip(t *testing.T, archive []byte, edit func(name, body string) (string, bool)) []byte {
	t.Helper()
	zr, err := zip.NewReader(bytes.NewReader(archive), int64(len(archive)))
	if err != nil {
		t.Fatal(err)
	}
	var files []zipFile
	for _, f := range zr.File {
		r, err := f.Open()
		if err != nil {
			t.Fatal(err)
		}
		var b bytes.Buffer
		b.ReadFrom(r)
		if body, keep := edit(f.Name, b.String()); keep {
			files = append(files, zipFile{f.Name, body})
		}
	}
	return makeZip(t, files...)
}

func TestImportExportedWorkspace(t *testing.T) {
	env := setupTusTest(t)
	must := func(err error) {
		t.Helper()
		if err != nil {
			t.Fatal(err)
		}
	}
	at := "2026-01-02T03:04:05Z"
	doc := `{"type":"doc","content":[` +
		`{"type":"image","attrs":{"blockId":"b1","src":"/api/v1/workspaces/ws1/files/stored.png"}},` +
		`{"type":"subPage","attrs":{"noteId":"child-id","title":"Day 1"}},` +
		`{"type":"viewNode","attrs":{"viewId":"view-id","viewType":"whiteboard","name":"Board"}},` +
		`{"type":"locationNode","attrs":{"lat":35.6586,"lng":139.7454,"name":"Tower"}},` +
		`{"type":"youtubeEmbed","attrs":{"url":"javascript:alert(1)"}},` +
		`{"type":"paragraph","content":[` +
		`{"type":"text","text":"child-id","marks":[{"type":"comment","attrs":{"threadId":"t"}},{"type":"link","attrs":{"href":"https://old.example/workspaces/ws1/notes/child-id"}}]},` +
		`{"type":"text","text":"bad","marks":[{"type":"link","attrs":{"href":"javascript:alert(1)"}}]}]}]}`
	for _, n := range []model.Note{
		{ID: "root-id", Title: "Trip", Visibility: "public", CreatedBy: env.member.ID, Content: doc, Pinned: true},
		{ID: "child-id", ParentID: "root-id", Title: "Day 1", Visibility: "workspace", CreatedBy: env.member.ID, ArchivedAt: &at,
			Content: `{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"walk"}]}]}`},
	} {
		n.WorkspaceID, n.CreatedAt, n.UpdatedAt = "ws1", at, "2026-02-02T03:04:05Z"
		must(env.h.db.CreateNote(n))
	}
	must(env.h.db.CreateView(model.View{ID: "view-id", WorkspaceID: "ws1", NoteID: "root-id", Name: "Board", Type: "whiteboard", Visibility: "public", Data: `{"zoom":1.50}`, CreatedAt: at}))
	must(env.h.db.CreateViewObject(model.ViewObject{ID: "card-id", ViewID: "view-id", Name: "n", Type: "whiteboard_note", Data: `{"noteId":"child-id"}`, CreatedAt: at}))
	must(env.h.db.CreateViewObject(model.ViewObject{ID: "edge-id", ViewID: "view-id", Name: "e", Type: "whiteboard_edge", Data: `{"startObjectId":"card-id","endObjectId":null}`, CreatedAt: at}))
	must(env.h.storage.Save([]string{"ws1", "stored.png"}, strings.NewReader("PNG")))
	must(env.h.db.CreateFile(model.File{ID: "f1", WorkspaceID: "ws1", Name: "stored.png", OriginalFilename: "my cat.png", UpdatedAt: at}))
	archive := env.export(t, "ws1")

	env.addWorkspace(t, "ws2")
	status := env.importFile(t, "ws2", "ws.zip", "workspace", archive)
	if status.Status != importDone || status.Notes != 2 || status.Files != 1 || status.Views != 1 || len(status.Problems) != 0 {
		t.Fatalf("status: %+v", status)
	}
	notes := env.notesByTitle(t, "ws2")
	root, child := notes["Trip"], notes["Day 1"]
	if root.ID == "root-id" || child.ParentID != root.ID || root.ParentID != "" {
		t.Errorf("parents: %+v %+v", root, child)
	}
	if !root.Pinned || child.ArchivedAt == nil || *child.ArchivedAt != at || root.CreatedAt != at || root.UpdatedAt != "2026-02-02T03:04:05Z" {
		t.Errorf("properties: %+v %+v", root, child)
	}
	if root.Visibility != "workspace" || root.CreatedBy != env.member.ID {
		t.Errorf("visibility %q, by %q", root.Visibility, root.CreatedBy)
	}
	files, err := env.h.db.FindFiles(model.FileFilter{WorkspaceID: "ws2"})
	must(err)
	if len(files) != 1 || files[0].OriginalFilename != "my cat.png" {
		t.Fatalf("files: %+v", files)
	}
	views, err := env.h.db.FindViews(model.ViewFilter{WorkspaceID: "ws2", PageNumber: 1, PageSize: 10})
	must(err)
	if len(views) != 1 || views[0].NoteID != root.ID || views[0].Visibility != "workspace" || views[0].Data != `{"zoom":1.50}` {
		t.Fatalf("views: %+v", views)
	}
	for _, want := range []string{
		`"src":"/api/v1/workspaces/ws2/files/` + files[0].Name + `"`, `"blockId":"b1"`,
		`"noteId":"` + child.ID + `"`, `"viewId":"` + views[0].ID + `"`, `"lat":35.6586`,
		`"href":"/workspaces/ws2/notes/` + child.ID + `"`, `"text":"child-id"`, `"href":""`, `"url":""`,
	} {
		if !strings.Contains(root.Content, want) {
			t.Errorf("no %s in %s", want, root.Content)
		}
	}
	if strings.Contains(root.Content, "comment") || strings.Contains(root.Content, "javascript") {
		t.Errorf("not cleaned: %s", root.Content)
	}
	objects, err := env.h.db.FindViewObjects(model.ViewObjectFilter{ViewID: views[0].ID})
	must(err)
	byType := map[string]model.ViewObject{}
	for _, o := range objects {
		byType[o.Type] = o
	}
	if got := byType["whiteboard_note"].Data; got != `{"noteId":"`+child.ID+`"}` {
		t.Errorf("card: %s", got)
	}
	if got := byType["whiteboard_edge"].Data; !strings.Contains(got, byType["whiteboard_note"].ID) {
		t.Errorf("edge: %s", got)
	}
	if public, _ := env.h.db.IsFileInPublicNote("ws2", files[0].Name); public {
		t.Error("the file is public")
	}
	if using, _ := env.h.db.FindNotesUsingFile("ws2", files[0].Name); len(using) != 1 {
		t.Errorf("notes using the file: %+v", using)
	}

	// Markdown edited after the export counts, not the content beside it.
	env.addWorkspace(t, "ws3")
	env.importFile(t, "ws3", "ws.zip", "", rezip(t, archive, func(name, body string) (string, bool) {
		return strings.Replace(body, "walk", "run", 1), true
	}))
	if n := env.notesByTitle(t, "ws3")["Day 1"]; !strings.Contains(n.Content, `"text":"run"`) || n.Visibility != "private" {
		t.Errorf("edited: %+v", n)
	}

	// Archives from before there was a manifest.
	env.addWorkspace(t, "ws4")
	status = env.importFile(t, "ws4", "ws.zip", "", rezip(t, archive, func(name, body string) (string, bool) {
		return body, name != "notomate.json" && !strings.HasPrefix(name, ".")
	}))
	if status.Notes != 2 || status.Files != 1 || status.Views != 1 {
		t.Errorf("old archive: %+v", status)
	}
	notes = env.notesByTitle(t, "ws4")
	root, child = notes["Trip"], notes["Day 1"]
	if child.ParentID != root.ID {
		t.Errorf("old archive, parent: %+v", child)
	}
	for _, want := range []string{`"type":"image"`, `"type":"subPage"`, `"type":"viewNode"`, `/files/`, `"href":"/workspaces/ws4/notes/` + child.ID} {
		if !strings.Contains(root.Content, want) {
			t.Errorf("old archive, no %s in %s", want, root.Content)
		}
	}
}

func TestImportVault(t *testing.T) {
	env := setupTusTest(t)
	status := env.importFile(t, "ws1", "vault.zip", "", makeZip(t,
		zipFile{"Vault/.obsidian/app.json", "{}"},
		zipFile{"Vault/Home.md", "---\ntags: [a, b/c]\nrating: 5\ncreated: 2024-05-06\n---\n#travel #日本\n\nSee [[Plan|the plan]], [[Missing]] and [x](javascript:alert(1)).\n\n" +
			"![[cat.png|200]]\n\n![[talk.mp3]]\n\n- [[Plan]]\n\n> [!warning] Careful\n> hot\n\n| a |\n|---|\n| ![[cat.png]] |\n\n![gone](no/such.png)"},
		zipFile{"Vault/Projects/Plan.md", "# Plan\n\n[back](../Home.md#top) [file](<../media/a b.pdf>)"},
		zipFile{"Vault/media/cat.png", "PNG"},
		zipFile{"Vault/media/talk.mp3", "MP3"},
		zipFile{"Vault/media/a b.pdf", "PDF"},
		zipFile{"../../evil.md", "x"},
	))
	if status.Status != importDone || status.Notes != 5 || status.Files != 3 {
		t.Fatalf("status: %+v", status)
	}
	if len(status.Problems) != 1 || !strings.Contains(status.Problems[0], "no/such.png") {
		t.Errorf("problems: %q", status.Problems)
	}
	notes := env.notesByTitle(t, "ws1")
	home, plan, projects := notes["Home"], notes["Plan"], notes["Projects"]
	if plan.ParentID != projects.ID || projects.ID == "" || !strings.Contains(projects.Content, `"noteId":"`+plan.ID+`"`) {
		t.Errorf("folder: %+v %+v", projects, plan)
	}
	if home.CreatedAt != "2024-05-06T00:00:00Z" || home.Visibility != "private" {
		t.Errorf("home: %+v", home)
	}
	link := `{"type":"link","attrs":{"href":"/workspaces/ws1/notes/` + plan.ID + `","target":"_blank"}}`
	for _, want := range []string{
		`{"type":"tagsNode","attrs":{"tags":["a","b/c"]}}`, `{"type":"tagsNode","attrs":{"tags":["travel","日本"]}}`,
		`"marks":[` + link + `],"text":"the plan"`, `"text":"Missing"`, `"type":"audio"`, `"text":"rating: 5"`,
		`{"type":"bulletList","content":[{"type":"listItem","content":[{"type":"paragraph","content":[{"type":"text","marks":[` + link,
		`{"type":"text","marks":[{"type":"bold"}],"text":"Careful"},{"type":"text","text":"\nhot"}`,
	} {
		if !strings.Contains(home.Content, want) {
			t.Errorf("no %s in\n%s", want, home.Content)
		}
	}
	if strings.Count(home.Content, `"type":"image"`) != 1 || strings.Contains(home.Content, "javascript") {
		t.Errorf("home: %s", home.Content)
	}
	if strings.Contains(plan.Content, "heading") || !strings.Contains(plan.Content, home.ID) || !strings.Contains(plan.Content, ".pdf") {
		t.Errorf("plan: %s", plan.Content)
	}
}

func TestImportSingleAndBadFiles(t *testing.T) {
	env := setupTusTest(t)
	if s := env.importFile(t, "ws1", "想法.md", "", []byte("\ufeff---\r\ntitle: Idea\r\n---\r\nhi")); s.Status != importDone || s.Notes != 1 {
		t.Fatalf("single: %+v", s)
	}
	if n := env.notesByTitle(t, "ws1")["Idea"]; !strings.Contains(n.Content, `"text":"hi"`) {
		t.Errorf("single: %+v", n)
	}
	for name, tc := range map[string]struct {
		body []byte
		want string
	}{
		"text":     {[]byte("not a zip"), "not_archive"},
		"no notes": {makeZip(t, zipFile{"a.png", "PNG"}), "no_notes"},
	} {
		if s := env.importFile(t, "ws1", "x.zip", "", tc.body); s.Status != importFailed || s.Error != tc.want {
			t.Errorf("%s: %+v", name, s)
		}
	}
	files, _ := env.h.db.FindFiles(model.FileFilter{WorkspaceID: "ws1"})
	if len(files) != 0 {
		t.Errorf("files left: %+v", files)
	}

	// Damaged: a wrong checksum.
	broken := makeZip(t, zipFile{"a.md", "x"}, zipFile{"b.bin", strings.Repeat("0123456789", 50)})
	at := bytes.Index(broken, []byte("b.bin")) + 8
	broken[at] ^= 0xff
	s := env.importFile(t, "ws1", "x.zip", "", broken)
	files, _ = env.h.db.FindFiles(model.FileFilter{WorkspaceID: "ws1"})
	if s.Status != importDone || s.Files != 0 || len(s.Problems) != 1 || len(files) != 0 {
		t.Errorf("damaged: %+v, files %+v", s, files)
	}
}
