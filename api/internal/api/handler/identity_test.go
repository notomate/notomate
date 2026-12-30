package handler

import (
	"crypto"
	"crypto/rand"
	"crypto/rsa"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"math/big"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/labstack/echo/v4"
	"github.com/notomate/notomate/internal/api/auth"
	"github.com/notomate/notomate/internal/config"
	"github.com/notomate/notomate/internal/model"
	"github.com/notomate/notomate/internal/sso"
)

// fakeService is an OpenID Connect server and GitHub in one. Whoever is in
// `person` signs in.
type fakeService struct {
	*httptest.Server
	person map[string]any
	nonce  string
	// challenge is checked against the verifier, as the real ones do.
	challenge string
	// bareToken leaves the email to the userinfo endpoint.
	bareToken bool
}

func newFakeService(t *testing.T) *fakeService {
	key, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		t.Fatal(err)
	}
	f := &fakeService{}
	mux := http.NewServeMux()
	f.Server = httptest.NewServer(mux)
	t.Cleanup(f.Close)
	send := func(w http.ResponseWriter, v any) {
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(v)
	}
	checkPKCE := func(r *http.Request) bool {
		sum := sha256.Sum256([]byte(r.FormValue("code_verifier")))
		return r.FormValue("code") == "the-code" && base64.RawURLEncoding.EncodeToString(sum[:]) == f.challenge
	}
	mux.HandleFunc("/.well-known/openid-configuration", func(w http.ResponseWriter, r *http.Request) {
		send(w, map[string]any{
			"issuer": f.URL, "authorization_endpoint": f.URL + "/authorize", "token_endpoint": f.URL + "/token",
			"jwks_uri": f.URL + "/keys", "userinfo_endpoint": f.URL + "/userinfo",
			"id_token_signing_alg_values_supported": []string{"RS256"},
		})
	})
	mux.HandleFunc("/keys", func(w http.ResponseWriter, r *http.Request) {
		send(w, map[string]any{"keys": []any{map[string]any{
			"kty": "RSA", "alg": "RS256", "use": "sig", "kid": "k",
			"n": base64.RawURLEncoding.EncodeToString(key.N.Bytes()),
			"e": base64.RawURLEncoding.EncodeToString(big.NewInt(int64(key.E)).Bytes()),
		}}})
	})
	mux.HandleFunc("/token", func(w http.ResponseWriter, r *http.Request) {
		if !checkPKCE(r) {
			http.Error(w, `{"error":"invalid_grant"}`, http.StatusBadRequest)
			return
		}
		claims := jwt.MapClaims{"iss": f.URL, "aud": "client", "exp": time.Now().Add(time.Minute).Unix(), "nonce": f.nonce, "sub": f.person["sub"]}
		if !f.bareToken {
			for k, v := range f.person {
				claims[k] = v
			}
		}
		token := jwt.NewWithClaims(jwt.SigningMethodRS256, claims)
		token.Header["kid"] = "k"
		signed, err := token.SignedString(crypto.PrivateKey(key))
		if err != nil {
			panic(err)
		}
		send(w, map[string]any{"access_token": "at", "token_type": "Bearer", "id_token": signed})
	})
	mux.HandleFunc("/userinfo", func(w http.ResponseWriter, r *http.Request) { send(w, f.person) })
	mux.HandleFunc("/login/oauth/access_token", func(w http.ResponseWriter, r *http.Request) {
		if !checkPKCE(r) {
			send(w, map[string]any{"error": "bad_verification_code"})
			return
		}
		send(w, map[string]any{"access_token": "at", "token_type": "bearer"})
	})
	mux.HandleFunc("/user", func(w http.ResponseWriter, r *http.Request) {
		send(w, map[string]any{"id": 42, "login": "octo", "name": "Octo Cat"})
	})
	mux.HandleFunc("/user/emails", func(w http.ResponseWriter, r *http.Request) {
		send(w, []any{
			map[string]any{"email": "other@example.com", "primary": false, "verified": true},
			map[string]any{"email": "octo@example.com", "primary": true, "verified": true},
		})
	})
	return f
}

type identityEnv struct {
	tusTestEnv
	t    *testing.T
	e    *echo.Echo
	fake *fakeService
}

