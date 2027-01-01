package db

import (
	"context"

	"github.com/notomate/notomate/internal/model"
)

type DB interface {
	Uow
	UserRepository
	UserIdentityRepository
	NoteRepository
	NoteVersionRepository
	NoteCollabStateRepository
	CommentRepository
	ChannelRepository
	MessageRepository
	FileRepository
	NoteFileRepository
	SearchRepository
	WorkspaceRepository
	WorkspaceUserRepository
	ViewRepository
	ViewObjectRepository
	APIKeyRepository
	OAuthRepository
	WorkflowRepository
	WorkflowRunRepository
	WorkflowVarRepository
	WorkflowSecretRepository
	WorkflowFileRepository
	RunnerRepository
	SettingRepository
	HomeViewRepository
	WorkspaceIntegrationRepository
	GoogleMapsCacheRepository
	ActionSourceRepository
}
type Uow interface {
	Begin(ctx context.Context) (DB, error)
	Commit() error
	Rollback() error
}
type UserRepository interface {
	CreateUser(u model.User) error
	FindUsers(f model.UserFilter) ([]model.User, error)
	FindUserByID(id string) (model.User, error)
	UpdateUser(u model.User) error
	UpdateUserWithDisabled(u model.User) error
	UpdateUserAvatar(u model.User) error
	DeleteUser(id string) error
}

// UserIdentityRepository stores the accounts at other services that sign users in.
type UserIdentityRepository interface {
	CreateUserIdentity(i model.UserIdentity) error
	FindUserIdentity(issuer, subject string) (model.UserIdentity, error)
	// FindUserIdentities returns the user's identities, oldest first.
	FindUserIdentities(userID string) ([]model.UserIdentity, error)
	DeleteUserIdentity(id string) error
}
type HomeViewRepository interface {
	// FindHomeViews returns the user's views in order.
	FindHomeViews(userID string) ([]model.HomeView, error)
	// ReplaceHomeViews sets the user's views, in the order given.
	ReplaceHomeViews(userID string, views []model.HomeView) error
}
type NoteRepository interface {
	CreateNote(n model.Note) error
	UpdateNote(n model.Note) error
	// SetNoteArchivedAt archives the note, or restores it with nil, and
	// changes nothing else.
	SetNoteArchivedAt(id string, archivedAt *string) error
	// SetNoteDeletedAt moves the note to the trash, or restores it with nil,
	// and changes nothing else.
	SetNoteDeletedAt(id string, deletedAt *string) error
	// FindTrashedNotes lists notes in the trash, last deleted first. Every
	// other query leaves them out, unless it says otherwise.
	FindTrashedNotes(f model.TrashFilter) ([]model.Note, error)
	// DeleteNote deletes the note for good; see trash.Purge.
	DeleteNote(n model.Note) error
	FindNote(n model.Note) (model.Note, error)
	FindNotes(f model.NoteFilter) ([]model.Note, error)
	// CountNotes counts the notes, archived ones aside.
	CountNotes(scope model.NoteScope) (int64, error)
	// GetNoteCountsByDate counts the notes created on each local date from startDate.
	GetNoteCountsByDate(scope model.NoteScope, startDate string, timezoneOffsetMinutes int) (map[string]int, error)
}

// NoteVersionRepository stores past states of notes; see internal/noteversion.
type NoteVersionRepository interface {
	CreateNoteVersion(v model.NoteVersion) error
	FindNoteVersion(id string) (model.NoteVersion, error)
	FindLatestNoteVersion(noteID string) (model.NoteVersion, error)
	// FindNoteVersions lists newest first and leaves Content empty.
	FindNoteVersions(f model.NoteVersionFilter) ([]model.NoteVersion, error)
	DeleteNoteVersionsByNote(noteID string) error
}

// NoteCollabStateRepository stores the Yjs document of each note's collab room.
type NoteCollabStateRepository interface {
	FindNoteCollabState(noteID string) (model.NoteCollabState, error)
	SaveNoteCollabState(st model.NoteCollabState) error
	// ClaimNoteCollabState saves st unless the note already has a state with
	// the same ContentHash, and reports whether it did.
	ClaimNoteCollabState(st model.NoteCollabState) (bool, error)
	DeleteNoteCollabState(noteID string) error
}

