package mysqldb

import (
	"github.com/notomate/notomate/internal/db"
	"github.com/notomate/notomate/internal/model"
)

func (s MySQLDB) CreateNoteVersion(v model.NoteVersion) error {
	return db.CreateNoteVersion(s.getDB(), v)
}

func (s MySQLDB) FindNoteVersion(id string) (model.NoteVersion, error) {
	return db.FindNoteVersion(s.getDB(), id)
}

func (s MySQLDB) FindLatestNoteVersion(noteID string) (model.NoteVersion, error) {
	return db.FindLatestNoteVersion(s.getDB(), noteID)
}

func (s MySQLDB) FindNoteVersions(f model.NoteVersionFilter) ([]model.NoteVersion, error) {
	return db.FindNoteVersions(s.getDB(), f)
}

func (s MySQLDB) DeleteNoteVersionsByNote(noteID string) error {
	return db.DeleteNoteVersionsByNote(s.getDB(), noteID)
}