func setupIdentityTest(t *testing.T) *identityEnv {
	env := &identityEnv{tusTestEnv: setupTusTest(t), t: t, e: echo.New(), fake: newFakeService(t)}
	config.C.Set(config.APP_SECRET, "test-secret")
	config.C.Set(config.APP_PUBLIC_URL, "https://notes.example.com")
	config.C.Set(config.AUTH_OIDC_ISSUER, env.fake.URL)
	config.C.Set(config.AUTH_OIDC_NAME, "Work")
	config.C.Set(config.AUTH_OIDC_CLIENT_ID, "client")
	config.C.Set(config.AUTH_OIDC_CLIENT_SECRET, "secret")
	h := env.h
	h.signInWith = append(sso.FromConfig(), sso.NewGitHub("client", "secret", env.fake.URL, env.fake.URL))
	env.e.POST("/api/v1/auth/:provider/start", h.StartProviderSignIn)
	env.e.GET("/api/v1/auth/:provider/callback", h.ProviderCallback)
	env.e.GET("/api/v1/users/:id/identities", h.ListIdentities)
	env.e.POST("/api/v1/users/:id/identities/:provider/start", h.StartLinkIdentity)
	env.e.DELETE("/api/v1/users/:id/identities/:identityId", h.DeleteIdentity)
	env.e.PATCH("/api/v1/users/:id/password", h.ChangePassword)
	return env
}

func (env *identityEnv) call(method, path, body string, cookies ...*http.Cookie) *httptest.ResponseRecorder {
	req := httptest.NewRequest(method, path, strings.NewReader(body))
	req.Header.Set(echo.HeaderContentType, echo.MIMEApplicationJSON)
	for _, c := range cookies {
		if c != nil {
			req.AddCookie(c)
		}
	}
	rec := httptest.NewRecorder()
	env.e.ServeHTTP(rec, req)
	return rec
}

func (env *identityEnv) session(id string) *http.Cookie {
	env.t.Helper()
	user, err := env.h.db.FindUserByID(id)
	if err != nil {
		env.t.Fatal(err)
	}
	cookie, err := auth.CreateUserCookie(user, httptest.NewRequest(http.MethodGet, "/", nil))
	if err != nil {
		env.t.Fatal(err)
	}
	return cookie
}

func cookieNamed(rec *httptest.ResponseRecorder, name string) *http.Cookie {
	for _, c := range rec.Result().Cookies() {
		if c.Name == name && c.Value != "" {
			return c
		}
	}
	return nil
}

// start opens a trip to the service and returns the flow cookie and state.
func (env *identityEnv) start(path, body string, session *http.Cookie) (*http.Cookie, url.Values) {
	env.t.Helper()
	rec := env.call(http.MethodPost, path, body, session)
	var res struct{ URL string }
	if err := json.Unmarshal(rec.Body.Bytes(), &res); err != nil || rec.Code != http.StatusOK {
		env.t.Fatalf("start = %d %s", rec.Code, rec.Body)
	}
	target, err := url.Parse(res.URL)
	if err != nil {
		env.t.Fatal(err)
	}
	q := target.Query()
	env.fake.nonce, env.fake.challenge = q.Get("nonce"), q.Get("code_challenge")
	return cookieNamed(rec, "signin_flow"), q
}

// trip goes to the service and back, and returns where the browser ends up.
// The session cookie is left out of the way back, as it is SameSite=Strict.
func (env *identityEnv) trip(provider, linkTo string) (string, *http.Cookie) {
	env.t.Helper()
	path, session := "/api/v1/auth/"+provider+"/start", (*http.Cookie)(nil)
	if linkTo != "" {
		path, session = "/api/v1/users/"+linkTo+"/identities/"+provider+"/start", env.session(linkTo)
	}
	flow, q := env.start(path, "{}", session)
	rec := env.call(http.MethodGet, "/api/v1/auth/"+provider+"/callback?code=the-code&state="+url.QueryEscape(q.Get("state")), "", flow)
	if rec.Code != http.StatusSeeOther {
		env.t.Fatalf("callback = %d %s", rec.Code, rec.Body)
	}
	return rec.Header().Get("Location"), cookieNamed(rec, "token")
}

