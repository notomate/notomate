package handler

import (
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"unicode/utf8"

	"github.com/labstack/echo/v4"
	"github.com/notomate/notomate/internal/model"
)

const (
	maxHomeViews       = 50
	maxHomeViewName    = 100
	maxHomeViewFilters = 4000
)

var homeViewID = regexp.MustCompile(`^[a-z0-9-]{1,64}$`)

type UpdateHomeViewsRequest struct {
	Views []model.HomeView `json:"views"`
}

// GetHomeViews returns the filter sets in the user's home sidebar, in order.
func (h Handler) GetHomeViews(c echo.Context) error {
	user := c.Get("user").(model.User)
	views, err := h.db.FindHomeViews(user.ID)
	if err != nil {
		return echo.NewHTTPError(http.StatusInternalServerError, "failed to get home views")
	}
	if views == nil {
		views = []model.HomeView{}
	}
	return c.JSON(http.StatusOK, views)
}

// UpdateHomeViews replaces the user's whole list.
func (h Handler) UpdateHomeViews(c echo.Context) error {
	user := c.Get("user").(model.User)
	var req UpdateHomeViewsRequest
	if err := c.Bind(&req); err != nil {
		return echo.NewHTTPError(http.StatusBadRequest, err.Error())
	}
	if len(req.Views) > maxHomeViews {
		return echo.NewHTTPError(http.StatusBadRequest, "too many views")
	}
	seen := map[string]bool{}
	for i := range req.Views {
		v := &req.Views[i]
		if !homeViewID.MatchString(v.ID) || seen[v.ID] {
			return echo.NewHTTPError(http.StatusBadRequest, "invalid or repeated view id")
		}
		seen[v.ID] = true
		v.Name = strings.TrimSpace(v.Name)
		if v.Name == "" || utf8.RuneCountInString(v.Name) > maxHomeViewName {
			return echo.NewHTTPError(http.StatusBadRequest, "view name is missing or too long")
		}
		if _, err := url.ParseQuery(v.Filters); err != nil || v.Filters == "" || len(v.Filters) > maxHomeViewFilters {
			return echo.NewHTTPError(http.StatusBadRequest, "invalid view filters")
		}
	}
	if err := h.db.ReplaceHomeViews(user.ID, req.Views); err != nil {
		return echo.NewHTTPError(http.StatusInternalServerError, "failed to save home views")
	}
	return c.NoContent(http.StatusNoContent)
}
