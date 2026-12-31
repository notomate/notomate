// Command video-encoder makes smaller copies of uploaded videos for playback.
// It is optional and runs as its own container next to the api: the api flags
// uploaded videos, and this process polls for them, so encoding load or a
// crash here never affects the api. Without it videos play as uploaded.
package main

import (
	"context"
	"log"
	"os/signal"
	"syscall"

	"github.com/notomate/notomate/internal/bootstrap"
	"github.com/notomate/notomate/internal/config"
	"github.com/notomate/notomate/internal/videoencode"
)

// Version is set at build time via ldflags
var Version = "dev"

func main() {
	log.Printf("Starting Notomate video encoder version: %s", Version)

	config.Init()

	// The api owns the schema and runs the migrations; until it has, the
	// queries here fail and are retried on every scan.
	db, err := bootstrap.NewDB()
	if err != nil {
		log.Fatalf("Failed to initialize database: %v", err)
	}
	storage, err := bootstrap.NewStorage()
	if err != nil {
		log.Fatalf("Failed to initialize storage: %v", err)
	}

	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	if err := videoencode.NewService(storage, db).Run(ctx, videoencode.Options{
		TmpDir:        config.C.GetString(config.VIDEO_TMP_DIR),
		Threads:       config.C.GetInt(config.VIDEO_COMPRESS_THREADS),
		MaxBitrate:    config.C.GetFloat64(config.VIDEO_COMPRESS_MAX_BITRATE),
		MaxResolution: config.C.GetInt(config.VIDEO_COMPRESS_MAX_RESOLUTION),
		Existing:      config.C.GetBool(config.VIDEO_COMPRESS_EXISTING),
	}); err != nil {
		log.Fatalf("Failed to start the video encoder: %v", err)
	}

	log.Println("Video encoder stopped")
}