func (env *identityEnv) is(sub, email string) {
	env.fake.person = map[string]any{"sub": sub, "email": email, "preferred_username": "member"}
}

func (env *identityEnv) signedIn(cookie *http.Cookie) *model.User {
	env.t.Helper()
	if cookie == nil {
		env.t.Fatal("not signed in")
	}
	user, err := auth.UserFromCookie(cookie, env.h.db.FindUserByID)
	if err != nil {
		env.t.Fatal(err)
	}
	return user
}

func (env *identityEnv) list(userID string) listIdentitiesResponse {
	env.t.Helper()
	rec := env.call(http.MethodGet, "/api/v1/users/"+userID+"/identities", "", env.session(userID))
	var res listIdentitiesResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &res); err != nil || rec.Code != http.StatusOK {
		env.t.Fatalf("list = %d %s", rec.Code, rec.Body)
	}
	return res
}

func TestSignUpAndInWithProvider(t *testing.T) {
	env := setupIdentityTest(t)
	env.is("s1", "new@example.com")
	to, cookie := env.trip("oidc", "")
	user := env.signedIn(cookie)
	// "member" is taken, and the public URL is https.
	if to != "/" || user.Name != "member-2" || user.Email != "new@example.com" || user.Role != model.RoleUser || !cookie.Secure {
		t.Fatalf("signed up as %+v at %s, secure %v", user, to, cookie.Secure)
	}

	// The subject decides, not the email.
	env.is("s1", "changed@example.com")
	if _, cookie = env.trip("oidc", ""); env.signedIn(cookie).ID != user.ID {
		t.Fatal("the same account signed in as someone else")
	}

	user.Disabled = true
	if err := env.h.db.UpdateUserWithDisabled(*user); err != nil {
		t.Fatal(err)
	}
	if to, cookie = env.trip("oidc", ""); to != "/signin?error=disabled" || cookie != nil {
		t.Fatalf("disabled user: %s, %v", to, cookie)
	}
}

func TestSignUpWithGitHubAndUserInfo(t *testing.T) {
	env := setupIdentityTest(t)
	_, cookie := env.trip("github", "")
	if user := env.signedIn(cookie); user.Name != "octo" || user.Email != "octo@example.com" {
		t.Fatalf("signed up as %+v", user)
	}

	env.fake.bareToken = true
	env.is("s1", "bare@example.com")
	_, cookie = env.trip("oidc", "")
	if user := env.signedIn(cookie); user.Email != "bare@example.com" {
		t.Fatalf("signed up as %+v", user)
	}
}

func TestSignUpWithProviderRefused(t *testing.T) {
	env := setupIdentityTest(t)
	expect := func(want string) {
		t.Helper()
		if to, cookie := env.trip("oidc", ""); to != "/signin?error="+want || cookie != nil {
			t.Fatalf("went to %s, cookie %v; want %s", to, cookie, want)
		}
	}
	// A matching email must not let anyone into an existing account.
	env.is("s1", "MEMBER@example.com")
	expect("email_taken")
	env.is("s1", "")
	expect("no_email")

	env.is("s1", "new@example.com")
	config.C.Set(config.APP_DISABLE_SIGNUP, true)
	expect("signup_disabled")
	// Linked accounts still sign in.
	if to, _ := env.trip("oidc", env.member.ID); to != "/account/account?linked=Work" {
		t.Fatalf("link went to %s", to)
	}
	if _, cookie := env.trip("oidc", ""); env.signedIn(cookie).ID != env.member.ID {
		t.Fatal("signed in as someone else")
	}

	config.C.Set(config.APP_DISABLE_SIGNUP, false)
	for _, u := range []model.User{env.member, env.outsider} {
		if err := env.h.db.DeleteUser(u.ID); err != nil {
			t.Fatal(err)
		}
	}
	expect("owner_first")
}

