package postgresdb

import (
	"github.com/notomate/notomate/internal/db"
	"github.com/notomate/notomate/internal/model"
)

func (s PostgresDB) FindNoteCollabState(noteID string) (model.NoteCollabState, error) {
	return db.FindNoteCollabState(s.getDB(), noteID)
}

func (s PostgresDB) SaveNoteCollabState(st model.NoteCollabState) error {
	return db.SaveNoteCollabState(s.getDB(), st)
}

func (s PostgresDB) ClaimNoteCollabState(st model.NoteCollabState) (bool, error) {
	return db.ClaimNoteCollabState(s.getDB(), st)
}

func (s PostgresDB) DeleteNoteCollabState(noteID string) error {
	return db.DeleteNoteCollabState(s.getDB(), noteID)
}
