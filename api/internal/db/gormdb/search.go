package gormdb

import (
	"strings"

	"github.com/notomate/notomate/internal/model"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

// searchIndexing marks a note the indexer has claimed. A note update in the
// meantime resets it to NULL, so the finished index is only recorded when
// the note is still unchanged.
const searchIndexing = "indexing"

// likeEscape is the LIKE escape character. '!' rather than '\' because
// MySQL treats a backslash inside a string literal as an escape itself.
const likeEscape = "!"

// escapeLike makes s match literally inside a LIKE pattern.
func escapeLike(s string) string {
	r := strings.NewReplacer(likeEscape, likeEscape+likeEscape, "%", likeEscape+"%", "_", likeEscape+"_")
	return r.Replace(s)
}

// visibleNote limits notes (by alias) to those the user may see, the same
// rule FindNotes uses: public and workspace notes, and the user's own
// private notes. Without a user only public notes are visible. Notes in the
// trash are visible to no one.
func visibleNote(g *gorm.DB, alias, userID string) *gorm.DB {
	g = g.Where(alias + ".deleted_at IS NULL")
	if userID == "" {
		return g.Where(alias + ".visibility = 'public'")
	}
	return g.Where("("+alias+".visibility IN ('public', 'workspace') OR ("+alias+".visibility = 'private' AND "+alias+".created_by = ?))", userID)
}

func (s *DB) FindNotesToIndex(limit int) ([]string, error) {
	g := s.getDB()
	var ids []string
	err := g.Model(&model.Note{}).
		Where("search_indexed_at IS NULL AND deleted_at IS NULL").
		Order("updated_at").
		Limit(limit).
		Pluck("id", &ids).Error
	return ids, err
}

func (s *DB) CountUnindexedNotes(workspaceID string) (int64, error) {
	g := s.getDB()
	var n int64
	err := g.Model(&model.Note{}).
		Where("workspace_id = ? AND deleted_at IS NULL AND (search_indexed_at IS NULL OR search_indexed_at = ?)", workspaceID, searchIndexing).
		Count(&n).Error
	return n, err
}

// ClaimNoteForIndexing marks a pending note as being indexed. It reports
// false when the note is gone or no longer pending.
func (s *DB) ClaimNoteForIndexing(noteID string) (bool, error) {
	g := s.getDB()
	res := g.Model(&model.Note{}).
		Where("id = ? AND search_indexed_at IS NULL", noteID).
		Update("search_indexed_at", searchIndexing)
	return res.RowsAffected > 0, res.Error
}

// ResetSearchClaims returns notes left claimed by an interrupted indexer to
// the pending state.
func (s *DB) ResetSearchClaims() error {
	return s.getDB().Model(&model.Note{}).
		Where("search_indexed_at = ?", searchIndexing).
		Update("search_indexed_at", nil).Error
}

func (s *DB) MarkNoteUnindexed(noteID string) error {
	return s.getDB().Model(&model.Note{}).
		Where("id = ?", noteID).
		Update("search_indexed_at", nil).Error
}

// maxTxAttempts bounds retries of a transaction the database aborted to
// resolve a deadlock.
const maxTxAttempts = 3

// isRetryable reports whether err is a deadlock or serialization failure,
// after which the whole transaction can simply be run again. MySQL hits
// these when concurrent index writers' DELETEs take overlapping gap locks.
func isRetryable(err error) bool {
	if err == nil {
		return false
	}
	msg := err.Error()
	for _, s := range []string{"Error 1213", "Deadlock found", "SQLSTATE 40001", "SQLSTATE 40P01", "database is locked"} {
		if strings.Contains(msg, s) {
			return true
		}
	}
	return false
}

// ReplaceNoteSearchIndex stores a note's index and, if the note is still
// claimed (unchanged since it was read), records it as indexed at
// indexedAt. It reports whether the note was recorded as indexed.
func (s *DB) ReplaceNoteSearchIndex(workspaceID, noteID string, idx model.NoteSearchIndex, indexedAt string) (marked bool, err error) {
	g := s.getDB()
	for attempt := 1; ; attempt++ {
		marked, err = replaceNoteSearchIndex(g, workspaceID, noteID, idx, indexedAt)
		if !isRetryable(err) || attempt == maxTxAttempts {
			return marked, err
		}
	}
}

func replaceNoteSearchIndex(g *gorm.DB, workspaceID, noteID string, idx model.NoteSearchIndex, indexedAt string) (bool, error) {
	marked := false
	err := g.Transaction(func(tx *gorm.DB) error {
		if err := deleteNoteSearchIndex(tx, noteID); err != nil {
			return err
		}
		row := model.NoteSearch{NoteID: noteID, WorkspaceID: workspaceID, Body: idx.Body, TasksOpen: idx.TasksOpen, TasksDone: idx.TasksDone}
		if err := tx.Create(&row).Error; err != nil {
			return err
		}
		if len(idx.Tags) > 0 {
			if err := tx.CreateInBatches(idx.Tags, 200).Error; err != nil {
				return err
			}
		}
		if len(idx.Locations) > 0 {
			if err := tx.CreateInBatches(idx.Locations, 200).Error; err != nil {
				return err
			}
		}
		if len(idx.Blocks) > 0 {
			if err := tx.CreateInBatches(idx.Blocks, 200).Error; err != nil {
				return err
			}
		}
		if len(idx.ViewRefs) > 0 {
			if err := tx.CreateInBatches(idx.ViewRefs, 200).Error; err != nil {
				return err
			}
		}
		if len(idx.Events) > 0 {
			if err := tx.CreateInBatches(idx.Events, 200).Error; err != nil {
				return err
			}
		}
		if len(idx.Ratings) > 0 {
			if err := tx.CreateInBatches(idx.Ratings, 200).Error; err != nil {
				return err
			}
		}
		res := tx.Model(&model.Note{}).
			Where("id = ? AND search_indexed_at = ?", noteID, searchIndexing).
			Update("search_indexed_at", indexedAt)
		marked = res.RowsAffected > 0
		return res.Error
	})
	return marked, err
}

// indexModels are the tables holding a note's search index rows.
func indexModels() []any {
	return []any{&model.NoteSearch{}, &model.NoteTag{}, &model.NoteLocation{}, &model.NoteBlock{}, &model.NoteEvent{}, &model.NoteRating{}, &model.NoteViewRef{}}
}

// FindViewNotes lists, for each of the views, the notes that embed it and the
// user may see, ordered by title.
func (s *DB) FindViewNotes(workspaceID, userID string, viewIDs []string) ([]model.ViewNote, error) {
	g := s.getDB()
	var res []model.ViewNote
	if len(viewIDs) == 0 {
		return res, nil
	}
	q := g.Table("note_view_refs r").
		Select("r.view_id AS view_id, notes.id AS note_id, notes.title AS title").
		Joins("JOIN notes ON notes.id = r.note_id").
		Where("r.workspace_id = ? AND r.view_id IN ?", workspaceID, viewIDs)
	err := visibleNote(q, "notes", userID).Order("notes.title, notes.id").Scan(&res).Error
	return res, err
}

func deleteNoteSearchIndex(tx *gorm.DB, noteID string) error {
	for _, m := range indexModels() {
		if err := tx.Where("note_id = ?", noteID).Delete(m).Error; err != nil {
			return err
		}
	}
	return nil
}

func (s *DB) DeleteNoteSearchIndex(noteID string) error {
	return s.getDB().Transaction(func(tx *gorm.DB) error { return deleteNoteSearchIndex(tx, noteID) })
}

// DeleteOrphanSearchIndex removes index rows of notes that no longer exist
// (e.g. deleted with their workspace).
func (s *DB) DeleteOrphanSearchIndex() (int64, error) {
	g := s.getDB()
	var total int64
	for _, m := range indexModels() {
		res := g.Where("NOT EXISTS (SELECT 1 FROM notes WHERE notes.id = note_id)").Delete(m)
		if res.Error != nil {
			return total, res.Error
		}
		total += res.RowsAffected
	}
	return total, nil
}

func (s *DB) SearchNotes(f model.SearchFilter) ([]model.Note, error) {
	g := s.getDB()
	// Without a workspace (Explore) every workspace is searched; visibleNote
	// then keeps only public notes for an anonymous viewer.
	q := g.Model(&model.Note{}).Select("notes.*")
	if f.WorkspaceID != "" {
		q = q.Where("notes.workspace_id = ?", f.WorkspaceID)
	}
	if f.Public {
		q = scopedNotes(q, "notes", model.NoteScope{WorkspaceIDs: f.WorkspaceIDs, UserID: f.UserID, Public: true})
	} else {
		if len(f.WorkspaceIDs) > 0 {
			q = q.Where("notes.workspace_id IN ?", f.WorkspaceIDs)
		}
		q = visibleNote(q, "notes", f.UserID)
	}

	if len(f.Terms) > 0 {
		q = q.Joins("JOIN note_search ON note_search.note_id = notes.id")
		for _, t := range f.Terms {
			q = q.Where("note_search.body LIKE ? ESCAPE '"+likeEscape+"'", "%"+escapeLike(t)+"%")
		}
	}

	if len(f.Tags) > 0 {
		sub := g.Model(&model.NoteTag{}).Select("note_id").Where("tag_norm IN ?", f.Tags)
		if f.WorkspaceID != "" {
			sub = sub.Where("workspace_id = ?", f.WorkspaceID)
		}
		if len(f.WorkspaceIDs) > 0 && !f.Public {
			sub = sub.Where("workspace_id IN ?", f.WorkspaceIDs)
		}
		sub = sub.Group("note_id")
		if !f.MatchAnyTag {
			sub = sub.Having("COUNT(*) = ?", len(f.Tags))
		}
		q = q.Where("notes.id IN (?)", sub)
	}

	if b := f.BBox; b != nil {
		lngCond := "l.lng BETWEEN ? AND ?"
		if b.MinLng > b.MaxLng { // crosses the antimeridian
			lngCond = "(l.lng >= ? OR l.lng <= ?)"
		}
		q = q.Where("EXISTS (SELECT 1 FROM note_locations l WHERE l.note_id = notes.id AND l.lat BETWEEN ? AND ? AND "+lngCond+")",
			b.MinLat, b.MaxLat, b.MinLng, b.MaxLng)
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

	if f.Visibility != "" {
		q = q.Where("notes.visibility = ?", f.Visibility)
	}

	if len(f.BlockTypes) > 0 { // any of them
		q = q.Where("EXISTS (SELECT 1 FROM note_blocks b WHERE b.note_id = notes.id AND b.type IN ?)", f.BlockTypes)
	}
	var eventDate *clause.Expr // the first event within EventFrom and EventTo
	if f.EventFrom != "" || f.EventTo != "" {
		cond, args := "e.note_id = notes.id", []any{}
		if f.EventFrom != "" {
			cond += " AND e.end_date >= ?"
			args = append(args, f.EventFrom)
		}
		if f.EventTo != "" {
			cond += " AND e.date <= ?"
			args = append(args, f.EventTo)
		}
		q = q.Where("EXISTS (SELECT 1 FROM note_events e WHERE "+cond+")", args...)
		eventDate = &clause.Expr{SQL: "(SELECT MIN(e.date) FROM note_events e WHERE " + cond + ")", Vars: args}
	}
	switch f.Tasks {
	case "open":
		q = q.Where("EXISTS (SELECT 1 FROM note_search s WHERE s.note_id = notes.id AND s.tasks_open > 0)")
	case "done":
		q = q.Where("EXISTS (SELECT 1 FROM note_search s WHERE s.note_id = notes.id AND s.tasks_done > 0 AND s.tasks_open = 0)")
	}
	if f.MinRating > 0 { // rating/max_rating >= min/5, without dividing
		q = q.Where("EXISTS (SELECT 1 FROM note_ratings r WHERE r.note_id = notes.id AND r.rating * 5 >= ? * r.max_rating)", f.MinRating)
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
	if f.SortBy == "event_date" && eventDate != nil {
		// One expression: gorm drops the other orders beside it.
		q = q.Order(clause.OrderBy{Expression: clause.Expr{
			SQL: eventDate.SQL + dir + ", notes.created_at DESC, notes.id", Vars: eventDate.Vars,
		}})
	} else {
		q = q.Order(sortCol + dir).Order("notes.id")
	}
	var notes []model.Note
	err := q.Offset((f.PageNumber - 1) * f.PageSize).
		Limit(f.PageSize).
		Find(&notes).Error
	return notes, err
}

func (s *DB) FindNoteTags(noteIDs []string) ([]model.NoteTag, error) {
	g := s.getDB()
	var tags []model.NoteTag
	if len(noteIDs) == 0 {
		return tags, nil
	}
	err := g.Where("note_id IN ?", noteIDs).Order("note_id").Order("tag_norm").Find(&tags).Error
	return tags, err
}

func (s *DB) FindNoteLocations(noteIDs []string) ([]model.NoteLocation, error) {
	g := s.getDB()
	var locs []model.NoteLocation
	if len(noteIDs) == 0 {
		return locs, nil
	}
	err := g.Where("note_id IN ?", noteIDs).Order("note_id").Order("seq").Find(&locs).Error
	return locs, err
}

func (s *DB) FindNoteEvents(noteIDs []string) ([]model.NoteEvent, error) {
	g := s.getDB()
	var events []model.NoteEvent
	if len(noteIDs) == 0 {
		return events, nil
	}
	err := g.Where("note_id IN ?", noteIDs).Order("note_id").Order("date").Order("seq").Find(&events).Error
	return events, err
}

// CountNoteComments counts each note's comments; notes without any are absent.
func (s *DB) CountNoteComments(noteIDs []string) (map[string]int64, error) {
	g := s.getDB()
	counts := map[string]int64{}
	if len(noteIDs) == 0 {
		return counts, nil
	}
	var rows []struct {
		NoteID string
		Count  int64
	}
	err := g.Model(&model.Comment{}).
		Select("note_id, COUNT(*) AS count").
		Where("note_id IN ?", noteIDs).
		Group("note_id").
		Scan(&rows).Error
	for _, r := range rows {
		counts[r.NoteID] = r.Count
	}
	return counts, err
}

// scopedNotes limits notes (by alias) to the scope's. The caller leaves out a
// scope that is empty; see emptyScope.
func scopedNotes(g *gorm.DB, alias string, scope model.NoteScope) *gorm.DB {
	if scope.Public {
		const public = "({n}.visibility = 'public' AND {n}.archived_at IS NULL AND ({n}.parent_id IS NULL OR {n}.parent_id = ''))"
		cond, args := public, []any{}
		if len(scope.WorkspaceIDs) > 0 {
			cond = "(" + public + " OR ({n}.workspace_id IN ? AND ({n}.visibility IN ('public', 'workspace') OR ({n}.visibility = 'private' AND {n}.created_by = ?))))"
			args = append(args, scope.WorkspaceIDs, scope.UserID)
		}
		g = g.Where(alias+".deleted_at IS NULL").Where(strings.ReplaceAll(cond, "{n}", alias), args...)
	} else {
		g = visibleNote(g, alias, scope.UserID).Where(alias+".workspace_id IN ?", scope.WorkspaceIDs)
	}
	if scope.CreatedBy != "" {
		g = g.Where(alias+".created_by = ?", scope.CreatedBy)
	}
	return g
}

// inWorkspaces limits an index table (by alias) to the scope's workspaces. Its
// notes already are; this lets the database use the table's workspace index.
func inWorkspaces(g *gorm.DB, alias string, scope model.NoteScope) *gorm.DB {
	if scope.Public {
		return g
	}
	return g.Where(alias+".workspace_id IN ?", scope.WorkspaceIDs)
}

func emptyScope(scope model.NoteScope) bool {
	return !scope.Public && len(scope.WorkspaceIDs) == 0
}

// FindTags lists the tags of the scope's notes, most used first,
// not counting archived notes, optionally only those starting with prefix (normalized).
func (s *DB) FindTags(scope model.NoteScope, prefix string, limit int) ([]model.TagCount, error) {
	g := s.getDB()
	var out []model.TagCount
	if emptyScope(scope) {
		return out, nil
	}
	q := g.Table("note_tags t").
		Select("MIN(t.tag) AS tag, COUNT(*) AS count").
		Joins("JOIN notes n ON n.id = t.note_id")
	q = archivedNote(scopedNotes(inWorkspaces(q, "t", scope), "n", scope), "n", model.ArchivedExclude)
	if prefix != "" {
		q = q.Where("t.tag_norm LIKE ? ESCAPE '"+likeEscape+"'", escapeLike(prefix)+"%")
	}
	err := q.Group("t.tag_norm").
		Order("COUNT(*) DESC").Order("t.tag_norm").
		Limit(limit).
		Scan(&out).Error
	return out, err
}

// CountBlocks counts, per node type, the blocks in the scope's notes
// that aren't archived, most blocks first.
func (s *DB) CountBlocks(scope model.NoteScope) ([]model.BlockCount, error) {
	g := s.getDB()
	var out []model.BlockCount
	if emptyScope(scope) {
		return out, nil
	}
	q := g.Table("note_blocks b").
		Select("b.type AS type, SUM(b.count) AS blocks, COUNT(*) AS notes").
		Joins("JOIN notes n ON n.id = b.note_id")
	q = archivedNote(scopedNotes(inWorkspaces(q, "b", scope), "n", scope), "n", model.ArchivedExclude)
	err := q.Group("b.type").Order("blocks DESC").Order("b.type").Scan(&out).Error
	return out, err
}

// CountTasks adds up the open and done to-do items in the scope's
// notes, archived ones aside.
func (s *DB) CountTasks(scope model.NoteScope) (model.TaskCount, error) {
	g := s.getDB()
	var out model.TaskCount
	if emptyScope(scope) {
		return out, nil
	}
	q := g.Table("note_search s").
		Select("COALESCE(SUM(s.tasks_open), 0) AS open, COALESCE(SUM(s.tasks_done), 0) AS done").
		Joins("JOIN notes n ON n.id = s.note_id")
	q = archivedNote(scopedNotes(inWorkspaces(q, "s", scope), "n", scope), "n", model.ArchivedExclude)
	err := q.Scan(&out).Error
	return out, err
}
