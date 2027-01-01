package gormdb

import (
	"context"

	"github.com/notomate/notomate/internal/model"
	"gorm.io/gorm"
)

func (s *DB) CreateNote(n model.Note) error {
	return gorm.G[model.Note](s.getDB()).Create(context.Background(), &n)
}

func (s *DB) UpdateNote(n model.Note) error {
	// Any change makes the search index stale; the indexer picks the note
	// up again (see internal/search).
	n.SearchIndexedAt = nil
	_, err := gorm.G[model.Note](s.getDB()).
		Where("id = ?", n.ID).
		Select("title", "content", "visibility", "parent_id", "pinned", "created_at", "updated_at", "updated_by", "search_indexed_at").
		Updates(context.Background(), n)
	return err
}

func (s *DB) DeleteNote(n model.Note) error {
	_, err := gorm.G[model.Note](s.getDB()).Where("id = ?", n.ID).Delete(context.Background())
	return err
}

func (s *DB) FindNote(n model.Note) (model.Note, error) {
	note, err := gorm.
		G[model.Note](s.getDB()).
		Where("id = ? AND deleted_at IS NULL", n.ID).
		Take(context.Background())

	return note, err
}

func (s *DB) CountNotes(scope model.NoteScope) (int64, error) {
	var n int64
	if emptyScope(scope) {
		return 0, nil
	}
	err := archivedNote(scopedNotes(s.getDB().Model(&model.Note{}), "notes", scope), "notes", model.ArchivedExclude).
		Count(&n).Error
	return n, err
}

func (s *DB) GetNoteCountsByDate(scope model.NoteScope, startDate string, timezoneOffsetMinutes int) (map[string]int, error) {
	type Result struct {
		Date  string
		Count int
	}

	if emptyScope(scope) {
		return map[string]int{}, nil
	}

	var results []Result

	// The local date is computed once in a derived table so GROUP BY refers to
	// a plain column, as MySQL's ONLY_FULL_GROUP_BY requires.
	g := s.getDB()
	dates := scopedNotes(g.Model(&model.Note{}).Select(localDate(g, "created_at")+" as date", timezoneOffsetMinutes), "notes", scope)
	err := g.Table("(?) AS local_notes", dates).
		Select("date, COUNT(*) as count").
		Where("date >= ?", startDate).
		Group("date").
		Order("date").
		Scan(&results).Error
	if err != nil {
		return nil, err
	}

	// Convert to map
	counts := make(map[string]int)
	for _, r := range results {
		counts[r.Date] = r.Count
	}

	return counts, nil
}

// SetNoteArchivedAt writes only archived_at: the note's dates and its search
// index stay as they are.
func (s *DB) SetNoteArchivedAt(id string, archivedAt *string) error {
	return s.getDB().Model(&model.Note{}).Where("id = ?", id).Update("archived_at", archivedAt).Error
}

func (s *DB) SetNoteDeletedAt(id string, deletedAt *string) error {
	return s.getDB().Model(&model.Note{}).Where("id = ?", id).Update("deleted_at", deletedAt).Error
}

func (s *DB) FindTrashedNotes(f model.TrashFilter) ([]model.Note, error) {
	q := s.getDB().Where("deleted_at IS NOT NULL")
	if f.WorkspaceID != "" {
		q = q.Where("workspace_id = ?", f.WorkspaceID)
	}
	if f.UserID != "" {
		q = q.Where("created_by = ?", f.UserID)
	}
	if f.NoteID != "" {
		q = q.Where("id = ?", f.NoteID)
	}
	if f.DeletedBefore != "" {
		q = q.Where("deleted_at < ?", f.DeletedBefore)
	}
	if f.Limit > 0 {
		q = q.Limit(f.Limit)
	}
	var notes []model.Note
	err := q.Order("deleted_at DESC").Order("id").Find(&notes).Error
	return notes, err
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
func (s *DB) FindNotes(f model.NoteFilter) ([]model.Note, error) {
	g := s.getDB()
	q := g.Model(&model.Note{}).Select("notes.*")
	if f.WorkspaceID != "" {
		q = q.Where("notes.workspace_id = ?", f.WorkspaceID)
	}
	q = visibleNote(q, "notes", f.UserID)

	if len(f.Terms) > 0 {
		q = q.Joins("JOIN note_search ON note_search.note_id = notes.id")
		for _, t := range f.Terms {
			q = q.Where("note_search.body LIKE ? ESCAPE '"+likeEscape+"'", "%"+escapeLike(t)+"%")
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
