package route

import (
	"github.com/notomate/notomate/internal/api/handler"
	"github.com/notomate/notomate/internal/api/middlewares"

	"github.com/labstack/echo/v4"
)

// RegisterHome adds the home page's endpoints, which gather data from every
// workspace the signed-in user belongs to, and keep the page's sidebar.
func RegisterHome(api *echo.Group, h handler.Handler, authMiddleware middlewares.AuthMiddleware) {
	g := api.Group("/home")
	g.Use(authMiddleware.CheckJWT())
	g.Use(authMiddleware.ParseJWT())
	g.GET("", h.GetHome)
	g.GET("/search", h.SearchHome)
	g.GET("/stats", h.GetHomeStats)
	g.GET("/views", h.GetHomeViews)
	g.PUT("/views", h.UpdateHomeViews)
}
