package grpcserver

import (
	"bytes"
	"context"
	"strings"
	"testing"
	"time"

	"github.com/notomate/notomate/internal/model"
)

func TestCollabNoteState(t *testing.T) {
	database, _, conn := setupRunnerTest(t)
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	if err := database.CreateWorkspace(model.Workspace{ID: "ws-1", Name: "ws"}); err != nil {
		t.Fatal(err)
	}
	if err := database.CreateNote(model.Note{ID: "n1", WorkspaceID: "ws-1", Title: "t", Content: "c", Visibility: "workspace", UpdatedAt: "before"}); err != nil {
		t.Fatal(err)
	}
	expect := func(state []byte, stale bool) {
		t.Helper()
		var resp GetNoteResponse
		if err := conn.Invoke(ctx, "/collab.CollabService/GetNote", &GetNoteRequest{ID: "n1", WithState: true}, &resp); err != nil {
			t.Fatal(err)
		}
		if !bytes.Equal(resp.State, state) || resp.StateStale != stale {
			t.Fatalf("got %d bytes, stale %v; want %d, %v", len(resp.State), resp.StateStale, len(state), stale)
		}
	}
	save := func(content string, state []byte, want bool) {
		t.Helper()
		var resp SaveNoteStateResponse
		if err := conn.Invoke(ctx, "/collab.CollabService/SaveNoteState",
			&SaveNoteStateRequest{ID: "n1", Title: "t", Content: content, State: state}, &resp); err != nil {
			t.Fatal(err)
		}
		if resp.Saved != want {
			t.Fatalf("saved = %v, want %v", resp.Saved, want)
		}
	}

	expect(nil, false)
	save("c", []byte{1, 0, 255}, true)
	save("c", []byte{2}, false)
	expect([]byte{1, 0, 255}, false)

	// Saving only the state is not an edit.
	note, err := database.FindNote(model.Note{ID: "n1"})
	if err != nil || note.UpdatedAt != "before" {
		t.Fatalf("note touched: %+v, %v", note, err)
	}
	if vs, _ := database.FindNoteVersions(model.NoteVersionFilter{NoteID: "n1"}); len(vs) != 0 {
		t.Fatalf("version created: %+v", vs)
	}

	// Over gRPC's default 4 MB limit.
	content, state := strings.Repeat("x", 5<<20), bytes.Repeat([]byte{7}, 5<<20)
	if err := conn.Invoke(ctx, "/collab.CollabService/UpdateNote",
		&UpdateNoteRequest{ID: "n1", Title: "t", Content: content, UpdatedAt: "after", State: state}, &UpdateNoteResponse{}); err != nil {
		t.Fatal(err)
	}
	st, err := database.FindNoteCollabState("n1")
	if err != nil || !bytes.Equal(st.State, state) || st.ContentHash != noteContentHash("t", content) {
		t.Fatalf("state not saved with the note: %v", err)
	}

	// A write from outside the room makes the state stale until it is folded in.
	note.Content = "api"
	if err := database.UpdateNote(note); err != nil {
		t.Fatal(err)
	}
	if err := database.SaveNoteCollabState(model.NoteCollabState{NoteID: "n1", State: []byte{3}, ContentHash: st.ContentHash}); err != nil {
		t.Fatal(err)
	}
	expect([]byte{3}, true)
	save("api", []byte{4}, true)
	expect([]byte{4}, false)

	err = conn.Invoke(ctx, "/collab.CollabService/SaveNoteState", &SaveNoteStateRequest{ID: "gone", State: []byte{1}}, &SaveNoteStateResponse{})
	if err == nil {
		t.Fatal("saved a state for a missing note")
	}
}
