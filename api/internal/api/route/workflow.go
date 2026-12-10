package route

import (
	"strings"

	"github.com/notomate/notomate/internal/api/handler"
	"github.com/notomate/notomate/internal/api/middlewares"
	"github.com/notomate/notomate/internal/model"

	"github.com/labstack/echo/v4"
	"github.com/labstack/echo/v4/middleware"
)

func RegisterWorkflow(api *echo.Group, h handler.Handler, authMiddleware middlewares.AuthMiddleware, workspaceMiddleware middlewares.WorkspaceMiddleware) {
	g := api.Group("/workspaces")
	// Bearer requests are authenticated (and scope-checked) by ParseJWT alone.
	g.Use(middlewares.Skippable(authMiddleware.CheckJWT(), func(c echo.Context) bool {
		return strings.HasPrefix(c.Request().Header.Get("Authorization"), "Bearer ")
	}))
	g.Use(authMiddleware.ParseJWT())
	g.Use(workspaceMiddleware.CheckWorkspaceExists())

	member := workspaceMiddleware.RequireWorkspaceRole(
		model.WorkspaceUserRoleOwner,
		model.WorkspaceUserRoleAdmin,
		model.WorkspaceUserRoleUser,
	)
	ownerOrAdmin := workspaceMiddleware.RequireWorkspaceRole(
		model.WorkspaceUserRoleOwner,
		model.WorkspaceUserRoleAdmin,
	)

	g.GET("/:workspaceId/workflows", h.GetWorkflows, member)
	g.POST("/:workspaceId/workflows", h.CreateWorkflow, ownerOrAdmin)
	g.GET("/:workspaceId/workflows/:workflowId", h.GetWorkflow, member)
	g.PUT("/:workspaceId/workflows/:workflowId", h.UpdateWorkflow, ownerOrAdmin)
	g.DELETE("/:workspaceId/workflows/:workflowId", h.DeleteWorkflow, ownerOrAdmin)
	g.PATCH("/:workspaceId/workflows/:workflowId/enabled", h.UpdateWorkflowEnabled, ownerOrAdmin)
	g.POST("/:workspaceId/workflows/:workflowId/dispatch", h.DispatchWorkflow, ownerOrAdmin)

	g.GET("/:workspaceId/workflows/:workflowId/runs", h.GetWorkflowRuns, member)
	g.GET("/:workspaceId/runs/:runId", h.GetWorkflowRun, member)
	g.GET("/:workspaceId/runs/:runId/jobs/:jobId/logs", h.GetWorkflowJobLogs, member)
	g.POST("/:workspaceId/runs/:runId/cancel", h.CancelWorkflowRun, ownerOrAdmin)

	g.GET("/:workspaceId/vars", h.GetWorkflowVars, ownerOrAdmin)
	g.POST("/:workspaceId/vars", h.CreateWorkflowVar, ownerOrAdmin)
	g.PUT("/:workspaceId/vars/:key", h.UpdateWorkflowVar, ownerOrAdmin)
	g.DELETE("/:workspaceId/vars/:key", h.DeleteWorkflowVar, ownerOrAdmin)

	g.GET("/:workspaceId/secrets", h.GetWorkflowSecrets, ownerOrAdmin)
	g.POST("/:workspaceId/secrets", h.CreateWorkflowSecret, ownerOrAdmin)
	g.PUT("/:workspaceId/secrets/:key", h.UpdateWorkflowSecret, ownerOrAdmin)
	g.DELETE("/:workspaceId/secrets/:key", h.DeleteWorkflowSecret, ownerOrAdmin)

	// Codebase files: shared by every workflow in the workspace, same scope
	// as vars/secrets above.
	g.GET("/:workspaceId/workflow-files", h.ListWorkflowFiles, member)
	g.POST("/:workspaceId/workflow-files", h.UploadWorkflowFile, ownerOrAdmin, middleware.BodyLimit("6M"))
	g.DELETE("/:workspaceId/workflow-files/:fileId", h.DeleteWorkflowFile, ownerOrAdmin)
}
