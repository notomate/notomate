package route

import (
	"github.com/notomate/notomate/internal/api/handler"
	"github.com/notomate/notomate/internal/api/middlewares"

	"github.com/labstack/echo/v4"
)

func RegisterUser(api *echo.Group, h handler.Handler, authMiddleware middlewares.AuthMiddleware) {
	// Publicly accessible so avatars can be rendered anywhere (e.g. Explore page for signed-out visitors).
	api.GET("/avatars/:filename", h.DownloadAvatar)

	// A user's notes, to anyone: each shows what the viewer may see, and a
	// signed-out visitor only what Explore does.
	api.GET("/users/:id", h.GetUserProfile)
	api.GET("/users/:id/notes", h.SearchUserNotes)
	api.GET("/users/:id/stats", h.GetUserStats)

	g := api.Group("/users")
	g.Use(authMiddleware.CheckJWT())
	g.Use(authMiddleware.ParseJWT())
	g.PATCH("/:id/preferences", h.UpdatePreferences)
	g.PATCH("/:id/email", h.ChangeEmail)
	g.PATCH("/:id/password", h.ChangePassword)
	g.POST("/:id/avatar", h.UploadAvatar)
	g.DELETE("/:id/avatar", h.RemoveAvatar)

	// Accounts at other services that sign the user in
	g.GET("/:id/identities", h.ListIdentities)
	g.POST("/:id/identities/:provider/start", h.StartLinkIdentity)
	g.DELETE("/:id/identities/:identityId", h.DeleteIdentity)

	// API Key management routes
	apiKeys := g.Group("/:id/api-keys")
	apiKeys.GET("", h.ListAPIKeys)            // GET /api/v1/users/:id/api-keys
	apiKeys.POST("", h.CreateAPIKey)          // POST /api/v1/users/:id/api-keys
	apiKeys.DELETE("/:keyId", h.DeleteAPIKey) // DELETE /api/v1/users/:id/api-keys/:keyId

	// Applications connected through OAuth
	g.GET("/:id/oauth-grants", h.ListOAuthGrants)
	g.DELETE("/:id/oauth-grants/:grantId", h.DeleteOAuthGrant)
}