// SearchRepository keeps the structured search index (note_search,
// note_tags, note_locations, note_events, ...) and the notes.search_indexed_at marker.
type SearchRepository interface {
	FindNotesToIndex(limit int) ([]string, error)
	CountUnindexedNotes(workspaceID string) (int64, error)
	ClaimNoteForIndexing(noteID string) (bool, error)
	ResetSearchClaims() error
	MarkNoteUnindexed(noteID string) error
	ReplaceNoteSearchIndex(workspaceID, noteID string, idx model.NoteSearchIndex, indexedAt string) (bool, error)
	DeleteNoteSearchIndex(noteID string) error
	DeleteOrphanSearchIndex() (int64, error)
	SearchNotes(f model.SearchFilter) ([]model.Note, error)
	FindNoteTags(noteIDs []string) ([]model.NoteTag, error)
	FindNoteLocations(noteIDs []string) ([]model.NoteLocation, error)
	FindNoteEvents(noteIDs []string) ([]model.NoteEvent, error)
	FindViewNotes(workspaceID, userID string, viewIDs []string) ([]model.ViewNote, error)
	FindTags(scope model.NoteScope, prefix string, limit int) ([]model.TagCount, error)
	CountBlocks(scope model.NoteScope) ([]model.BlockCount, error)
	CountTasks(scope model.NoteScope) (model.TaskCount, error)
}
type CommentRepository interface {
	CreateComment(c model.Comment) error
	UpdateComment(c model.Comment) error
	DeleteComment(c model.Comment) error
	FindComment(c model.Comment) (model.Comment, error)
	FindComments(f model.CommentFilter) ([]model.Comment, error)
	CountNoteComments(noteIDs []string) (map[string]int64, error)
}
type ChannelRepository interface {
	CreateChannel(c model.Channel) error
	UpdateChannel(c model.Channel) error
	DeleteChannel(c model.Channel) error
	FindChannel(c model.Channel) (model.Channel, error)
	FindChannels(f model.ChannelFilter) ([]model.Channel, error)
}
type MessageRepository interface {
	CreateMessage(m model.Message) error
	UpdateMessage(m model.Message) error
	DeleteMessage(m model.Message) error
	FindMessage(m model.Message) (model.Message, error)
	FindMessages(f model.MessageFilter) ([]model.Message, error)
}

// NoteFileRepository tracks which notes (and their comments) use which
// workspace files; see internal/notefile.
type NoteFileRepository interface {
	// ReplaceNoteFiles sets the files used by a note's content (commentID "")
	// or by one of its comments.
	ReplaceNoteFiles(workspaceID, noteID, commentID string, fileNames []string) error
	DeleteNoteFiles(noteID string) error
	DeleteCommentFiles(commentID string) error
	// FindNotesUsingFile returns the notes using a file, in their content or
	// in a comment that still exists, including notes in the trash.
	FindNotesUsingFile(workspaceID, fileName string) ([]model.Note, error)
	// IsFileInPublicNote reports whether a public note uses the file.
	IsFileInPublicNote(workspaceID, fileName string) (bool, error)
	// FindNotesAfter pages through every note by ID, including the trash.
	FindNotesAfter(afterID string, limit int) ([]model.Note, error)
	FindCommentsAfter(afterID string, limit int) ([]model.Comment, error)
	IsBackfillDone(name string) (bool, error)
	MarkBackfillDone(name string) error
}

