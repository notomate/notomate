package sqlitedb

import (
	"testing"

	"github.com/notomate/notomate/internal/db/dbtest"
)

func TestHomeViews(t *testing.T) {
	dbtest.HomeViews(t, newTestDB(t))
}
