package handler

import (
	"net/http"
	"time"

	"github.com/labstack/echo/v4"
	"github.com/notomate/notomate/internal/api/auth"
	"github.com/notomate/notomate/internal/model"
	"golang.org/x/crypto/bcrypt"
)

type CreateResetLinkResponse struct {
	Token     string `json:"token"`
	ExpiresAt string `json:"expires_at"`
}

type ResetPasswordRequest struct {
	Token    string `json:"token" validate:"required"`
	Password string `json:"password" validate:"required,min=6"`
}

// CreateResetLink lets an administrator help someone who forgot their password
// without learning the new one. Notomate sends no email, so the administrator
// passes the link on. The owner uses the cli's reset-password instead.
func (h Handler) CreateResetLink(c echo.Context) error {
	user, err := h.db.FindUserByID(c.Param("id"))
	if err != nil {
		return echo.NewHTTPError(http.StatusNotFound, "user not found")
	}
	if user.Role == model.RoleOwner {
		return echo.NewHTTPError(http.StatusForbidden, "Cannot update owner.")
	}
	if c.Get("user").(model.User).Role == model.RoleAdmin && user.Role == model.RoleAdmin {
		return echo.NewHTTPError(http.StatusForbidden, "Only the owner can update an administrator.")
	}

	token, expires, err := auth.CreateResetToken(user)
	if err != nil {
		return echo.NewHTTPError(http.StatusInternalServerError, err.Error())
	}
	c.Response().Header().Set("Cache-Control", "no-store")
	return c.JSON(http.StatusCreated, CreateResetLinkResponse{Token: token, ExpiresAt: expires.UTC().Format(time.RFC3339)})
}

// ResetPassword sets a new password with the token of a reset link. That signs
// the user out everywhere and uses the link up.
func (h Handler) ResetPassword(c echo.Context) error {
	var req ResetPasswordRequest
	if err := c.Bind(&req); err != nil {
		return echo.NewHTTPError(http.StatusBadRequest, "Invalid request data")
	}
	user, err := auth.UserFromResetToken(req.Token, h.db.FindUserByID)
	if err != nil {
		return echo.NewHTTPError(http.StatusForbidden, err.Error())
	}
	if err := c.Validate(req); err != nil {
		return echo.NewHTTPError(http.StatusBadRequest, "Validation failed: "+err.Error())
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(req.Password), bcrypt.DefaultCost)
	if err != nil {
		return echo.NewHTTPError(http.StatusBadRequest, "failed to hash password")
	}
	user.PasswordHash = string(hash)
	user.UpdatedAt = time.Now().UTC().String()
	user.UpdatedBy = user.ID
	if err := h.db.UpdateUser(user); err != nil {
		return echo.NewHTTPError(http.StatusInternalServerError, "failed to update user")
	}
	h.signIns.reset(user.ID + " " + clientIP(c))
	return c.NoContent(http.StatusNoContent)
}