type FileRepository interface {
	CreateFile(u model.File) error
	FindFiles(f model.FileFilter) ([]model.File, error)
	FindFileByID(id string) (model.File, error)
	UpdateFile(f model.File) error
	DeleteFile(f model.FileFilter) error
	FindFilesMissingDimensions(afterID string, exts []string, limit int) ([]model.File, error)
	UpdateFileDimensions(id string, width, height int) error
	FindFileByName(workspaceID, name string) (model.File, error)
	// FindPendingVideos returns the oldest videos waiting for a smaller copy
	// that were started fewer than maxAttempts times.
	FindPendingVideos(maxAttempts, limit int) ([]model.File, error)
	UpdateVideoState(id, state string, attempts int) error
	// QueueVideos marks videos without a state as pending.
	QueueVideos(exts []string) (int, error)
}
type WorkspaceRepository interface {
	FindWorkspaces(f model.WorkspaceFilter) ([]model.Workspace, error)
	FindWorkspaceByID(id string) (model.Workspace, error)
	UpdateWorkspace(w model.Workspace) error
	CreateWorkspace(w model.Workspace) error
	DeleteWorkspace(id string) error
}
type WorkspaceUserRepository interface {
	FindWorkspaceUsers(f model.WorkspaceUserFilter) ([]model.WorkspaceUser, error)
	CreateWorkspaceUser(w model.WorkspaceUser) error
	UpdateWorkspaceUser(w model.WorkspaceUser) error
	DeleteWorkspaceUser(w model.WorkspaceUser) error
}
type ViewRepository interface {
	CreateView(v model.View) error
	UpdateView(v model.View) error
	DeleteView(v model.View) error
	FindView(v model.View) (model.View, error)
	FindViews(f model.ViewFilter) ([]model.View, error)
}
type ViewObjectRepository interface {
	CreateViewObject(v model.ViewObject) error
	UpdateViewObject(v model.ViewObject) error
	DeleteViewObject(v model.ViewObject) error
	FindViewObject(v model.ViewObject) (model.ViewObject, error)
	FindViewObjects(f model.ViewObjectFilter) ([]model.ViewObject, error)
}
type OAuthRepository interface {
	CreateOAuthClient(c model.OAuthClient) error
	FindOAuthClient(id string) (model.OAuthClient, error)
	DeleteUnusedOAuthClients(createdBefore string) error
	CreateOAuthCode(c model.OAuthCode) error
	// ConsumeOAuthCode returns the code and deletes it; only one caller can win.
	ConsumeOAuthCode(codeHash string) (model.OAuthCode, error)
	DeleteExpiredOAuthData(now string) error
	CreateOAuthGrant(g model.OAuthGrant) error
	FindOAuthGrantByID(id string) (model.OAuthGrant, error)
	FindOAuthGrantByRefreshHash(hash string) (model.OAuthGrant, error)
	FindOAuthGrantByPrevRefreshHash(hash string) (model.OAuthGrant, error)
	FindOAuthGrantsByUser(userID string) ([]model.OAuthGrant, error)
	// RotateOAuthGrant swaps the refresh token, reporting false if oldHash is no longer current.
	RotateOAuthGrant(id, oldHash, newHash, lastUsedAt, expiresAt string) (bool, error)
	// DeleteOAuthGrant removes the grant and its access tokens.
	DeleteOAuthGrant(id string) error
}

