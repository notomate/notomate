// Package gormdb implements db.DB on GORM for every supported database. The
// sqlitedb, mysqldb and postgresdb packages only open the connection; the few
// expressions that differ between databases are in dialect.go.
package gormdb

import (
	"context"
	"errors"

	"github.com/notomate/notomate/internal/db"
	"gorm.io/gorm"
)

type DB struct {
	db   *gorm.DB
	tx   *gorm.DB
	inTx bool
}

func New(g *gorm.DB) *DB {
	return &DB{db: g}
}

func (s *DB) Begin(c context.Context) (db.DB, error) {
	if s.inTx {
		return nil, errors.New("transaction already started")
	}
	tx := s.db.Begin()
	if tx.Error != nil {
		return nil, tx.Error
	}
	return &DB{db: s.db, tx: tx, inTx: true}, nil
}

func (s *DB) Commit() error {
	if !s.inTx {
		return errors.New("no active transaction")
	}
	err := s.tx.Commit().Error
	s.tx = nil
	s.inTx = false
	return err
}

func (s *DB) Rollback() error {
	if !s.inTx {
		return errors.New("no active transaction")
	}
	err := s.tx.Rollback().Error
	s.tx = nil
	s.inTx = false
	return err
}

func (s *DB) getDB() *gorm.DB {
	if s.inTx {
		return s.tx
	}
	return s.db
}
