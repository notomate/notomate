package server

import (
	"context"
	"time"

	"github.com/go-playground/validator/v10"
	"github.com/labstack/echo/v4"
	"github.com/labstack/echo/v4/middleware"
	"github.com/notomate/notomate/internal/api/handler"
	"github.com/notomate/notomate/internal/api/middlewares"
	"github.com/notomate/notomate/internal/api/route"
	"github.com/notomate/notomate/internal/api/validate"
	"github.com/notomate/notomate/internal/config"
	"github.com/notomate/notomate/internal/db"
	"github.com/notomate/notomate/internal/notefile"
	"github.com/notomate/notomate/internal/storage"
	"github.com/notomate/notomate/internal/videoencode"
	"github.com/notomate/notomate/internal/workflow"
)

func New(db db.DB, storage storage.Storage, engine *workflow.Engine) (*echo.Echo, error) {
	e := echo.New()

	// Middleware
	e.Use(middleware.Logger())
	e.Use(middleware.Recover())
	e.Validator = &validate.CustomValidator{Validator: validator.New()}

	apiRoot := config.C.GetString(config.SERVER_API_ROOT_PATH)

	handler := handler.NewHandler(db, storage)
	if engine != nil {
		// Must happen before route registration: routes capture a copy of
		// the handler value.
		handler.SetWorkflowEngine(engine)
	}
	auth := middlewares.NewAuthMiddleware(db)
	workspace := middlewares.NewWorkspaceMiddleware(db)

	// Register REST API routes under /api/v1
	api := e.Group(apiRoot)
	route.RegisterAuth(api, *handler)
	route.RegisterOAuth(e, api, *handler, *auth)
	route.RegisterAdmin(api, *handler, *auth)
	route.RegisterUser(api, *handler, *auth)
	route.RegisterHome(api, *handler, *auth)
	route.RegisterShareLink(api, *handler, *auth)
	route.RegisterWorkspace(api, *handler, *auth, *workspace)
	route.RegisterWorkflow(api, *handler, *auth, *workspace)
	route.RegisterMessaging(api, *handler, *auth, *workspace)
	route.RegisterGoogleMaps(api, *handler, *auth, *workspace)
	route.RegisterActionMarketplace(api, *handler, *auth, *workspace)

	uploads, err := handler.NewResumableUploads(
		apiRoot+"/uploads/",
		config.C.GetString(config.UPLOAD_TMP_DIR),
		config.C.GetInt64(config.UPLOAD_MAX_SIZE),
	)
	if err != nil {
		return nil, err
	}
	route.RegisterUploads(api, uploads, *auth)
	uploads.StartJanitor(context.Background(), time.Hour, time.Duration(config.C.GetInt(config.UPLOAD_EXPIRE_HOURS))*time.Hour)

	handler.GoogleMaps().StartJanitor(context.Background(), time.Hour)
	handler.Images().StartBackfill(context.Background())
	if config.C.GetBool(config.VIDEO_COMPRESS) {
		handler.Videos().Start(context.Background(), videoencode.Options{
			TmpDir:   config.C.GetString(config.VIDEO_TMP_DIR),
			Threads:  config.C.GetInt(config.VIDEO_COMPRESS_THREADS),
			Existing: config.C.GetBool(config.VIDEO_COMPRESS_EXISTING),
		})
	}
	notefile.StartBackfill(context.Background(), db)

	return e, nil
}
