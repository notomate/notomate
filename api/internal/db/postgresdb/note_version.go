package postgresdb

import (
	"github.com/notomate/notomate/internal/db"
	"github.com/notomate/notomate/internal/model"
)

func (s PostgresDB) CreateNoteVersion(v model.NoteVersion) error {
	return db.CreateNoteVersion(s.getDB(), v)
}

func (s PostgresDB) FindNoteVersion(id string) (model.NoteVersion, error) {
	return db.FindNoteVersion(s.getDB(), id)
}

func (s PostgresDB) FindLatestNoteVersion(noteID string) (model.NoteVersion, error) {
	return db.FindLatestNoteVersion(s.getDB(), noteID)
}

func (s PostgresDB) FindNoteVersions(f model.NoteVersionFilter) ([]model.NoteVersion, error) {
	return db.FindNoteVersions(s.getDB(), f)
}

func (s PostgresDB) DeleteNoteVersionsByNote(noteID string) error {
	return db.DeleteNoteVersionsByNote(s.getDB(), noteID)
}
