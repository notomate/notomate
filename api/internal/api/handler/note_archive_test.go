package handler

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/labstack/echo/v4"
	"github.com/notomate/notomate/internal/model"
)

func TestUpdateNoteArchived(t *testing.T) {
	env := setupTusTest(t)
	if err := env.h.db.CreateNote(model.Note{ID: "n1", WorkspaceID: "ws1", Title: "T", Visibility: "workspace", Pinned: true, UpdatedAt: "then", CreatedBy: env.member.ID}); err != nil {
		t.Fatal(err)
	}
	call := func(h echo.HandlerFunc, user model.User, query string, params ...string) (int, []byte) {
		rec := httptest.NewRecorder()
		c := echo.New().NewContext(httptest.NewRequest(http.MethodGet, "/"+query, nil), rec)
		c.SetParamNames("workspaceId", "id", "archived")
		c.SetParamValues(params...)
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
	listed := func(query string) int {
		t.Helper()
		_, body := call(env.h.GetNotes, env.member, query, "ws1")
		var notes []GetNoteResponse
		if err := json.Unmarshal(body, &notes); err != nil {
			t.Fatal(err)
		}
		return len(notes)
	}

	for _, c := range []struct {
		user         model.User
		ws, archived string
		want         int
	}{
		{env.outsider, "ws1", "true", http.StatusForbidden},
		{env.member, "other", "true", http.StatusNotFound},
		{env.member, "ws1", "maybe", http.StatusBadRequest},
	} {
		if got, _ := call(env.h.UpdateNoteArchived, c.user, "", c.ws, "n1", c.archived); got != c.want {
			t.Errorf("%s in %s, %s: status %d, want %d", c.user.ID, c.ws, c.archived, got, c.want)
		}
	}
	if listed("") != 1 || listed("?archived=true") != 0 {
		t.Error("refused requests archived the note")
	}

	if got, _ := call(env.h.UpdateNoteArchived, env.member, "", "ws1", "n1", "true"); got != http.StatusOK {
		t.Fatalf("archive: status %d", got)
	}
	if listed("") != 0 || listed("?archived=true") != 1 {
		t.Error("the archived note is not listed as archived only")
	}
	n, err := env.h.db.FindNote(model.Note{ID: "n1"})
	if err != nil || n.ArchivedAt == nil || !n.Pinned || n.UpdatedAt != "then" {
		t.Errorf("archived note: %+v, %v", n, err)
	}

	if got, _ := call(env.h.UpdateNoteArchived, env.member, "", "ws1", "n1", "false"); got != http.StatusOK {
		t.Fatalf("restore: status %d", got)
	}
	if listed("") != 1 || listed("?archived=true") != 0 {
		t.Error("the note was not restored")
	}
}
