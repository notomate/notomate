// Package noteversion keeps the history of a note's title and content.
//
// Every write path calls Record with the note as stored and the incoming
// title/content before it overwrites the row. The stored state is kept as a
// version when it is about to change and the newest version is at least
// Interval old, so the state before each editing session is always kept and
// a long session (collab saves every few seconds) leaves one version per
// Interval. Versions are never pruned.
package noteversion

import (
	"errors"
	"log"
	"time"

	"github.com/notomate/notomate/internal/db"
	"github.com/notomate/notomate/internal/model"
	"github.com/notomate/notomate/internal/util"
	"gorm.io/gorm"
)

// Interval is the minimum gap between two automatic versions of a note;
// the api sets it from NOTE_VERSION_INTERVAL_MINUTES.
var Interval = 5 * time.Minute

// Now is the clock; tests replace it.
var Now = func() time.Time { return time.Now().UTC() }

// Record saves old (the note as stored) as a version if newTitle/newContent
// change it and the newest version is older than Interval. With force it
// ignores Interval, but still skips a state identical to the newest version.
// It reports whether a version was created. Errors are logged, never
// returned to block the write: losing one version beats losing an edit.
func Record(database db.DB, old model.Note, newTitle, newContent string, force bool) bool {
	if old.ID == "" || (old.Title == newTitle && old.Content == newContent) {
		return false
	}
	if old.Title == "" && old.Content == "" {
		return false
	}
	latest, err := database.FindLatestNoteVersion(old.ID)
	switch {
	case err == nil:
		if !force {
			if t, perr := time.Parse(time.RFC3339, latest.CreatedAt); perr == nil && Now().Sub(t) < Interval {
				return false
			}
		}
		if full, ferr := database.FindNoteVersion(latest.ID); ferr == nil &&
			full.Title == old.Title && full.Content == old.Content {
			return false
		}
	case errors.Is(err, gorm.ErrRecordNotFound):
	default:
		log.Printf("[noteversion] find latest for note %s: %v", old.ID, err)
		return false
	}

	createdBy := old.UpdatedBy
	if createdBy == "" {
		createdBy = old.CreatedBy
	}
	v := model.NoteVersion{
		ID:          util.NewId(),
		WorkspaceID: old.WorkspaceID,
		NoteID:      old.ID,
		Title:       old.Title,
		Content:     old.Content,
		CreatedAt:   Now().Format(time.RFC3339),
		EditedAt:    old.UpdatedAt,
		CreatedBy:   createdBy,
	}
	if err := database.CreateNoteVersion(v); err != nil {
		log.Printf("[noteversion] create for note %s: %v", old.ID, err)
		return false
	}
	return true
}

// RemoveNote deletes a note's versions. SQLite does not enforce the foreign
// key cascade, so callers that delete a note call this too.
func RemoveNote(database db.DB, noteID string) {
	if err := database.DeleteNoteVersionsByNote(noteID); err != nil {
		log.Printf("[noteversion] remove note %s: %v", noteID, err)
	}
}
