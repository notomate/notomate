package dbtest

import (
	"testing"

	"github.com/notomate/notomate/internal/db"
	"github.com/notomate/notomate/internal/model"
)

func FindFilesMissingDimensions(t *testing.T, s db.DB) {
	if err := s.CreateWorkspace(model.Workspace{ID: "ws", Name: "ws"}); err != nil {
		t.Fatal(err)
	}
	ten := 10
	for _, f := range []model.File{
		{ID: "1", Name: "a.JPG", Ext: ".JPG"},
		{ID: "2", Name: "b.txt", Ext: ".txt"},
		{ID: "3", Name: "c.png", Ext: ".png", Width: &ten, Height: &ten},
		{ID: "4", Name: "d.webp", Ext: ".webp"},
	} {
		f.WorkspaceID = "ws"
		if err := s.CreateFile(f); err != nil {
			t.Fatal(err)
		}
	}
	exts := []string{".jpg", ".png", ".webp"}

	files, err := s.FindFilesMissingDimensions("", exts, 1)
	if err != nil || len(files) != 1 || files[0].ID != "1" {
		t.Fatalf("first page: %+v err %v", files, err)
	}
	if err := s.UpdateFileDimensions("1", 0, 0); err != nil {
		t.Fatal(err)
	}
	files, err = s.FindFilesMissingDimensions("", exts, 10)
	if err != nil || len(files) != 1 || files[0].ID != "4" {
		t.Fatalf("after update: %+v err %v", files, err)
	}
	got, err := s.FindFileByID("1")
	if err != nil || got.Width == nil || *got.Width != 0 {
		t.Fatalf("expected 0 width recorded, got %+v err %v", got, err)
	}
}

func VideoStates(t *testing.T, s db.DB) {
	if err := s.CreateWorkspace(model.Workspace{ID: "ws", Name: "ws"}); err != nil {
		t.Fatal(err)
	}
	for _, f := range []model.File{
		{ID: "1", Name: "old.MOV", Ext: ".MOV", CreatedAt: "2026-01-01T00:00:00Z"},
		{ID: "2", Name: "b.txt", Ext: ".txt", CreatedAt: "2026-01-02T00:00:00Z"},
		{ID: "3", Name: "new.mp4", Ext: ".mp4", CreatedAt: "2026-01-03T00:00:00Z", VideoState: model.VideoStatePending},
	} {
		f.WorkspaceID, f.UpdatedAt = "ws", f.CreatedAt
		if err := s.CreateFile(f); err != nil {
			t.Fatal(err)
		}
	}
	pending := func(want ...string) {
		t.Helper()
		files, err := s.FindPendingVideos(2, 10)
		if err != nil || len(files) != len(want) {
			t.Fatalf("pending: %+v err %v, want %v", files, err, want)
		}
		for i, id := range want {
			if files[i].ID != id {
				t.Fatalf("pending: %+v, want %v", files, want)
			}
		}
	}
	pending("3")
	if n, err := s.QueueVideos([]string{".mp4", ".mov"}); err != nil || n != 1 {
		t.Fatalf("queued %d err %v", n, err)
	}
	pending("1", "3")
	if err := s.UpdateVideoState("1", model.VideoStatePending, 2); err != nil {
		t.Fatal(err)
	}
	pending("3")
	if err := s.UpdateVideoState("1", model.VideoStatePending, 0); err != nil {
		t.Fatal(err)
	}
	if err := s.UpdateVideoState("3", model.VideoStateReady, 1); err != nil {
		t.Fatal(err)
	}
	pending("1")
	f, err := s.FindFileByName("ws", "new.mp4")
	if err != nil || f.ID != "3" || f.VideoState != model.VideoStateReady {
		t.Fatalf("by name: %+v err %v", f, err)
	}
	if _, err := s.FindFileByName("other", "new.mp4"); err == nil {
		t.Fatal("found a file of another workspace")
	}
}
