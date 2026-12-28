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
