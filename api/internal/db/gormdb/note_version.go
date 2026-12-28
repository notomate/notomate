package gormdb

import (
	"github.com/notomate/notomate/internal/model"
)

func (s *DB) CreateNoteVersion(v model.NoteVersion) error {
	return s.getDB().Create(&v).Error
}

func (s *DB) FindNoteVersion(id string) (model.NoteVersion, error) {
	g := s.getDB()
	var v model.NoteVersion
	err := g.Where("id = ?", id).Take(&v).Error
	return v, err
}

// FindLatestNoteVersion returns gorm.ErrRecordNotFound when the note has none.
func (s *DB) FindLatestNoteVersion(noteID string) (model.NoteVersion, error) {
	g := s.getDB()
	var v model.NoteVersion
	err := g.Where("note_id = ?", noteID).Order("created_at DESC").Order("id DESC").Take(&v).Error
	return v, err
}

// FindNoteVersions lists a note's versions newest first, without content.
func (s *DB) FindNoteVersions(f model.NoteVersionFilter) ([]model.NoteVersion, error) {
	g := s.getDB()
	q := g.Model(&model.NoteVersion{}).
		Select("id", "workspace_id", "note_id", "title", "created_at", "edited_at", "created_by").
		Where("note_id = ?", f.NoteID)
	if f.Before != "" {
		q = q.Where("created_at < ?", f.Before)
	}
	if f.Limit > 0 {
		q = q.Limit(f.Limit)
	}
	var vs []model.NoteVersion
	err := q.Order("created_at DESC").Order("id DESC").Find(&vs).Error
	return vs, err
}

func (s *DB) DeleteNoteVersionsByNote(noteID string) error {
	return s.getDB().Where("note_id = ?", noteID).Delete(&model.NoteVersion{}).Error
}
