package handler

import (
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/labstack/echo/v4"
	"github.com/notomate/notomate/internal/model"
)

func TestHomeWorkspaceScope(t *testing.T) {
	env := setupTusTest(t)
	db := env.h.db
	// ws1 and ws2 are the member's; ws3 is someone else's, with a public note.
	for _, id := range []string{"ws2", "ws3"} {
		if err := db.CreateWorkspace(model.Workspace{ID: id, Name: id}); err != nil {
			t.Fatal(err)
		}
	}
	if err := db.CreateWorkspaceUser(model.WorkspaceUser{WorkspaceID: "ws2", UserID: env.member.ID, Role: model.WorkspaceUserRoleOwner}); err != nil {
		t.Fatal(err)
	}
	now := time.Now().UTC().Format(time.RFC3339)
	for _, ws := range []string{"ws1", "ws2", "ws3"} {
		if err := db.CreateNote(model.Note{
			ID: "home-" + ws, WorkspaceID: ws, Title: ws, Visibility: "public",
			CreatedAt: now, CreatedBy: env.member.ID, UpdatedAt: now, UpdatedBy: env.member.ID,
		}); err != nil {
			t.Fatal(err)
		}
	}

	get := func(h echo.HandlerFunc, workspaceID string, res any) error {
		rec := httptest.NewRecorder()
		c := echo.New().NewContext(httptest.NewRequest(http.MethodGet, "/?pageSize=20&pageNumber=1&workspaceId="+workspaceID, nil), rec)
		c.Set("user", env.member)
		if err := h(c); err != nil {
			return err
		}
		return json.Unmarshal(rec.Body.Bytes(), res)
	}

	for workspaceID, want := range map[string]int{"": 2, "ws2": 1} {
		var home HomeResponse
		if err := get(env.h.GetHome, workspaceID, &home); err != nil {
			t.Fatal(err)
		}
		var found SearchNotesResponse
		if err := get(env.h.SearchHome, workspaceID, &found); err != nil {
			t.Fatal(err)
		}
		var stats HomeStatsResponse
		if err := get(env.h.GetHomeStats, workspaceID, &stats); err != nil {
			t.Fatal(err)
		}
		created := 0
		for _, a := range stats.Activity {
			created += a.Count
		}
		if len(home.Recent) != want || len(found.Notes) != want || created != want {
			t.Errorf("workspace %q: recent %d, search %d, stats %d; want %d", workspaceID, len(home.Recent), len(found.Notes), created, want)
		}
		if len(home.Workspaces) != 2 {
			t.Errorf("workspace %q: %d workspaces listed, want both", workspaceID, len(home.Workspaces))
		}
	}

	for name, h := range map[string]echo.HandlerFunc{"home": env.h.GetHome, "search": env.h.SearchHome, "stats": env.h.GetHomeStats} {
		var httpErr *echo.HTTPError
		if err := get(h, "ws3", &struct{}{}); !errors.As(err, &httpErr) || httpErr.Code != http.StatusNotFound {
			t.Errorf("%s of a workspace the user isn't in: %v, want 404", name, err)
		}
	}
}
