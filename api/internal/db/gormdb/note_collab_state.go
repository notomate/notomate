package gormdb

import (
	"github.com/notomate/notomate/internal/model"
	"gorm.io/gorm/clause"
)

// FindNoteCollabState returns gorm.ErrRecordNotFound when the note has none.
func (s *DB) FindNoteCollabState(noteID string) (model.NoteCollabState, error) {
	g := s.getDB()
	var st model.NoteCollabState
	err := g.Where("note_id = ?", noteID).Take(&st).Error
	return st, err
}

func (s *DB) SaveNoteCollabState(st model.NoteCollabState) error {
	return s.getDB().Clauses(clause.OnConflict{
		Columns:   []clause.Column{{Name: "note_id"}},
		DoUpdates: clause.AssignmentColumns([]string{"state", "content_hash", "updated_at"}),
	}).Create(&st).Error
}

// ClaimNoteCollabState saves st unless the note already has a state for the
// same content, and reports whether it did. Each step is one atomic statement,
// so of several servers opening a note at once exactly one wins.
func (s *DB) ClaimNoteCollabState(st model.NoteCollabState) (bool, error) {
	g := s.getDB()
	res := g.Model(&model.NoteCollabState{}).
		Where("note_id = ? AND content_hash <> ?", st.NoteID, st.ContentHash).
		Updates(map[string]any{"state": st.State, "content_hash": st.ContentHash, "updated_at": st.UpdatedAt})
	if res.Error != nil || res.RowsAffected > 0 {
		return res.Error == nil, res.Error
	}
	res = g.Clauses(clause.OnConflict{DoNothing: true}).Create(&st)
	return res.Error == nil && res.RowsAffected > 0, res.Error
}

func (s *DB) DeleteNoteCollabState(noteID string) error {
	return s.getDB().Where("note_id = ?", noteID).Delete(&model.NoteCollabState{}).Error
}
