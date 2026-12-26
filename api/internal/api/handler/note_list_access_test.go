package handler

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"slices"
	"testing"

	"github.com/labstack/echo/v4"
	"github.com/notomate/notomate/internal/model"
)

func TestGetNotesByMembership(t *testing.T) {
	env := setupTusTest(t)
	for _, n := range []model.Note{
		{ID: "public", Visibility: "public", CreatedBy: env.member.ID},
		{ID: "workspace", Visibility: "workspace", CreatedBy: env.member.ID},
		{ID: "private", Visibility: "private", CreatedBy: env.member.ID},
		{ID: "left-behind", Visibility: "private", CreatedBy: env.outsider.ID},
	} {
		n.WorkspaceID = "ws1"
		if err := env.h.db.CreateNote(n); err != nil {
			t.Fatal(err)
		}
	}

	for _, c := range []struct {
		user model.User
		want []string
	}{
		{env.member, []string{"private", "public", "workspace"}},
		{env.outsider, []string{"public"}},
	} {
		rec := httptest.NewRecorder()
		ctx := echo.New().NewContext(httptest.NewRequest(http.MethodGet, "/", nil), rec)
		ctx.SetParamNames("workspaceId")
		ctx.SetParamValues("ws1")
		ctx.Set("user", c.user)
		if err := env.h.GetNotes(ctx); err != nil {
			t.Fatal(err)
		}
		var notes []GetNoteResponse
		if err := json.Unmarshal(rec.Body.Bytes(), &notes); err != nil {
			t.Fatal(err)
		}
		got := []string{}
		for _, n := range notes {
			got = append(got, n.ID)
		}
		slices.Sort(got)
		if !slices.Equal(got, c.want) {
			t.Errorf("%s sees %v, want %v", c.user.Name, got, c.want)
		}
	}
}
