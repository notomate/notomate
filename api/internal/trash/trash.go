// Package trash deletes notes for good: those their creator removes from the
// trash, and those that have been in it for TRASH_RETENTION_DAYS.
package trash

import (
	"log"
	"time"

	"github.com/notomate/notomate/internal/config"
	"github.com/notomate/notomate/internal/db"
	"github.com/notomate/notomate/internal/model"
	"github.com/notomate/notomate/internal/notefile"
	"github.com/notomate/notomate/internal/noteversion"
	"github.com/notomate/notomate/internal/search"
)

const purgeBatch = 100

// RetentionDays is how long a note stays in the trash; 0 keeps it until its
// creator deletes it.
func RetentionDays() int {
	return max(config.C.GetInt(config.TRASH_RETENTION_DAYS), 0)
}

// Purge deletes a note and everything kept about it.
func Purge(database db.DB, noteID string) error {
	if err := database.DeleteNote(model.Note{ID: noteID}); err != nil {
		return err
	}
	notefile.RemoveNote(database, noteID)
	noteversion.RemoveNote(database, noteID)
	if err := database.DeleteNoteCollabState(noteID); err != nil {
		log.Printf("[trash] delete collab state of note %s: %v", noteID, err)
	}
	search.Remove(database, noteID)
	return nil
}

// PurgeExpired deletes the notes moved to the trash before cutoff.
func PurgeExpired(database db.DB, cutoff time.Time) (int, error) {
	purged := 0
	for {
		notes, err := database.FindTrashedNotes(model.TrashFilter{
			DeletedBefore: cutoff.UTC().Format(time.RFC3339),
			Limit:         purgeBatch,
		})
		if err != nil {
			return purged, err
		}
		for _, n := range notes {
			if err := Purge(database, n.ID); err != nil {
				return purged, err
			}
			purged++
		}
		if len(notes) < purgeBatch {
			return purged, nil
		}
	}
}

// Start purges expired notes now and then every hour.
func Start(database db.DB) {
	days := RetentionDays()
	if days == 0 {
		return
	}
	go func() {
		for {
			n, err := PurgeExpired(database, time.Now().AddDate(0, 0, -days))
			if err != nil {
				log.Printf("[trash] purge expired notes: %v", err)
			}
			if n > 0 {
				log.Printf("[trash] deleted %d notes after %d days in the trash", n, days)
			}
			time.Sleep(time.Hour)
		}
	}()
}
