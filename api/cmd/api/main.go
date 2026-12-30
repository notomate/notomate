package main

import (
	"context"
	"log"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/notomate/notomate/internal/bootstrap"
	"github.com/notomate/notomate/internal/config"
	grpcserver "github.com/notomate/notomate/internal/grpc"
	"github.com/notomate/notomate/internal/noteversion"
	"github.com/notomate/notomate/internal/server"
	"github.com/notomate/notomate/internal/trash"
	"github.com/notomate/notomate/internal/workflow"
)

// Version is set at build time via ldflags
var Version = "dev"

func main() {
	log.Printf("Starting Notomate Web Server version: %s", Version)

	config.Init()

	if err := config.CheckAppSecret(); err != nil {
		log.Fatal(err)
	}
	if len(config.C.GetString(config.APP_SECRET)) < 32 {
		log.Print("Warning: APP_SECRET is shorter than 32 characters and may be guessable")
	}

	if err := config.CheckSignInLimits(); err != nil {
		log.Fatal(err)
	}

	if m := config.C.GetInt(config.NOTE_VERSION_INTERVAL_MINUTES); m >= 1 {
		noteversion.Interval = time.Duration(m) * time.Minute
	} else {
		log.Printf("NOTE_VERSION_INTERVAL_MINUTES must be at least 1, using %s", noteversion.Interval)
	}
	log.Printf("Note versions: at most one every %s per note", noteversion.Interval)

	if err := bootstrap.RunMigration(); err != nil {
		log.Fatalf("Failed to run migrations: %v", err)
	}

	db, err := bootstrap.NewDB()
	if err != nil {
		log.Fatalf("Failed to initialize database: %v", err)
	}

	storage, err := bootstrap.NewStorage()
	if err != nil {
		log.Fatalf("Failed to initialize storage: %v", err)
	}

	engine := workflow.NewEngine(db)
	engine.Start()
	trash.Start(db)

	e, err := server.New(db, storage, engine)
	if err != nil {
		log.Fatalf("Failed to setup server: %v", err)
	}

	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}

	grpcPort := config.C.GetString(config.GRPC_PORT)
	go grpcserver.Start(db, grpcPort, engine, storage)

	// Start server in a goroutine
	go func() {
		log.Printf("Starting server on port %s", port)
		if err := e.Start(":" + port); err != nil {
			e.Logger.Fatal(err)
		}
	}()

	// Wait for interrupt signal to gracefully shutdown the server
	quit := make(chan os.Signal, 1)
	signal.Notify(quit, os.Interrupt, syscall.SIGTERM)
	<-quit

	log.Println("Shutting down server...")

	engine.Stop()

	// Gracefully shutdown
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	if err := e.Shutdown(ctx); err != nil {
		e.Logger.Fatal(err)
	}

	log.Println("Server stopped")
}
