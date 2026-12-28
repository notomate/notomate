package mysqldb

import (
	"database/sql"
	"fmt"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/go-sql-driver/mysql"
	"github.com/golang-migrate/migrate/v4"
	migratemysql "github.com/golang-migrate/migrate/v4/database/mysql"
	_ "github.com/golang-migrate/migrate/v4/source/file"
	gormmysql "gorm.io/driver/mysql"
	"gorm.io/gorm"

	"github.com/notomate/notomate/internal/db"
	"github.com/notomate/notomate/internal/db/dbtest"
	"github.com/notomate/notomate/internal/db/gormdb"
)

// newTestDB creates a fresh, migrated database on the MySQL server named by
// NOTOMATE_TEST_MYSQL_DSN (a user allowed to create databases, e.g.
// "root:root@tcp(127.0.0.1:3306)/"), and skips the test when it is unset.
func newTestDB(t *testing.T) db.DB {
	t.Helper()

	baseDSN := os.Getenv("NOTOMATE_TEST_MYSQL_DSN")
	if baseDSN == "" {
		t.Skip("NOTOMATE_TEST_MYSQL_DSN not set")
	}
	cfg, err := mysql.ParseDSN(baseDSN)
	if err != nil {
		t.Fatalf("parse dsn: %v", err)
	}

	admin, err := sql.Open("mysql", cfg.FormatDSN())
	if err != nil {
		t.Fatalf("open mysql: %v", err)
	}
	defer admin.Close()
	name := fmt.Sprintf("notomate_test_%d", time.Now().UnixNano())
	if _, err := admin.Exec("CREATE DATABASE " + name); err != nil {
		t.Fatalf("create database: %v", err)
	}
	t.Cleanup(func() {
		if conn, err := sql.Open("mysql", cfg.FormatDSN()); err == nil {
			conn.Exec("DROP DATABASE " + name)
			conn.Close()
		}
	})

	cfg.DBName = name
	cfg.MultiStatements = true
	sqlDB, err := sql.Open("mysql", cfg.FormatDSN())
	if err != nil {
		t.Fatalf("open mysql: %v", err)
	}
	driver, err := migratemysql.WithInstance(sqlDB, &migratemysql.Config{})
	if err != nil {
		t.Fatalf("migrate driver: %v", err)
	}
	m, err := migrate.NewWithDatabaseInstance("file://../../../migrations/mysql", "mysql", driver)
	if err != nil {
		t.Fatalf("migrate instance: %v", err)
	}
	if err := m.Up(); err != nil && err != migrate.ErrNoChange {
		t.Fatalf("apply migrations: %v", err)
	}
	if strings.EqualFold(os.Getenv("NOTOMATE_TEST_MYSQL_DOWN"), "true") {
		if err := m.Down(); err != nil {
			t.Fatalf("revert migrations: %v", err)
		}
		if err := m.Up(); err != nil {
			t.Fatalf("reapply migrations: %v", err)
		}
	}
	if err := sqlDB.Close(); err != nil {
		t.Fatalf("close migration connection: %v", err)
	}

	cfg.MultiStatements = false
	gdb, err := gorm.Open(gormmysql.Open(cfg.FormatDSN()), &gorm.Config{})
	if err != nil {
		t.Fatalf("open gorm: %v", err)
	}
	t.Cleanup(func() {
		if conn, err := gdb.DB(); err == nil {
			conn.Close()
		}
	})
	return gormdb.New(gdb)
}

func TestDB(t *testing.T) {
	dbtest.Run(t, newTestDB)
}
