package server

import (
	"fmt"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestSignInLimits(t *testing.T) {
	t.Setenv("SIGNIN_LOCK_FAILURES", "2")
	t.Setenv("SIGNIN_LOCK_MINUTES", "30")
	t.Setenv("SIGNIN_IP_BLOCK_FAILURES", "4")
	t.Setenv("SIGNIN_IP_BLOCK_MINUTES", "120")
	e, _ := newTestServer(t)

	send := func(path, body, ip string) *httptest.ResponseRecorder {
		req := httptest.NewRequest("POST", "/api/v1"+path, strings.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("X-Real-IP", ip)
		rec := httptest.NewRecorder()
		e.ServeHTTP(rec, req)
		return rec
	}
	signIn := func(what, name, password, ip string, want int, retryAfter string) {
		t.Helper()
		rec := send("/signin", fmt.Sprintf(`{"email":"%s@example.com","password":"%s"}`, name, password), ip)
		if got := rec.Header().Get("Retry-After"); rec.Code != want || got != retryAfter {
			t.Fatalf("%s: status %d, Retry-After %q, want %d, %q", what, rec.Code, got, want, retryAfter)
		}
	}
	for _, name := range []string{"alice", "bob"} {
		if rec := send("/signup", fmt.Sprintf(`{"email":"%s@example.com","password":"right-pw","username":"%s"}`, name, name), "192.0.2.9"); rec.Code != 201 {
			t.Fatal(rec.Code, rec.Body)
		}
	}

	const guesser, other = "203.0.113.1", "203.0.113.2"
	signIn("first failure", "alice", "nope", guesser, 401, "")
	signIn("the right password clears it", "alice", "right-pw", guesser, 200, "")
	signIn("failure 1", "alice", "nope", guesser, 401, "")
	signIn("failure 2", "alice", "nope", guesser, 401, "")
	signIn("locked", "alice", "right-pw", guesser, 429, "1800")
	signIn("alice elsewhere", "alice", "right-pw", other, 200, "")
	// An unknown email is locked alike, so that does not tell it apart. The
	// address has failed 3 times before, and signing in did not clear that.
	signIn("another account", "bob", "right-pw", guesser, 200, "")
	signIn("the last failure", "nobody", "nope", guesser, 401, "")
	signIn("blocked", "bob", "right-pw", guesser, 429, "7200")
	for _, path := range []string{"/signup", "/password-reset", "/auth/google/start"} {
		if rec := send(path, `{}`, guesser); rec.Code != 429 {
			t.Errorf("%s from a blocked address: status %d", path, rec.Code)
		}
	}
	signIn("bob elsewhere", "bob", "right-pw", other, 200, "")
}

func TestSignInLimitsOff(t *testing.T) {
	t.Setenv("SIGNIN_LOCK_FAILURES", "0")
	e, _ := newTestServer(t)
	for i := range 12 {
		req := httptest.NewRequest("POST", "/api/v1/signin", strings.NewReader(`{"email":"a@example.com","password":"nope"}`))
		req.Header.Set("Content-Type", "application/json")
		rec := httptest.NewRecorder()
		e.ServeHTTP(rec, req)
		if rec.Code != 401 {
			t.Fatalf("attempt %d: status %d", i, rec.Code)
		}
	}
}
