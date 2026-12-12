package mysqldb

import (
	"github.com/notomate/notomate/internal/db"
	"github.com/notomate/notomate/internal/model"
)

// The search index queries are shared by all drivers; see db/search_query.go.

func (s MySQLDB) FindNotesToIndex(limit int) ([]string, error) {
	return db.FindNotesToIndex(s.getDB(), limit)
}

func (s MySQLDB) CountUnindexedNotes(workspaceID string) (int64, error) {
	return db.CountUnindexedNotes(s.getDB(), workspaceID)
}

func (s MySQLDB) ClaimNoteForIndexing(noteID string) (bool, error) {
	return db.ClaimNoteForIndexing(s.getDB(), noteID)
}

func (s MySQLDB) ResetSearchClaims() error {
	return db.ResetSearchClaims(s.getDB())
}

func (s MySQLDB) MarkNoteUnindexed(noteID string) error {
	return db.MarkNoteUnindexed(s.getDB(), noteID)
}

func (s MySQLDB) ReplaceNoteSearchIndex(workspaceID, noteID string, idx model.NoteSearchIndex, indexedAt string) (bool, error) {
	return db.ReplaceNoteSearchIndex(s.getDB(), workspaceID, noteID, idx, indexedAt)
}

func (s MySQLDB) DeleteNoteSearchIndex(noteID string) error {
	return db.DeleteNoteSearchIndex(s.getDB(), noteID)
}

func (s MySQLDB) DeleteOrphanSearchIndex() (int64, error) {
	return db.DeleteOrphanSearchIndex(s.getDB())
}

func (s MySQLDB) SearchNotes(f model.SearchFilter) ([]model.Note, error) {
	return db.SearchNotes(s.getDB(), f)
}

func (s MySQLDB) FindNoteTags(noteIDs []string) ([]model.NoteTag, error) {
	return db.FindNoteTags(s.getDB(), noteIDs)
}

func (s MySQLDB) FindNoteLocations(noteIDs []string) ([]model.NoteLocation, error) {
	return db.FindNoteLocations(s.getDB(), noteIDs)
}

func (s MySQLDB) FindNoteEvents(noteIDs []string) ([]model.NoteEvent, error) {
	return db.FindNoteEvents(s.getDB(), noteIDs)
}

func (s MySQLDB) FindTags(workspaceIDs []string, userID, prefix string, limit int) ([]model.TagCount, error) {
	return db.FindTags(s.getDB(), workspaceIDs, userID, prefix, limit)
}

func (s MySQLDB) FindViewNotes(workspaceID, userID string, viewIDs []string) ([]model.ViewNote, error) {
	return db.FindViewNotes(s.getDB(), workspaceID, userID, viewIDs)
}

func (s MySQLDB) CountNoteComments(noteIDs []string) (map[string]int64, error) {
	return db.CountNoteComments(s.getDB(), noteIDs)
}

func (s MySQLDB) CountBlocks(workspaceIDs []string, userID string) ([]model.BlockCount, error) {
	return db.CountBlocks(s.getDB(), workspaceIDs, userID)
}

func (s MySQLDB) CountTasks(workspaceIDs []string, userID string) (model.TaskCount, error) {
	return db.CountTasks(s.getDB(), workspaceIDs, userID)
}
