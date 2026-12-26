package handler

import (
	"encoding/json"
	"strings"

	"github.com/notomate/notomate/internal/model"
)

// blankCandidates is how many of a user's newest notes reusableBlankNote looks at.
const blankCandidates = 20

// textNodes are the TipTap nodes that hold nothing but text. Any other node
// (image, table, divider, embed, ...) is content even without text.
var textNodes = map[string]bool{
	"doc": true, "paragraph": true, "heading": true, "text": true, "hardBreak": true,
	"bulletList": true, "orderedList": true, "listItem": true,
	"taskList": true, "taskItem": true, "blockquote": true,
}

type contentNode struct {
	Type    string        `json:"type"`
	Text    string        `json:"text"`
	Content []contentNode `json:"content"`
}

func (n contentNode) blank() bool {
	if !textNodes[n.Type] || strings.TrimSpace(n.Text) != "" {
		return false
	}
	for _, c := range n.Content {
		if !c.blank() {
			return false
		}
	}
	return true
}

// isBlank reports whether a note has no title and no content. Content that
// can't be read counts as content.
func isBlank(title, content string) bool {
	if strings.TrimSpace(title) != "" {
		return false
	}
	if content == "" {
		return true
	}
	var doc contentNode
	return json.Unmarshal([]byte(content), &doc) == nil && doc.blank()
}

// isDisposable reports whether nothing would be lost with the note: it is a
// blank private root note of the user that never held content worth a version,
// and nothing hangs on it. Shared notes are out, since someone else may be
// about to write in them, and sub-pages, since their parent links to them.
func (h Handler) isDisposable(n model.Note, userID string) (bool, error) {
	if n.CreatedBy != userID || n.Visibility != "private" || n.ParentID != "" || n.Pinned || n.ArchivedAt != nil || !isBlank(n.Title, n.Content) {
		return false, nil
	}
	children, err := h.db.FindNotes(model.NoteFilter{WorkspaceID: n.WorkspaceID, UserID: userID, ParentID: n.ID, Archived: model.ArchivedInclude, PageNumber: 1, PageSize: 1})
	if err != nil || len(children) > 0 {
		return false, err
	}
	comments, err := h.db.CountNoteComments([]string{n.ID})
	if err != nil || comments[n.ID] > 0 {
		return false, err
	}
	views, err := h.db.FindViews(model.ViewFilter{WorkspaceID: n.WorkspaceID, NoteID: n.ID, PageNumber: 1, PageSize: 1})
	if err != nil || len(views) > 0 {
		return false, err
	}
	// A note emptied by its owner still has its past in the history.
	versions, err := h.db.FindNoteVersions(model.NoteVersionFilter{NoteID: n.ID})
	if err != nil {
		return false, err
	}
	for _, v := range versions {
		full, err := h.db.FindNoteVersion(v.ID)
		if err != nil || !isBlank(full.Title, full.Content) {
			return false, err
		}
	}
	return true, nil
}

// reusableBlankNote finds a blank note the user left behind, e.g. by closing the tab.
func (h Handler) reusableBlankNote(workspaceID, userID string) (*model.Note, error) {
	notes, err := h.db.FindNotes(model.NoteFilter{
		WorkspaceID: workspaceID, UserID: userID, CreatedBy: userID, ParentID: "null",
		PageNumber: 1, PageSize: blankCandidates,
	})
	if err != nil {
		return nil, err
	}
	for i := range notes {
		ok, err := h.isDisposable(notes[i], userID)
		if err != nil {
			return nil, err
		}
		if ok {
			return &notes[i], nil
		}
	}
	return nil, nil
}
