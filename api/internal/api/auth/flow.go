package auth

import (
	"errors"
	"net/http"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/notomate/notomate/internal/config"
	"github.com/notomate/notomate/internal/sso"
)

const (
	flowCookieName = "signin_flow"
	flowType       = "signin-flow"
	flowLife       = 10 * time.Minute
)

// ProviderFlow is a trip to another service to sign in, or to link an account
// there. The browser keeps it in a cookie until it is back.
type ProviderFlow struct {
	sso.Flow
	Provider string
	// LinkUserID is who to link the account to, and LinkStamp their session at
	// the start. Empty when signing in.
	LinkUserID string
	LinkStamp  string
	// Next is where to go after signing in.
	Next string
}

type flowClaims struct {
	Type string
	Flow ProviderFlow
	jwt.RegisteredClaims
}

// CreateFlowCookie remembers f. It is SameSite=Lax, as the session cookie is
// Strict and so missing when the other service sends the browser back.
func CreateFlowCookie(f ProviderFlow, path string, secure bool) (*http.Cookie, error) {
	expires := time.Now().Add(flowLife)
	value, err := jwt.NewWithClaims(jwt.SigningMethodHS256, flowClaims{
		Type:             flowType,
		Flow:             f,
		RegisteredClaims: jwt.RegisteredClaims{ExpiresAt: jwt.NewNumericDate(expires)},
	}).SignedString([]byte(config.C.GetString(config.APP_SECRET)))
	if err != nil {
		return nil, err
	}
	return &http.Cookie{
		Name: flowCookieName, Value: value, Path: path, Expires: expires,
		HttpOnly: true, Secure: secure, SameSite: http.SameSiteLaxMode,
	}, nil
}

func ClearFlowCookie(path string) *http.Cookie {
	return &http.Cookie{Name: flowCookieName, Path: path, MaxAge: -1, HttpOnly: true, SameSite: http.SameSiteLaxMode}
}

// FlowFromRequest returns the trip this browser started, if it is still open.
func FlowFromRequest(r *http.Request) (ProviderFlow, error) {
	cookie, err := r.Cookie(flowCookieName)
	if err != nil {
		return ProviderFlow{}, err
	}
	var claims flowClaims
	_, err = jwt.ParseWithClaims(cookie.Value, &claims, func(*jwt.Token) (any, error) {
		return []byte(config.C.GetString(config.APP_SECRET)), nil
	}, jwt.WithValidMethods([]string{jwt.SigningMethodHS256.Alg()}), jwt.WithExpirationRequired())
	if err != nil {
		return ProviderFlow{}, err
	}
	// Sessions and reset links are signed with the same key.
	if claims.Type != flowType || claims.Flow.State == "" {
		return ProviderFlow{}, errors.New("not a sign-in flow")
	}
	return claims.Flow, nil
}
