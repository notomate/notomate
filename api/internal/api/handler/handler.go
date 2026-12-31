package handler

import (
	"github.com/notomate/notomate/internal/actionmarket"
	"github.com/notomate/notomate/internal/config"
	"github.com/notomate/notomate/internal/db"
	"github.com/notomate/notomate/internal/github"
	"github.com/notomate/notomate/internal/googlemaps"
	"github.com/notomate/notomate/internal/imagevariant"
	"github.com/notomate/notomate/internal/model"
	"github.com/notomate/notomate/internal/sharelink"
	"github.com/notomate/notomate/internal/sso"
	"github.com/notomate/notomate/internal/storage"
	"github.com/notomate/notomate/internal/videoencode"
)

type Handler struct {
	db             db.DB
	storage        storage.Storage
	workflowEngine WorkflowEngine
	googleMaps     *googlemaps.Service
	actionMarket   *actionmarket.Service
	images         *imagevariant.Service
	videos         *videoencode.Service
	shareLinks     *sharelink.Resolver
	signInWith     []*sso.Provider
	// Handlers are copied by value; these are shared.
	signIns         *failureLimiter
	signInIPs       *failureLimiter
	passwordChanges *attemptLimiter
	imports         *importJobs
}

// WorkflowEngine is the part of the workflow trigger engine handlers need:
// reloading cron schedules after definitions change, waking runners
// long-polling for queued jobs, and reporting note/comment/message events.
// Room-created/client-connected/client-disconnected events are only ever
// reported by the gRPC MessagingService, which holds a concrete
// *workflow.Engine directly, so they aren't part of this interface.
type WorkflowEngine interface {
	ReloadSchedules()
	WakeQueue()
	NotifyNoteEvent(event string, note model.Note, actorID string)
	NotifyCommentEvent(event string, comment model.Comment, actorID string)
	NotifyMessageSent(message model.Message, actorID string)
}

func NewHandler(r db.DB, s storage.Storage) *Handler {
	return &Handler{
		db:           r,
		storage:      s,
		googleMaps:   googlemaps.NewService(r, s, googlemaps.NewClient(), encryptionKey),
		actionMarket: actionmarket.NewService(r, github.NewClient(), encryptionKey),
		images:       imagevariant.NewService(s, r),
		videos:       videoencode.NewService(s, r),
		shareLinks:   sharelink.NewResolver(),
		signInWith:   sso.FromConfig(),

		signIns:         newFailureLimiter(config.SIGNIN_LOCK_FAILURES, config.SIGNIN_LOCK_MINUTES),
		signInIPs:       newFailureLimiter(config.SIGNIN_IP_BLOCK_FAILURES, config.SIGNIN_IP_BLOCK_MINUTES),
		passwordChanges: newAttemptLimiter(passwordAttempts, passwordAttemptRefill),
		imports:         newImportJobs(),
	}
}

// Images exposes the image variant service so the server can start the
// dimension backfill.
func (h *Handler) Images() *imagevariant.Service {
	return h.images
}

// Videos exposes the video service so the server can start encoding.
func (h *Handler) Videos() *videoencode.Service {
	return h.videos
}

// GoogleMaps exposes the Google Maps service so the server can start its
// cache janitor.
func (h *Handler) GoogleMaps() *googlemaps.Service {
	return h.googleMaps
}

// SetWorkflowEngine attaches the trigger engine. The handler works without
// one; notifications simply become no-ops.
func (h *Handler) SetWorkflowEngine(e WorkflowEngine) {
	h.workflowEngine = e
}
