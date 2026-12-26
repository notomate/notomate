package db

import (
	"github.com/notomate/notomate/internal/model"
	"gorm.io/gorm"
)

// SetNoteArchivedAt writes only archived_at: the note's dates and its search
// index stay as they are.
func SetNoteArchivedAt(g *gorm.DB, id string, archivedAt *string) error {
	return g.Model(&model.Note{}).Where("id = ?", id).Update("archived_at", archivedAt).Error
}

// archivedNote limits notes (by alias) by whether they are archived; see
// model.ArchivedExclude.
func archivedNote(g *gorm.DB, alias, archived string) *gorm.DB {
	switch archived {
	case model.ArchivedInclude:
		return g
	case model.ArchivedOnly:
		return g.Where(alias + ".archived_at IS NOT NULL")
	default:
		return g.Where(alias + ".archived_at IS NULL")
	}
}

// FindNotes lists notes for the workspace note list and Explore. Keywords and
// block types are matched against the search index (see internal/search), so
// a note edited moments ago matches its new content once it is reindexed.
func FindNotes(g *gorm.DB, f model.NoteFilter) ([]model.Note, error) {
	q := g.Model(&model.Note{}).Select("notes.*")
	if f.WorkspaceID != "" {
		q = q.Where("notes.workspace_id = ?", f.WorkspaceID)
	}
	q = visibleNote(q, "notes", f.UserID)

	if len(f.Terms) > 0 {
		q = q.Joins("JOIN note_search ON note_search.note_id = notes.id")
		for _, t := range f.Terms {
			q = q.Where("note_search.body LIKE ? ESCAPE '"+likeEscape+"'", "%"+EscapeLike(t)+"%")
		}
	}

	if f.ParentID == "null" {
		q = q.Where("(notes.parent_id IS NULL OR notes.parent_id = '')")
	} else if f.ParentID != "" {
		q = q.Where("notes.parent_id = ?", f.ParentID)
	}
	if f.PinnedOnly {
		q = q.Where("notes.pinned = ?", true)
	}
	q = archivedNote(q, "notes", f.Archived)
	if f.CreatedBy != "" {
		q = q.Where("notes.created_by = ?", f.CreatedBy)
	}
	if len(f.BlockTypes) > 0 { // any of them
		q = q.Where("EXISTS (SELECT 1 FROM note_blocks b WHERE b.note_id = notes.id AND b.type IN ?)", f.BlockTypes)
	}

	// Timestamps are text in RFC3339 or Go's time.String() layout; the first
	// 19 characters with ' ' read as 'T' compare correctly in both.
	dateCol := "notes.created_at"
	if f.DateField == "updated_at" {
		dateCol = "notes.updated_at"
	}
	if f.DateFrom != "" {
		q = q.Where("REPLACE(SUBSTR("+dateCol+", 1, 19), ' ', 'T') >= ?", f.DateFrom)
	}
	if f.DateTo != "" {
		q = q.Where("REPLACE(SUBSTR("+dateCol+", 1, 19), ' ', 'T') < ?", f.DateTo)
	}

	sortCol := "notes.created_at"
	if f.SortBy == "updated_at" {
		sortCol = "notes.updated_at"
	}
	dir := " DESC"
	if f.SortAsc {
		dir = " ASC"
	}
	var notes []model.Note
	err := q.Order(sortCol + dir).Order("notes.id").
		Offset((f.PageNumber - 1) * f.PageSize).
		Limit(f.PageSize).
		Find(&notes).Error
	return notes, err
}
