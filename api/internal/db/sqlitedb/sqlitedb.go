package sqlitedb

import (
	"strings"

	"github.com/notomate/notomate/internal/config"
	"github.com/notomate/notomate/internal/db"
	"github.com/notomate/notomate/internal/db/gormdb"
	"gorm.io/driver/sqlite"
	"gorm.io/gorm"
)

func NewSqliteDB() (db.DB, error) {
	dsn := withConcurrencyParams(config.C.GetString(config.DB_DSN))

	g, err := gorm.Open(sqlite.Open(dsn), &gorm.Config{})

	return gormdb.New(g), err
}

// withConcurrencyParams makes concurrent writers wait for each other instead
// of failing at once with "database is locked" (e.g. two schedules firing in
// the same minute): a busy timeout, WAL so readers don't block the writer,
// and immediate transactions so a transaction takes the write lock up front
// rather than failing when it upgrades from a read. Parameters already in the
// DSN are left alone.
func withConcurrencyParams(dsn string) string {
	params := []string{"_busy_timeout=5000", "_journal_mode=WAL", "_txlock=immediate"}
	for _, p := range params {
		key := p[:strings.Index(p, "=")+1]
		if strings.Contains(dsn, key) {
			continue
		}
		if strings.Contains(dsn, "?") {
			dsn += "&" + p
		} else {
			dsn += "?" + p
		}
	}
	return dsn
}
