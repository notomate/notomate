package auth

import (
	"crypto/hmac"
	"errors"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/notomate/notomate/internal/config"
	"github.com/notomate/notomate/internal/model"
)

// ResetLife is how long a password reset link works.
const ResetLife = 24 * time.Hour

var errResetToken = errors.New("the reset link is invalid or has expired")

// CreateResetToken makes the token of a password reset link. Like a session it
// carries a stamp of the current password, so it works once: setting a
// password, with it or otherwise, ends it.
func CreateResetToken(u model.User) (token string, expires time.Time, err error) {
	expires = time.Now().Add(ResetLife)
	token, err = jwt.NewWithClaims(jwt.SigningMethodHS256, jwt.MapClaims{
		"id":    u.ID,
		"stamp": stamp("password-reset:", u),
		"exp":   expires.Unix(),
	}).SignedString([]byte(config.C.GetString(config.APP_SECRET)))
	return token, expires, err
}

// UserFromResetToken returns the user whose password the token may set.
func UserFromResetToken(token string, findUser func(id string) (model.User, error)) (model.User, error) {
	id, got, err := parseToken(token)
	if err != nil {
		return model.User{}, errResetToken
	}
	u, err := findUser(id)
	if err != nil || !hmac.Equal([]byte(got), []byte(stamp("password-reset:", u))) {
		return model.User{}, errResetToken
	}
	return u, nil
}
