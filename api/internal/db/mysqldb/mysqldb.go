package mysqldb

import (
	"github.com/notomate/notomate/internal/config"
	"github.com/notomate/notomate/internal/db"
	"github.com/notomate/notomate/internal/db/gormdb"
	"gorm.io/driver/mysql"
	"gorm.io/gorm"
)

func NewMySQLDB() (db.DB, error) {
	dsn := config.C.GetString(config.DB_DSN)

	g, err := gorm.Open(mysql.Open(dsn), &gorm.Config{})

	return gormdb.New(g), err
}
