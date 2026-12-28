package handler

import (
	"mime"
	"net/http"
	"strings"
	"time"

	"github.com/labstack/echo/v4"
	"github.com/notomate/notomate/internal/model"
	"github.com/notomate/notomate/internal/noteexport"
)

// ExportWorkspace downloads what the user can see in the workspace as a zip.
func (h Handler) ExportWorkspace(c echo.Context) error {
	workspaceId := c.Param("workspaceId")
	user := c.Get("user").(model.User)
	ws, err := h.db.FindWorkspaceByID(workspaceId)
	if err != nil {
		return echo.NewHTTPError(http.StatusNotFound, "workspace not found")
	}

	name := strings.NewReplacer("/", "-", `\`, "-").Replace(ws.Name) + " " + time.Now().UTC().Format("2006-01-02") + ".zip"
	header := c.Response().Header()
	header.Set(echo.HeaderContentType, "application/zip")
	header.Set(echo.HeaderContentDisposition, mime.FormatMediaType("attachment", map[string]string{"filename": name}))
	header.Set("Cache-Control", "no-store")
	header.Set(echo.HeaderXContentTypeOptions, "nosniff")

	if err := noteexport.Write(c.Response(), h.db, h.storage, workspaceId, user.ID); err != nil {
		c.Logger().Errorf("export workspace %s: %v", workspaceId, err)
		if c.Response().Committed {
			// Cut the download off, so it fails rather than pass for complete.
			panic(http.ErrAbortHandler)
		}
		header.Del(echo.HeaderContentDisposition)
		return echo.NewHTTPError(http.StatusInternalServerError, "the export failed")
	}
	return nil
}
