package postgresdb

import (
	"testing"

	"github.com/notomate/notomate/internal/db/dbtest"
)

func TestNoteCollabStates(t *testing.T) {
	dbtest.NoteCollabStates(t, newSearchTestDB(t))
}
