package db

import (
	"github.com/notomate/notomate/internal/model"
	"gorm.io/gorm"
)

// The note_versions queries are the same on every driver; each driver's
// NoteVersionRepository methods call these with its own *gorm.DB.

func CreateNoteVersion(g *gorm.DB, v model.NoteVersion) error {
	return g.Create(&v).Error
}

func FindNoteVersion(g *gorm.DB, id string) (model.NoteVersion, error) {
	var v model.NoteVersion
	err := g.Where("id = ?", id).Take(&v).Error
	return v, err
}

// FindLatestNoteVersion returns gorm.ErrRecordNotFound when the note has none.
func FindLatestNoteVersion(g *gorm.DB, noteID string) (model.NoteVersion, error) {
	var v model.NoteVersion
	err := g.Where("note_id = ?", noteID).Order("created_at DESC").Order("id DESC").Take(&v).Error
	return v, err
}

// FindNoteVersions lists a note's versions newest first, without content.
func FindNoteVersions(g *gorm.DB, f model.NoteVersionFilter) ([]model.NoteVersion, error) {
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

func DeleteNoteVersionsByNote(g *gorm.DB, noteID string) error {
	return g.Where("note_id = ?", noteID).Delete(&model.NoteVersion{}).Error
}
