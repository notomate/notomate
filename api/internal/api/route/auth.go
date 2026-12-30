package route

import (
	"time"

	"github.com/notomate/notomate/internal/api/handler"

	"github.com/labstack/echo/v4"
)

func RegisterAuth(g *echo.Group, h handler.Handler) {
	// Generous, as everyone may share one address behind a proxy. SignIn itself
	// also limits the wrong passwords on each account and from each address.
	g.POST("/signin", h.SignIn, handler.LimitByIP(60, time.Second), h.RefuseBlockedIP)
	g.GET("/signout", h.SignOut)
	g.POST("/signup", h.SignUp, handler.LimitByIP(20, 10*time.Second), h.RefuseBlockedIP)
	g.POST("/password-reset", h.ResetPassword, handler.LimitByIP(20, 10*time.Second), h.RefuseBlockedIP)
	g.GET("/auth/providers", h.ListSignInProviders)
	g.POST("/auth/:provider/start", h.StartProviderSignIn, handler.LimitByIP(60, time.Second), h.RefuseBlockedIP)
	g.GET("/auth/:provider/callback", h.ProviderCallback, handler.LimitByIP(60, time.Second))
	g.GET("/me", h.GetUserInfo)
	g.GET("/explore/notes", h.GetPublicNotes)
	g.GET("/explore/notes/:id", h.GetPublicNote)
	g.GET("/explore/search", h.SearchPublicNotes)
}
