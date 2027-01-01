// Package dbtest is the test suite every database driver must pass.
package dbtest

import (
	"testing"

	"github.com/notomate/notomate/internal/db"
)

// Run runs the suite, calling newDB for a freshly migrated, empty database
// for each test.
func Run(t *testing.T, newDB func(t *testing.T) db.DB) {
	for _, tc := range []struct {
		name string
		run  func(t *testing.T, s db.DB)
	}{
		{"Dialects", Dialects},
		{"FindFilesMissingDimensions", FindFilesMissingDimensions},
		{"FindNotes", FindNotes},
		{"HomeViews", HomeViews},
		{"NoteCollabStates", NoteCollabStates},
		{"NoteScopes", NoteScopes},
		{"NoteVersions", NoteVersions},
		{"RunnersAndSettings", RunnersAndSettings},
		{"SearchIndex", SearchIndex},
		{"SearchWorkspaces", SearchWorkspaces},
		{"Trash", Trash},
		{"UserIdentities", UserIdentities},
		{"VideoStates", VideoStates},
		{"ViewNotes", ViewNotes},
		{"WorkflowRoundTrip", WorkflowRoundTrip},
		{"WorkflowRuns", WorkflowRuns},
	} {
		t.Run(tc.name, func(t *testing.T) { tc.run(t, newDB(t)) })
	}
}
