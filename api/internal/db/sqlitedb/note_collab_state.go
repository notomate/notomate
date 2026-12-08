package sqlitedb

import (
	"github.com/notomate/notomate/internal/db"
	"github.com/notomate/notomate/internal/model"
)

func (s SqliteDB) FindNoteCollabState(noteID string) (model.NoteCollabState, error) {
	return db.FindNoteCollabState(s.getDB(), noteID)
}

func (s SqliteDB) SaveNoteCollabState(st model.NoteCollabState) error {
	return db.SaveNoteCollabState(s.getDB(), st)
}

func (s SqliteDB) ClaimNoteCollabState(st model.NoteCollabState) (bool, error) {
	return db.ClaimNoteCollabState(s.getDB(), st)
}

func (s SqliteDB) DeleteNoteCollabState(noteID string) error {
	return db.DeleteNoteCollabState(s.getDB(), noteID)
}
