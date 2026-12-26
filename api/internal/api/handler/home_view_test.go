package handler

import (
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/labstack/echo/v4"
)

func TestHomeViews(t *testing.T) {
	env := setupTusTest(t)
	call := func(h echo.HandlerFunc, body string) (int, string) {
		req := httptest.NewRequest(http.MethodPut, "/", strings.NewReader(body))
		req.Header.Set(echo.HeaderContentType, echo.MIMEApplicationJSON)
		rec := httptest.NewRecorder()
		c := echo.New().NewContext(req, rec)
		c.Set("user", env.member)
		var he *echo.HTTPError
		if err := h(c); errors.As(err, &he) {
			return he.Code, ""
		} else if err != nil {
			t.Fatal(err)
		}
		return rec.Code, strings.TrimSpace(rec.Body.String())
	}
	expect := func(want string) {
		t.Helper()
		if code, got := call(env.h.GetHomeViews, ""); code != http.StatusOK || got != want {
			t.Fatalf("views = %d %s; want %s", code, got, want)
		}
	}

	expect("[]")
	saved := `[{"id":"view-1","name":"Work","filters":"tag=a"},{"id":"view-2","name":"Pinned","filters":"pinned=1"}]`
	if code, _ := call(env.h.UpdateHomeViews, `{"views":`+saved+`}`); code != http.StatusNoContent {
		t.Fatalf("update = %d", code)
	}
	expect(saved)

	for name, views := range map[string]string{
		"no id":        `[{"name":"a","filters":"tag=a"}]`,
		"repeated id":  `[{"id":"a","name":"a","filters":"tag=a"},{"id":"a","name":"b","filters":"tag=b"}]`,
		"no filters":   `[{"id":"a","name":"a"}]`,
		"no name":      `[{"id":"a","name":" ","filters":"tag=a"}]`,
		"long name":    `[{"id":"a","filters":"tag=a","name":"` + strings.Repeat("x", maxHomeViewName+1) + `"}]`,
		"too many":     `[` + strings.Repeat(`{"id":"a","filters":"tag=a"},`, maxHomeViews) + `{"id":"b","filters":"tag=a"}]`,
		"not an array": `"a"`,
	} {
		if code, _ := call(env.h.UpdateHomeViews, `{"views":`+views+`}`); code != http.StatusBadRequest {
			t.Errorf("%s: %d", name, code)
		}
	}
	expect(saved)

	if code, _ := call(env.h.UpdateHomeViews, `{"views":[]}`); code != http.StatusNoContent {
		t.Fatalf("clear = %d", code)
	}
	expect("[]")
}
