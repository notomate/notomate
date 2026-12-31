package route

import (
	"net/http"
	"strings"

	"github.com/notomate/notomate/internal/api/handler"
	"github.com/notomate/notomate/internal/api/middlewares"
	"github.com/notomate/notomate/internal/model"

	"github.com/labstack/echo/v4"
)

func RegisterWorkspace(api *echo.Group, h handler.Handler, authMiddleware middlewares.AuthMiddleware, workspaceMiddleware middlewares.WorkspaceMiddleware) {
	g := api.Group("/workspaces")
	g.Use(middlewares.Skippable(authMiddleware.CheckJWT(), func(c echo.Context) bool {
		// Skip JWT cookie auth for routes intended to be publicly accessible,
		// and for API-key requests (Authorization: Bearer ...) - ParseJWT
		// below fully authenticates (and rejects) those on its own.
		if strings.HasPrefix(c.Request().Header.Get("Authorization"), "Bearer ") {
			return true
		}
		if strings.HasSuffix(c.Path(), "/:workspaceId/files/:id") || strings.HasSuffix(c.Path(), "/:workspaceId/files/:id/playback") {
			return true
		}
		// Reading comments must stay anonymous-accessible so public notes
		// (e.g. on the Explore page) can show their comments to visitors
		// who aren't logged in. GetNoteComments enforces note visibility
		// itself. Writing comments still requires auth (method check).
		if c.Request().Method == http.MethodGet && strings.HasSuffix(c.Path(), "/notes/:noteId/comments") {
			return true
		}
		return false
	}))
	g.Use(authMiddleware.ParseJWT())
	g.Use(workspaceMiddleware.CheckWorkspaceExists())

	// Everything in a workspace is for its members, except what a public note
	// shows: the routes without this check their own access.
	member := workspaceMiddleware.RequireWorkspaceRole(
		model.WorkspaceUserRoleOwner,
		model.WorkspaceUserRoleAdmin,
		model.WorkspaceUserRoleUser,
	)

	g.GET("", h.GetWorkspaces)
	g.GET("/:workspaceId", h.GetWorkspace, member)
	g.POST("", h.CreateWorkspace)
	g.PUT("/:workspaceId", h.UpdateWorkspace)
	g.DELETE("/:workspaceId", h.DeleteWorkspace)
	g.GET("/:workspaceId/export", h.ExportWorkspace, member)
	// An import starts as a resumable upload; see handler/import.go
	g.GET("/:workspaceId/imports/:id", h.GetImport, member)

	// Structured search over the index built by internal/search. Members
	// only: unlike the notes list it is not meant for outside visitors.
	g.GET("/:workspaceId/search", h.SearchNotes, member)
	g.GET("/:workspaceId/search/tags", h.GetSearchTags, member)

	g.GET("/:workspaceId/notes", h.GetNotes)
	g.POST("/:workspaceId/notes", h.CreateNote, member)
	g.GET("/:workspaceId/notes/:id", h.GetNote)
	g.PUT("/:workspaceId/notes/:id", h.UpdateNote, member)
	g.DELETE("/:workspaceId/notes/:id", h.DeleteNote, member)
	g.PATCH("/:workspaceId/notes/:id/visibility/:visibility", h.UpdateNoteVisibility, member)
	g.PATCH("/:workspaceId/notes/:id/pin/:pinned", h.UpdateNotePin, member)
	g.PATCH("/:workspaceId/notes/:id/archive/:archived", h.UpdateNoteArchived, member)
	// Notes the user deleted; see internal/trash
	g.GET("/:workspaceId/trash", h.GetTrash, member)
	g.DELETE("/:workspaceId/trash", h.EmptyTrash, member)
	g.POST("/:workspaceId/trash/:id/restore", h.RestoreTrashedNote, member)
	g.DELETE("/:workspaceId/trash/:id", h.DeleteTrashedNote, member)
	// Note-scoped views: returns all views belonging to a specific note
	g.GET("/:workspaceId/notes/:noteId/views", h.GetNoteViews, member)

	// Note history; see internal/noteversion
	g.GET("/:workspaceId/notes/:noteId/versions", h.GetNoteVersions)
	g.GET("/:workspaceId/notes/:noteId/versions/:versionId", h.GetNoteVersion)
	g.POST("/:workspaceId/notes/:noteId/versions/:versionId/restore", h.RestoreNoteVersion)

	// Note-scoped comments
	g.GET("/:workspaceId/notes/:noteId/comments", h.GetNoteComments)
	g.POST("/:workspaceId/notes/:noteId/comments", h.CreateComment)
	g.PUT("/:workspaceId/notes/:noteId/comments/:id", h.UpdateComment)
	g.DELETE("/:workspaceId/notes/:noteId/comments/:id", h.DeleteComment)

	g.GET("/:workspaceId/files/:id", h.Download)
	g.GET("/:workspaceId/files/:id/playback", h.GetFilePlayback)
	g.GET("/:workspaceId/files/:id/notes", h.GetFileNotes)
	g.GET("/:workspaceId/files", h.List, member)
	g.POST("/:workspaceId/files", h.Upload, member)
	g.PATCH("/:workspaceId/files/:id", h.RenameFile, member)
	g.DELETE("/:workspaceId/files/:id", h.Delete, member)

	g.GET("/:workspaceId/views", h.GetViews, member)
	g.POST("/:workspaceId/views", h.CreateView, member)
	g.GET("/:workspaceId/views/:id", h.GetView)
	g.PUT("/:workspaceId/views/:id", h.UpdateView, member)
	g.DELETE("/:workspaceId/views/:id", h.DeleteView, member)
	g.PATCH("/:workspaceId/views/:id/visibility/:visibility", h.UpdateViewVisibility, member)

	// View objects (internal data storage for view types: calendar slots, map markers, kanban columns, whiteboard objects, tier list cards)
	g.GET("/:workspaceId/views/:viewId/objects", h.GetViewObjects)
	g.POST("/:workspaceId/views/:viewId/objects", h.CreateViewObject, member)
	g.GET("/:workspaceId/views/:viewId/objects/:id", h.GetViewObject)
	g.PUT("/:workspaceId/views/:viewId/objects/:id", h.UpdateViewObject, member)
	g.DELETE("/:workspaceId/views/:viewId/objects/:id", h.DeleteViewObject, member)

	// Stats
	g.GET("/:workspaceId/stats/note-counts-by-date", h.GetNoteCountsByDate, member)

	// Workspace Members
	g.GET("/:workspaceId/members", h.GetWorkspaceMembers, member)
	g.POST("/:workspaceId/members", h.InviteMember)
	g.PATCH("/:workspaceId/members/:userId/role", h.UpdateMemberRole)
	g.DELETE("/:workspaceId/members/:userId", h.RemoveMember)
}