func TestLinkIdentities(t *testing.T) {
	env := setupIdentityTest(t)
	// Neither has a password.
	member := env.member.ID
	for _, sub := range []string{"home", "work", "work"} {
		env.is(sub, sub+"@example.com")
		if to, cookie := env.trip("oidc", member); to != "/account/account?linked=Work" || cookie != nil {
			t.Fatalf("link went to %s, cookie %v", to, cookie)
		}
	}
	got := env.list(member)
	if len(got.Identities) != 2 || got.HasPassword || got.Identities[0].ProviderName != "Work" {
		t.Fatalf("identities = %+v", got)
	}
	for _, sub := range []string{"home", "work"} {
		env.is(sub, "")
		if _, cookie := env.trip("oidc", ""); env.signedIn(cookie).ID != member {
			t.Fatalf("%s signed in as someone else", sub)
		}
	}
	if to, _ := env.trip("oidc", env.outsider.ID); to != "/account/account?error=linked_to_other" {
		t.Fatalf("second user's link went to %s", to)
	}

	remove := func(user, id string, want int) {
		t.Helper()
		if rec := env.call(http.MethodDelete, "/api/v1/users/"+user+"/identities/"+id, "", env.session(user)); rec.Code != want {
			t.Fatalf("delete = %d %s; want %d", rec.Code, rec.Body, want)
		}
	}
	first, last := got.Identities[0].ID, got.Identities[1].ID
	remove(env.outsider.ID, first, http.StatusNotFound)
	remove(member, first, http.StatusNoContent)
	remove(member, last, http.StatusConflict)
	// The first password needs no current one; the next does.
	for _, want := range []int{http.StatusOK, http.StatusForbidden} {
		if rec := env.call(http.MethodPatch, "/api/v1/users/"+member+"/password", `{"password":"first-password"}`, env.session(member)); rec.Code != want {
			t.Fatalf("set password = %d %s; want %d", rec.Code, rec.Body, want)
		}
	}
	remove(member, last, http.StatusNoContent)
}

func TestProviderCallbackRefusesStrayAnswers(t *testing.T) {
	env := setupIdentityTest(t)
	env.is("s1", "new@example.com")
	callback := func(query string, cookies ...*http.Cookie) string {
		t.Helper()
		rec := env.call(http.MethodGet, "/api/v1/auth/oidc/callback?"+query, "", cookies...)
		if cookieNamed(rec, "token") != nil {
			t.Fatalf("%s signed someone in", query)
		}
		return rec.Header().Get("Location")
	}
	expect := func(got, want string) {
		t.Helper()
		if got != want {
			t.Fatalf("went to %s; want %s", got, want)
		}
	}
	next := "/oauth/authorize?client_id=x"
	flow, q := env.start("/api/v1/auth/oidc/start", `{"next":"`+next+`"}`, nil)
	state := "state=" + url.QueryEscape(q.Get("state"))
	withNext := "&next=" + url.QueryEscape(next)

	expect(callback("code=the-code&"+state), "/signin?error=expired")
	expect(callback("code=the-code&state=other", flow), "/signin?error=expired")
	session := env.session(env.member.ID)
	session.Name = "signin_flow"
	expect(callback("code=the-code&state=", session), "/signin?error=expired")
	expect(callback("error=access_denied&"+state, flow), "/signin?error=cancelled"+withNext)
	expect(callback("code=wrong&"+state, flow), "/signin?error=failed"+withNext)
	env.fake.nonce = "someone else's"
	expect(callback("code=the-code&"+state, flow), "/signin?error=failed"+withNext)

	// Only the consent page may be returned to.
	flow, q = env.start("/api/v1/auth/oidc/start", `{"next":"//evil.example"}`, nil)
	rec := env.call(http.MethodGet, "/api/v1/auth/oidc/callback?code=the-code&state="+url.QueryEscape(q.Get("state")), "", flow)
	expect(rec.Header().Get("Location"), "/")

	// A link started before the password changed belongs to an ended session.
	flow, q = env.start("/api/v1/users/"+env.member.ID+"/identities/oidc/start", "{}", env.session(env.member.ID))
	if q.Get("prompt") != "login" {
		t.Fatalf("prompt = %q", q.Get("prompt"))
	}
	env.member.PasswordHash = "changed"
	if err := env.h.db.UpdateUser(env.member); err != nil {
		t.Fatal(err)
	}
	expect(callback("code=the-code&state="+url.QueryEscape(q.Get("state")), flow), "/account/account?error=expired")
}
