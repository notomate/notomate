package handler

import (
	"errors"
	"net/http"

	"github.com/labstack/echo/v4"
	"github.com/notomate/notomate/internal/sharelink"
)

type ResolveShareLinkResponse struct {
	URL string `json:"url"`
}

// ResolveShareLink returns the post URL behind a Threads, TikTok, Instagram or Facebook share link.
func (h Handler) ResolveShareLink(c echo.Context) error {
	url, err := h.shareLinks.Resolve(c.Request().Context(), c.QueryParam("url"))
	switch {
	case errors.Is(err, sharelink.ErrUnsupported):
		return echo.NewHTTPError(http.StatusBadRequest, err.Error())
	case errors.Is(err, sharelink.ErrNotFound):
		return echo.NewHTTPError(http.StatusNotFound, err.Error())
	case err != nil:
		return echo.NewHTTPError(http.StatusBadGateway, "could not reach the site behind the link").SetInternal(err)
	}
	return c.JSON(http.StatusOK, ResolveShareLinkResponse{URL: url})
}
