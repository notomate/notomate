package sqlitedb

import (
	"testing"

	"github.com/notomate/notomate/internal/db/dbtest"
)

func TestNoteVersions(t *testing.T) {
	dbtest.NoteVersions(t, newTestDB(t))
}
