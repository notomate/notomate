package handler

import (
	"net/http"
	"strconv"
	"time"

	"github.com/labstack/echo/v4"
	"github.com/notomate/notomate/internal/model"
)

type NoteCountByDateResponse struct {
	Date  string `json:"date"`
	Count int    `json:"count"`
}

// activityRange reads the parameters of the counts per date: how many days
// back they go (days, default 365) and the local time's offset from UTC in
// minutes (timezoneOffset, default 0).
func activityRange(c echo.Context) (start string, timezoneOffset int) {
	days := 365
	if v, err := strconv.Atoi(c.QueryParam("days")); err == nil && v > 0 && v <= 730 {
		days = v
	}
	if v, err := strconv.Atoi(c.QueryParam("timezoneOffset")); err == nil && v >= -720 && v <= 840 {
		timezoneOffset = v
	}
	return time.Now().UTC().AddDate(0, 0, -days).Format(time.DateOnly), timezoneOffset
}

// GetNoteCountsByDate returns the number of notes created per date, of those
// the user may see
func (h Handler) GetNoteCountsByDate(c echo.Context) error {
	workspaceId := c.Param("workspaceId")
	if workspaceId == "" {
		return echo.NewHTTPError(http.StatusBadRequest, "Workspace id is required")
	}

	user := c.Get("user").(model.User)
	start, timezoneOffset := activityRange(c)
	scope := model.NoteScope{WorkspaceIDs: []string{workspaceId}, UserID: user.ID}
	counts, err := h.db.GetNoteCountsByDate(scope, start, timezoneOffset)
	if err != nil {
		return echo.NewHTTPError(http.StatusInternalServerError, err.Error())
	}

	// Convert to response format
	response := make([]NoteCountByDateResponse, 0)
	for date, count := range counts {
		response = append(response, NoteCountByDateResponse{
			Date:  date,
			Count: count,
		})
	}

	return c.JSON(http.StatusOK, response)
}
