package server

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/golang-jwt/jwt/v5"
	"github.com/notomate/notomate/internal/config"
	"github.com/notomate/notomate/internal/model"
)

func TestPasswordReset(t *testing.T) {
	e, db := newTestServer(t)

	cookies := map[string]*http.Cookie{}
	send := func(as, method, path string, body any) *httptest.ResponseRecorder {
		t.Helper()
		b, err := json.Marshal(body)
		if err != nil {
			t.Fatal(err)
		}
		req := httptest.NewRequest(method, "/api/v1"+path, strings.NewReader(string(b)))
		req.Header.Set("Content-Type", "application/json")
		if as != "" {
			req.AddCookie(cookies[as])
		}
		rec := httptest.NewRecorder()
		e.ServeHTTP(rec, req)
		return rec
	}
	id := map[string]string{}
	for _, name := range []string{"owner", "admin", "admin2", "alice"} {
		rec := send("", "POST", "/signup", map[string]string{"email": name + "@example.com", "password": "first-pw", "username": name})
		if rec.Code != 201 {
			t.Fatalf("sign up %s: %d %s", name, rec.Code, rec.Body)
		}
		cookies[name] = rec.Result().Cookies()[0]
		var res struct {
			UserID string `json:"user_id"`
		}
		json.Unmarshal(rec.Body.Bytes(), &res)
		id[name] = res.UserID
		u, err := db.FindUserByID(res.UserID)
		if err != nil {
			t.Fatal(err)
		}
		// newTestServer may have made the first account already.
		u.Role = map[string]string{"owner": model.RoleOwner, "alice": model.RoleUser}[name]
		if u.Role == "" {
			u.Role = model.RoleAdmin
		}
		if err := db.UpdateUser(u); err != nil {
			t.Fatal(err)
		}
	}
	link := func(as, target string) (int, string) {
		t.Helper()
		rec := send(as, "POST", "/admin/users/"+id[target]+"/reset-link", nil)
		var res struct {
			Token string `json:"token"`
		}
		json.Unmarshal(rec.Body.Bytes(), &res)
		return rec.Code, res.Token
	}
	reset := func(token, password string) int {
		t.Helper()
		return send("", "POST", "/password-reset", map[string]string{"token": token, "password": password}).Code
	}

	for _, c := range []struct {
		as, target string
		want       int
	}{
		{"alice", "alice", 403}, {"admin", "owner", 403}, {"owner", "owner", 403}, {"admin", "admin2", 403}, {"owner", "admin", 201},
	} {
		if got, token := link(c.as, c.target); got != c.want || (token != "") != (c.want == 201) {
			t.Errorf("%s makes a link for %s: status %d, token %q", c.as, c.target, got, token)
		}
	}

	_, token := link("admin", "alice")
	if got := reset(token, "short"); got != 400 {
		t.Errorf("short password: status %d", got)
	}
	if got := reset(token, "second-pw"); got != 204 {
		t.Fatalf("reset: status %d", got)
	}
	if got := reset(token, "third-pw"); got != 403 {
		t.Errorf("the link used again: status %d", got)
	}
	if got := send("alice", "GET", "/me", nil).Code; got != 401 {
		t.Errorf("session from before the reset: status %d", got)
	}
	if got := send("", "POST", "/signin", map[string]string{"email": "alice@example.com", "password": "second-pw"}).Code; got != 200 {
		t.Errorf("sign in with the new password: status %d", got)
	}

	// A session is not a reset link, nor the other way round.
	if got := reset(cookies["admin"].Value, "stolen-pw"); got != 403 {
		t.Errorf("a session as a link: status %d", got)
	}
	_, token = link("admin", "alice")
	cookies["link"] = &http.Cookie{Name: "token", Value: token}
	if got := send("link", "GET", "/me", nil).Code; got != 401 {
		t.Errorf("a link as a session: status %d", got)
	}

	// An expired link.
	claims := jwt.MapClaims{}
	if _, _, err := jwt.NewParser().ParseUnverified(token, claims); err != nil {
		t.Fatal(err)
	}
	claims["exp"] = 1000
	expired, err := jwt.NewWithClaims(jwt.SigningMethodHS256, claims).SignedString([]byte(config.C.GetString(config.APP_SECRET)))
	if err != nil {
		t.Fatal(err)
	}
	if got := reset(expired, "third-pw"); got != 403 {
		t.Errorf("expired link: status %d", got)
	}
}
