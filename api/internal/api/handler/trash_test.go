package handler

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/labstack/echo/v4"
	"github.com/notomate/notomate/internal/model"
	"github.com/notomate/notomate/internal/trash"
)

func TestTrash(t *testing.T) {
	env := setupTusTest(t)
	for _, id := range []string{"n1", "n2", "n3"} {
		if err := env.h.db.CreateNote(model.Note{ID: id, WorkspaceID: "ws1", Title: id, Visibility: "workspace", CreatedBy: env.member.ID}); err != nil {
			t.Fatal(err)
		}
		if err := env.h.db.CreateNoteVersion(model.NoteVersion{ID: "v-" + id, WorkspaceID: "ws1", NoteID: id, Title: "old"}); err != nil {
			t.Fatal(err)
		}
	}
	call := func(h echo.HandlerFunc, user model.User, ws, id string) (int, []byte) {
		t.Helper()
		rec := httptest.NewRecorder()
		c := echo.New().NewContext(httptest.NewRequest(http.MethodGet, "/", nil), rec)
		c.SetParamNames("workspaceId", "id")
		c.SetParamValues(ws, id)
		c.Set("user", user)
		if err := h(c); err != nil {
			he, ok := err.(*echo.HTTPError)
			if !ok {
				t.Fatal(err)
			}
			return he.Code, nil
		}
		return rec.Code, rec.Body.Bytes()
	}
	list := func(user model.User) []TrashedNoteResponse {
		t.Helper()
		_, body := call(env.h.GetTrash, user, "ws1", "")
		var notes []TrashedNoteResponse
		if err := json.Unmarshal(body, &notes); err != nil {
			t.Fatal(err)
		}
		return notes
	}
	versions := func(id string) int {
		t.Helper()
		v, err := env.h.db.FindNoteVersions(model.NoteVersionFilter{NoteID: id})
		if err != nil {
			t.Fatal(err)
		}
		return len(v)
	}

	if got, _ := call(env.h.DeleteNote, env.outsider, "ws1", "n1"); got != http.StatusForbidden {
		t.Errorf("someone else's note: status %d", got)
	}
	for _, id := range []string{"n1", "n2", "n3"} {
		if got, _ := call(env.h.DeleteNote, env.member, "ws1", id); got != http.StatusNoContent {
			t.Fatalf("delete %s: status %d", id, got)
		}
	}
	if got, _ := call(env.h.GetNote, env.member, "ws1", "n1"); got == http.StatusOK {
		t.Error("a deleted note still opens")
	}
	if got := list(env.member); len(got) != 3 || got[0].PurgeAt == nil {
		t.Fatalf("trash: %+v", got)
	} else if got[0].WorkspaceID != "ws1" || got[0].CreatedByID != env.member.ID || got[0].CreatedBy != env.member.Name {
		t.Errorf("trashed note lacks what a note card shows: %+v", got[0])
	}
	if got := list(env.outsider); len(got) != 0 {
		t.Errorf("someone else sees the trash: %+v", got)
	}

	for _, h := range []echo.HandlerFunc{env.h.RestoreTrashedNote, env.h.DeleteTrashedNote} {
		if got, _ := call(h, env.outsider, "ws1", "n1"); got != http.StatusNotFound {
			t.Errorf("someone else's trash: status %d", got)
		}
		if got, _ := call(h, env.member, "other", "n1"); got != http.StatusNotFound {
			t.Errorf("another workspace: status %d", got)
		}
	}

	if got, _ := call(env.h.RestoreTrashedNote, env.member, "ws1", "n1"); got != http.StatusNoContent {
		t.Fatalf("restore: status %d", got)
	}
	if got, _ := call(env.h.GetNote, env.member, "ws1", "n1"); got != http.StatusOK || versions("n1") != 1 {
		t.Errorf("restored note: status %d, %d versions", got, versions("n1"))
	}
	// A note that isn't in the trash can't be deleted for good from there.
	if got, _ := call(env.h.DeleteTrashedNote, env.member, "ws1", "n1"); got != http.StatusNotFound {
		t.Errorf("purge a note outside the trash: status %d", got)
	}

	if got, _ := call(env.h.DeleteTrashedNote, env.member, "ws1", "n2"); got != http.StatusNoContent || versions("n2") != 0 {
		t.Errorf("purge: status %d, %d versions left", got, versions("n2"))
	}

	if n, err := trash.PurgeExpired(env.h.db, time.Now().Add(-time.Hour)); err != nil || n != 0 {
		t.Errorf("purge too early: %d, %v", n, err)
	}
	if n, err := trash.PurgeExpired(env.h.db, time.Now().Add(time.Hour)); err != nil || n != 1 {
		t.Errorf("purge expired: %d, %v", n, err)
	}
	if got := list(env.member); len(got) != 0 {
		t.Errorf("trash after the purge: %+v", got)
	}

	call(env.h.DeleteNote, env.member, "ws1", "n1")
	if got, _ := call(env.h.EmptyTrash, env.outsider, "ws1", ""); got != http.StatusNoContent || len(list(env.member)) != 1 {
		t.Error("someone else emptied the trash")
	}
	if got, _ := call(env.h.EmptyTrash, env.member, "ws1", ""); got != http.StatusNoContent || len(list(env.member)) != 0 {
		t.Error("the trash was not emptied")
	}
}
