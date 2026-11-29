package sqlitedb

import (
	"github.com/notomate/notomate/internal/db"
	"github.com/notomate/notomate/internal/model"
)

func (s SqliteDB) CreateNoteVersion(v model.NoteVersion) error {
	return db.CreateNoteVersion(s.getDB(), v)
}

func (s SqliteDB) FindNoteVersion(id string) (model.NoteVersion, error) {
	return db.FindNoteVersion(s.getDB(), id)
}

func (s SqliteDB) FindLatestNoteVersion(noteID string) (model.NoteVersion, error) {
	return db.FindLatestNoteVersion(s.getDB(), noteID)
}

func (s SqliteDB) FindNoteVersions(f model.NoteVersionFilter) ([]model.NoteVersion, error) {
	return db.FindNoteVersions(s.getDB(), f)
}

func (s SqliteDB) DeleteNoteVersionsByNote(noteID string) error {
	return db.DeleteNoteVersionsByNote(s.getDB(), noteID)
}
