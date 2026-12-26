package dbtest

import (
	"testing"

	"github.com/notomate/notomate/internal/db"
	"github.com/notomate/notomate/internal/model"
)

// HomeViews exercises the home_views repository on a freshly migrated, empty
// database.
func HomeViews(t *testing.T, s db.DB) {
	for _, id := range []string{"u1", "u2"} {
		if err := s.CreateUser(model.User{ID: id, Name: id, Email: id + "@example.com"}); err != nil {
			t.Fatal(err)
		}
	}
	replace := func(userID string, views ...model.HomeView) {
		t.Helper()
		if err := s.ReplaceHomeViews(userID, views); err != nil {
			t.Fatal(err)
		}
	}
	expect := func(userID string, want ...model.HomeView) {
		t.Helper()
		got, err := s.FindHomeViews(userID)
		if err != nil || len(got) != len(want) {
			t.Fatalf("views of %s = %+v, %v; want %+v", userID, got, err, want)
		}
		for i, v := range got {
			if v.ID != want[i].ID || v.Name != want[i].Name || v.Filters != want[i].Filters {
				t.Fatalf("view %d of %s = %+v; want %+v", i, userID, v, want[i])
			}
		}
	}

	pinned := model.HomeView{ID: "view-2", Name: "Pinned", Filters: "pinned=1"}
	work := model.HomeView{ID: "view-1", Name: "工作 🗂", Filters: "tag=a&tag=b"}

	expect("u1")
	// Ids are only unique per user.
	replace("u1", pinned, work)
	replace("u2", pinned)
	expect("u1", pinned, work)

	pinned.Name = "Starred"
	replace("u1", work, pinned)
	expect("u1", work, pinned)
	expect("u2", model.HomeView{ID: "view-2", Name: "Pinned", Filters: "pinned=1"})

	replace("u1")
	expect("u1")
}