type APIKeyRepository interface {
	CreateAPIKey(k model.APIKey) error
	FindAPIKeys(f model.APIKeyFilter) ([]model.APIKey, error)
	FindAPIKeyByID(id string) (model.APIKey, error)
	FindAPIKeyByPrefix(prefix string) (model.APIKey, error)
	UpdateAPIKey(k model.APIKey) error
	DeleteAPIKey(id string) error
}
type WorkflowRepository interface {
	CreateWorkflow(w model.Workflow) error
	FindWorkflow(w model.Workflow) (model.Workflow, error)
	FindWorkflows(f model.WorkflowFilter) ([]model.Workflow, error)
	UpdateWorkflow(w model.Workflow) error
	UpdateWorkflowEnabled(id string, enabled bool, updatedAt, updatedBy string) error
	DeleteWorkflow(id string) error
}
type WorkflowRunRepository interface {
	CreateWorkflowRun(r model.WorkflowRun) error
	FindWorkflowRun(r model.WorkflowRun) (model.WorkflowRun, error)
	FindWorkflowRuns(f model.WorkflowRunFilter) ([]model.WorkflowRun, error)
	UpdateWorkflowRunStatus(id string, status string, startedAt, finishedAt string) error
	NextWorkflowRunNumber(workflowID string) (int, error)
	DeleteWorkflowRunsBefore(createdBefore string) error

	CreateWorkflowJob(j model.WorkflowJob) error
	FindWorkflowJob(j model.WorkflowJob) (model.WorkflowJob, error)
	FindWorkflowJobs(f model.WorkflowJobFilter) ([]model.WorkflowJob, error)
	UpdateWorkflowJobStatus(id string, status string, startedAt, finishedAt string) error
	ClaimQueuedWorkflowJob(runnerID string, labels []string) (model.WorkflowJob, error)

	AppendWorkflowJobLogs(jobID string, startLine int, lines []string, createdAt string) error
	FindWorkflowJobLogs(jobID string, afterLine int, limit int) ([]model.WorkflowJobLog, error)
	CountWorkflowJobLogs(jobID string) (int, error)
}
type WorkflowVarRepository interface {
	CreateWorkflowVar(v model.WorkflowVar) error
	FindWorkflowVars(workspaceID string) ([]model.WorkflowVar, error)
	UpdateWorkflowVar(workspaceID, key, value, updatedAt, updatedBy string) error
	DeleteWorkflowVar(workspaceID, key string) error
}
type WorkflowSecretRepository interface {
	CreateWorkflowSecret(s model.WorkflowSecret) error
	FindWorkflowSecrets(workspaceID string) ([]model.WorkflowSecret, error)
	UpdateWorkflowSecret(workspaceID, key, valueEncrypted, updatedAt, updatedBy string) error
	DeleteWorkflowSecret(workspaceID, key string) error
}
type WorkflowFileRepository interface {
	CreateWorkflowFile(f model.WorkflowFile) error
	FindWorkflowFiles(workspaceID string) ([]model.WorkflowFile, error)
	FindWorkflowFileByID(f model.WorkflowFileFilter) (model.WorkflowFile, error)
	FindWorkflowFileByPath(workspaceID, path string) (model.WorkflowFile, error)
	DeleteWorkflowFile(f model.WorkflowFileFilter) error
}
type RunnerRepository interface {
	CreateRunner(r model.Runner) error
	FindRunners(f model.RunnerFilter) ([]model.Runner, error)
	FindRunnerByTokenHash(tokenHash string) (model.Runner, error)
	UpdateRunnerStatus(id string, status string, lastOnlineAt string) error
	DeleteRunner(id string) error
}
type SettingRepository interface {
	FindSetting(key string) (model.Setting, error)
	UpsertSetting(s model.Setting) error
}
type WorkspaceIntegrationRepository interface {
	FindWorkspaceIntegration(workspaceID, provider string) (model.WorkspaceIntegration, error)
	UpsertWorkspaceIntegration(i model.WorkspaceIntegration) error
	DeleteWorkspaceIntegration(workspaceID, provider string) error
}
type GoogleMapsCacheRepository interface {
	// FindGoogleMapsCache returns the entry only if it has not expired at now.
	FindGoogleMapsCache(cacheKey, now string) (model.GoogleMapsCache, error)
	UpsertGoogleMapsCache(c model.GoogleMapsCache) error
	HasGoogleMapsCacheRef(workspaceID, kind, ref string) (bool, error)
	FindGoogleMapsCacheEntries(f model.GoogleMapsCacheFilter) ([]model.GoogleMapsCache, error)
	DeleteGoogleMapsCacheEntries(f model.GoogleMapsCacheFilter) error
}
type ActionSourceRepository interface {
	CreateActionSource(s model.ActionSource) error
	FindActionSource(workspaceID, id string) (model.ActionSource, error)
	FindActionSources(workspaceID string) ([]model.ActionSource, error)
	UpdateActionSourceSync(s model.ActionSource) error
	DeleteActionSource(workspaceID, id string) error
	// ReplaceSourceActions swaps every action of a source for the given set
	// in one transaction, so readers never see a half-synced source.
	ReplaceSourceActions(sourceID string, actions []model.MarketplaceAction) error
	FindMarketplaceActions(workspaceID string) ([]model.MarketplaceAction, error)
}
