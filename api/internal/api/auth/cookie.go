package auth

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/notomate/notomate/internal/config"
	"github.com/notomate/notomate/internal/model"

	"github.com/golang-jwt/jwt/v5"
)

const (
	cookieName  = "token"
	sessionLife = 72 * time.Hour
)

// SessionStamp ties a session to the user's current password: it changes with
// the password, which signs out every session made before. collab and messaging
// compare it too (they get it from the gRPC GetUser call).
func SessionStamp(u model.User) string {
	return stamp("session:", u)
}

// stamp identifies the user's current password, for one purpose.
func stamp(purpose string, u model.User) string {
	mac := hmac.New(sha256.New, []byte(config.C.GetString(config.APP_SECRET)))
	mac.Write([]byte(purpose + u.PasswordHash))
	return hex.EncodeToString(mac.Sum(nil)[:16])
}

// parseToken checks a token's signature and expiry.
func parseToken(value string) (id, stamp string, err error) {
	token, err := jwt.Parse(value, func(token *jwt.Token) (interface{}, error) {
		if _, ok := token.Method.(*jwt.SigningMethodHMAC); !ok {
			return nil, fmt.Errorf("unexpected signing method: %v", token.Header["alg"])
		}
		return []byte(config.C.GetString(config.APP_SECRET)), nil
	})
	if err != nil || !token.Valid {
		return "", "", errors.New("failed to parse token")
	}

	claims, _ := token.Claims.(jwt.MapClaims)
	id, _ = claims["id"].(string)
	stamp, _ = claims["stamp"].(string)
	if id == "" {
		return "", "", errors.New("token names no user")
	}
	return id, stamp, nil
}

// CreateUserCookie signs the user in on the browser that sent r.
func CreateUserCookie(u model.User, r *http.Request) (*http.Cookie, error) {
	expires := time.Now().Add(sessionLife)
	token := jwt.NewWithClaims(jwt.SigningMethodHS256, jwt.MapClaims{
		"id":    u.ID,
		"stamp": SessionStamp(u),
		"exp":   expires.Unix(),
	})
	tokenString, err := token.SignedString([]byte(config.C.GetString(config.APP_SECRET)))
	if err != nil {
		return nil, err
	}

	return &http.Cookie{
		Name:     cookieName,
		Value:    tokenString,
		Path:     "/",
		Expires:  expires,
		HttpOnly: true,
		Secure:   isHTTPS(r),
		SameSite: http.SameSiteStrictMode,
	}, nil
}

// isHTTPS reports whether the browser is on https. A proxy in front of nginx
// may end TLS without saying so, but the browser's Origin header still tells.
func isHTTPS(r *http.Request) bool {
	return r.TLS != nil ||
		strings.HasPrefix(r.Header.Get("Origin"), "https://") ||
		r.Header.Get("X-Forwarded-Proto") == "https"
}

// UserFromCookie returns the signed-in user. It refuses sessions that expired,
// or that were made before the user's password last changed, and disabled users.
func UserFromCookie(cookie *http.Cookie, findUser func(id string) (model.User, error)) (*model.User, error) {
	id, got, err := parseToken(cookie.Value)
	if err != nil {
		return nil, err
	}
	user, err := findUser(id)
	if err != nil {
		return nil, errors.New("user not found")
	}
	if !hmac.Equal([]byte(got), []byte(SessionStamp(user))) {
		return nil, errors.New("session is no longer valid")
	}
	if user.Disabled {
		return nil, errors.New("user account disabled")
	}
	return &user, nil
}

func GetCleanCookie() *http.Cookie {
	return &http.Cookie{
		Name:     cookieName,
		Path:     "/",
		MaxAge:   -1,
		HttpOnly: true,
		SameSite: http.SameSiteStrictMode,
	}
}
