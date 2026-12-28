package server

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/notomate/notomate/internal/config"
	"github.com/notomate/notomate/internal/model"
)

// TestSessions signs in, changes the password and guesses passwords through
// the real routes.
func TestSessions(t *testing.T) {
	e, db := newTestServer(t)

	send := func(method, path, body string, cookie *http.Cookie, headers map[string]string) *httptest.ResponseRecorder {
		req := httptest.NewRequest(method, "/api/v1"+path, strings.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		for k, v := range headers {
			req.Header.Set(k, v)
		}
		if cookie != nil {
			req.AddCookie(cookie)
		}
		rec := httptest.NewRecorder()
		e.ServeHTTP(rec, req)
		return rec
	}
	expect := func(what string, rec *httptest.ResponseRecorder, want int) {
		t.Helper()
		if rec.Code != want {
			t.Fatalf("%s: status %d, want %d: %s", what, rec.Code, want, rec.Body)
		}
	}
	session := func(rec *httptest.ResponseRecorder) *http.Cookie {
		t.Helper()
		for _, c := range rec.Result().Cookies() {
			if c.Name == "token" {
				return c
			}
		}
		t.Fatal("no session cookie")
		return nil
	}

	rec := send("POST", "/signup", `{"email":"a@example.com","password":"first-pw","username":"alice"}`, nil, nil)
	expect("sign up", rec, 201)
	old := session(rec)
	if !old.HttpOnly || old.Secure {
		t.Errorf("cookie over http: HttpOnly %v, Secure %v", old.HttpOnly, old.Secure)
	}
	users, err := db.FindUsers(model.UserFilter{Email: "a@example.com"})
	if err != nil || len(users) != 1 {
		t.Fatal(users, err)
	}
	password := "/users/" + users[0].ID + "/password"

	expect("wrong current password", send("PATCH", password, `{"current_password":"nope","password":"second-pw"}`, old, nil), 403)
	expect("no current password", send("PATCH", password, `{"password":"second-pw"}`, old, nil), 403)
	rec = send("PATCH", password, `{"current_password":"first-pw","password":"second-pw"}`, old, nil)
	expect("change password", rec, 200)
	expect("the session that changed it", send("GET", "/me", "", session(rec), nil), 200)
	expect("an older session on /me", send("GET", "/me", "", old, nil), 401)
	expect("an older session on /home", send("GET", "/home", "", old, nil), 401)

	// The Origin tells that the browser is on https when the proxy does not.
	signIn := `{"email":"a@example.com","password":"second-pw"}`
	rec = send("POST", "/signin", signIn, nil, map[string]string{"Origin": "https://notes.example.com"})
	expect("sign in", rec, 200)
	if !session(rec).Secure {
		t.Error("cookie over https is not Secure")
	}

	wrong := send("POST", "/signin", `{"email":"a@example.com","password":"nope"}`, nil, nil)
	unknown := send("POST", "/signin", `{"email":"b@example.com","password":"nope"}`, nil, nil)
	if wrong.Code != 401 || unknown.Code != wrong.Code || unknown.Body.String() != wrong.Body.String() {
		t.Errorf("answers differ: wrong password %d %s, unknown email %d %s", wrong.Code, wrong.Body, unknown.Code, unknown.Body)
	}
	last := 0
	for i := 0; i < 12; i++ {
		// A made-up X-Forwarded-For does not give more attempts.
		last = send("POST", "/signin", `{"email":"a@example.com","password":"nope"}`, nil, map[string]string{"X-Forwarded-For": strings.Repeat("1", i+1)}).Code
	}
	if last != 429 {
		t.Errorf("after many wrong passwords: status %d, want 429", last)
	}
	expect("another address", send("POST", "/signin", signIn, nil, map[string]string{"X-Real-IP": "203.0.113.9"}), 200)

	// A session signed by anyone else is refused.
	secret := config.C.GetString(config.APP_SECRET)
	config.C.Set(config.APP_SECRET, "another-secret")
	expect("a session signed with another secret", send("GET", "/me", "", session(rec), nil), 401)
	config.C.Set(config.APP_SECRET, secret)
}
