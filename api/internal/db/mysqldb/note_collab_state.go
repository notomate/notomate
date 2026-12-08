package mysqldb

import (
	"github.com/notomate/notomate/internal/db"
	"github.com/notomate/notomate/internal/model"
)

func (s MySQLDB) FindNoteCollabState(noteID string) (model.NoteCollabState, error) {
	return db.FindNoteCollabState(s.getDB(), noteID)
}

func (s MySQLDB) SaveNoteCollabState(st model.NoteCollabState) error {
	return db.SaveNoteCollabState(s.getDB(), st)
}

func (s MySQLDB) ClaimNoteCollabState(st model.NoteCollabState) (bool, error) {
	return db.ClaimNoteCollabState(s.getDB(), st)
}

func (s MySQLDB) DeleteNoteCollabState(noteID string) error {
	return db.DeleteNoteCollabState(s.getDB(), noteID)
}
