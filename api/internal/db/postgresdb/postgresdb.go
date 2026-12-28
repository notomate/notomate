package postgresdb

import (
	"github.com/notomate/notomate/internal/config"
	"github.com/notomate/notomate/internal/db"
	"github.com/notomate/notomate/internal/db/gormdb"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
)

func NewPostgresDB() (db.DB, error) {
	dsn := config.C.GetString(config.DB_DSN)

	g, err := gorm.Open(postgres.Open(dsn), &gorm.Config{})

	return gormdb.New(g), err
}
