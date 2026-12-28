package grpcserver

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"log"
	"net"
	"strings"
	"time"

	"google.golang.org/grpc"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
	"gorm.io/gorm"

	"github.com/notomate/notomate/internal/api/auth"
	"github.com/notomate/notomate/internal/db"
	"github.com/notomate/notomate/internal/model"
	"github.com/notomate/notomate/internal/notefile"
	"github.com/notomate/notomate/internal/noteversion"
	"github.com/notomate/notomate/internal/storage"
	"github.com/notomate/notomate/internal/util"
	"github.com/notomate/notomate/internal/workflow"
)

// ---------- Request / Response types (JSON-serialized) ----------

type GetUserRequest struct {
	ID string `json:"id"`
}
type GetUserResponse struct {
	Found    bool   `json:"found"`
	ID       string `json:"id"`
	Name     string `json:"name"`
	Disabled bool   `json:"disabled"`
	// SessionStamp must match the one in the user's session cookie.
	SessionStamp string `json:"session_stamp"`
}

type ValidateAPIKeyRequest struct {
	Key string `json:"key"`
}
type ValidateAPIKeyResponse struct {
	Valid    bool   `json:"valid"`
	UserID   string `json:"user_id"`
	UserName string `json:"user_name"`
	Disabled bool   `json:"disabled"`
	Scope    string `json:"scope"`
}

type IsWorkspaceMemberRequest struct {
	UserID      string `json:"user_id"`
	WorkspaceID string `json:"workspace_id"`
}
type IsWorkspaceMemberResponse struct {
	IsMember bool `json:"is_member"`
}

type GetNoteRequest struct {
	ID string `json:"id"`
	// WithState also returns the room's saved Yjs document.
	WithState bool `json:"with_state"`
}
type GetNoteResponse struct {
	Found       bool   `json:"found"`
	ID          string `json:"id"`
	Title       string `json:"title"`
	Content     string `json:"content"`
	Visibility  string `json:"visibility"`
	WorkspaceID string `json:"workspace_id"`
	CreatedBy   string `json:"created_by"`
	// State is empty when none was saved yet. StateStale means the note was
	// written outside the room since.
	State      []byte `json:"state,omitempty"`
	StateStale bool   `json:"state_stale,omitempty"`
}

type GetViewRequest struct {
	ID string `json:"id"`
}
type GetViewResponse struct {
	Found       bool   `json:"found"`
	ID          string `json:"id"`
	Data        string `json:"data"`
	Visibility  string `json:"visibility"`
	WorkspaceID string `json:"workspace_id"`
	CreatedBy   string `json:"created_by"`
}

type UpdateNoteRequest struct {
	ID        string `json:"id"`
	Title     string `json:"title"`
	Content   string `json:"content"`
	UpdatedAt string `json:"updated_at"`
	UpdatedBy string `json:"updated_by"`
	// State is the room's Yjs document holding this title and content.
	State []byte `json:"state"`
}
type UpdateNoteResponse struct{}

// SaveNoteState stores a room's Yjs document without touching the note, for
// rooms that were opened but not edited. Title and Content are the note's as
// the room read them. Saved is false when the note already has a state for
// them: the caller must load that one instead of using its own.
type SaveNoteStateRequest struct {
	ID      string `json:"id"`
	Title   string `json:"title"`
	Content string `json:"content"`
	State   []byte `json:"state"`
}
type SaveNoteStateResponse struct {
	Saved bool `json:"saved"`
}

type UpdateViewDataRequest struct {
	ID        string `json:"id"`
	Data      string `json:"data"`
	UpdatedAt string `json:"updated_at"`
}
type UpdateViewDataResponse struct{}

// View objects (whiteboard text/edges/notes, calendar slots, map markers, ...).
// The collab server persists a whiteboard's Y.Doc "view-objects" map through
// these RPCs, so they must stay in sync with collab/src/grpc/client.js.

type ViewObjectData struct {
	ID        string `json:"id"`
	ViewID    string `json:"view_id"`
	Name      string `json:"name"`
	Type      string `json:"type"`
	Data      string `json:"data"`
	CreatedAt string `json:"created_at"`
	CreatedBy string `json:"created_by"`
	UpdatedAt string `json:"updated_at"`
	UpdatedBy string `json:"updated_by"`
}

type GetViewObjectsRequest struct {
	ViewID string `json:"view_id"`
}
type GetViewObjectsResponse struct {
	Objects []ViewObjectData `json:"objects"`
}

type CreateViewObjectRequest struct {
	Object ViewObjectData `json:"object"`
}
type CreateViewObjectResponse struct{}

type UpdateViewObjectRequest struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	Type      string `json:"type"`
	Data      string `json:"data"`
	UpdatedBy string `json:"updated_by"`
	UpdatedAt string `json:"updated_at"`
}
type UpdateViewObjectResponse struct{}

type DeleteViewObjectRequest struct {
	ID string `json:"id"`
}
type DeleteViewObjectResponse struct{}

// ---------- Service interface ----------

type CollabServiceServer interface {
	GetUser(ctx context.Context, req *GetUserRequest) (*GetUserResponse, error)
	ValidateAPIKey(ctx context.Context, req *ValidateAPIKeyRequest) (*ValidateAPIKeyResponse, error)
	IsWorkspaceMember(ctx context.Context, req *IsWorkspaceMemberRequest) (*IsWorkspaceMemberResponse, error)
	GetNote(ctx context.Context, req *GetNoteRequest) (*GetNoteResponse, error)
	GetView(ctx context.Context, req *GetViewRequest) (*GetViewResponse, error)
	UpdateNote(ctx context.Context, req *UpdateNoteRequest) (*UpdateNoteResponse, error)
	SaveNoteState(ctx context.Context, req *SaveNoteStateRequest) (*SaveNoteStateResponse, error)
	UpdateViewData(ctx context.Context, req *UpdateViewDataRequest) (*UpdateViewDataResponse, error)
	GetViewObjects(ctx context.Context, req *GetViewObjectsRequest) (*GetViewObjectsResponse, error)
	CreateViewObject(ctx context.Context, req *CreateViewObjectRequest) (*CreateViewObjectResponse, error)
	UpdateViewObject(ctx context.Context, req *UpdateViewObjectRequest) (*UpdateViewObjectResponse, error)
	DeleteViewObject(ctx context.Context, req *DeleteViewObjectRequest) (*DeleteViewObjectResponse, error)
}

// ---------- Unary handler wrappers ----------

func makeHandler[Req any](fullMethod string, impl func(context.Context, *Req) (interface{}, error)) grpc.MethodDesc {
	name := fullMethod[strings.LastIndex(fullMethod, "/")+1:]
	return grpc.MethodDesc{
		MethodName: name,
		Handler: func(srv interface{}, ctx context.Context, dec func(interface{}) error, interceptor grpc.UnaryServerInterceptor) (interface{}, error) {
			in := new(Req)
			if err := dec(in); err != nil {
				return nil, err
			}
			if interceptor == nil {
				return impl(ctx, in)
			}
			info := &grpc.UnaryServerInfo{Server: srv, FullMethod: fullMethod}
			handler := func(ctx context.Context, req interface{}) (interface{}, error) {
				return impl(ctx, req.(*Req))
			}
			return interceptor(ctx, in, info, handler)
		},
	}
}

// ---------- Service descriptor ----------

func registerCollabServiceServer(s *grpc.Server, srv CollabServiceServer) {
	desc := grpc.ServiceDesc{
		ServiceName: "collab.CollabService",
		HandlerType: (*CollabServiceServer)(nil),
		Methods: []grpc.MethodDesc{
			makeHandler("/collab.CollabService/GetUser", func(ctx context.Context, req *GetUserRequest) (interface{}, error) {
				return srv.GetUser(ctx, req)
			}),
			makeHandler("/collab.CollabService/ValidateAPIKey", func(ctx context.Context, req *ValidateAPIKeyRequest) (interface{}, error) {
				return srv.ValidateAPIKey(ctx, req)
			}),
			makeHandler("/collab.CollabService/IsWorkspaceMember", func(ctx context.Context, req *IsWorkspaceMemberRequest) (interface{}, error) {
				return srv.IsWorkspaceMember(ctx, req)
			}),
			makeHandler("/collab.CollabService/GetNote", func(ctx context.Context, req *GetNoteRequest) (interface{}, error) {
				return srv.GetNote(ctx, req)
			}),
			makeHandler("/collab.CollabService/GetView", func(ctx context.Context, req *GetViewRequest) (interface{}, error) {
				return srv.GetView(ctx, req)
			}),
			makeHandler("/collab.CollabService/UpdateNote", func(ctx context.Context, req *UpdateNoteRequest) (interface{}, error) {
				return srv.UpdateNote(ctx, req)
			}),
			makeHandler("/collab.CollabService/SaveNoteState", func(ctx context.Context, req *SaveNoteStateRequest) (interface{}, error) {
				return srv.SaveNoteState(ctx, req)
			}),
			makeHandler("/collab.CollabService/UpdateViewData", func(ctx context.Context, req *UpdateViewDataRequest) (interface{}, error) {
				return srv.UpdateViewData(ctx, req)
			}),
			makeHandler("/collab.CollabService/GetViewObjects", func(ctx context.Context, req *GetViewObjectsRequest) (interface{}, error) {
				return srv.GetViewObjects(ctx, req)
			}),
			makeHandler("/collab.CollabService/CreateViewObject", func(ctx context.Context, req *CreateViewObjectRequest) (interface{}, error) {
				return srv.CreateViewObject(ctx, req)
			}),
			makeHandler("/collab.CollabService/UpdateViewObject", func(ctx context.Context, req *UpdateViewObjectRequest) (interface{}, error) {
				return srv.UpdateViewObject(ctx, req)
			}),
			makeHandler("/collab.CollabService/DeleteViewObject", func(ctx context.Context, req *DeleteViewObjectRequest) (interface{}, error) {
				return srv.DeleteViewObject(ctx, req)
			}),
		},
		Streams:  []grpc.StreamDesc{},
		Metadata: "collab.proto",
	}
	s.RegisterService(&desc, srv)
}

// ---------- Implementation ----------

type collabServer struct {
	db     db.DB
	engine *workflow.Engine
}

// doGetUser/doValidateAPIKey/doIsWorkspaceMember hold the shared auth-lookup
// logic used by both CollabService and MessagingService — each service
// keeps its own thin wrapper methods (independent client protocols) but
// delegates to the same implementation to avoid duplicating the bcrypt/
// prefix-lookup logic.
func doGetUser(database db.DB, req *GetUserRequest) (*GetUserResponse, error) {
	user, err := database.FindUserByID(req.ID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return &GetUserResponse{Found: false}, nil
		}
		return nil, status.Errorf(codes.Internal, "find user: %v", err)
	}
	return &GetUserResponse{
		Found:    true,
		ID:       user.ID,
		Name:     user.Name,
		Disabled: user.Disabled,
		// Collab and messaging check session cookies themselves.
		SessionStamp: auth.SessionStamp(user),
	}, nil
}

func doValidateAPIKey(database db.DB, req *ValidateAPIKeyRequest) (*ValidateAPIKeyResponse, error) {
	if !util.ValidateAPIKeyFormat(req.Key) {
		return &ValidateAPIKeyResponse{Valid: false}, nil
	}

	prefix := util.ExtractPrefix(req.Key)
	apiKeyRecord, err := database.FindAPIKeyByPrefix(prefix)
	if err != nil {
		return &ValidateAPIKeyResponse{Valid: false}, nil
	}

	if apiKeyRecord.ExpiresAt != "" {
		expiresAt, err := time.Parse(time.RFC3339, apiKeyRecord.ExpiresAt)
		if err == nil && time.Now().UTC().After(expiresAt) {
			return &ValidateAPIKeyResponse{Valid: false}, nil
		}
	}

	if err := util.VerifyAPIKey(apiKeyRecord.KeyHash, req.Key); err != nil {
		return &ValidateAPIKeyResponse{Valid: false}, nil
	}

	user, err := database.FindUserByID(apiKeyRecord.UserID)
	if err != nil {
		return &ValidateAPIKeyResponse{Valid: false}, nil
	}

	go func() {
		apiKeyRecord.LastUsedAt = time.Now().UTC().Format(time.RFC3339)
		database.UpdateAPIKey(apiKeyRecord)
	}()

	return &ValidateAPIKeyResponse{
		Scope:    apiKeyRecord.Scope,
		Valid:    true,
		UserID:   user.ID,
		UserName: user.Name,
		Disabled: user.Disabled,
	}, nil
}

func doIsWorkspaceMember(database db.DB, req *IsWorkspaceMemberRequest) (*IsWorkspaceMemberResponse, error) {
	members, err := database.FindWorkspaceUsers(model.WorkspaceUserFilter{
		UserID:      req.UserID,
		WorkspaceID: req.WorkspaceID,
	})
	if err != nil {
		return nil, status.Errorf(codes.Internal, "find workspace users: %v", err)
	}
	return &IsWorkspaceMemberResponse{IsMember: len(members) > 0}, nil
}

func (s *collabServer) GetUser(ctx context.Context, req *GetUserRequest) (*GetUserResponse, error) {
	return doGetUser(s.db, req)
}

func (s *collabServer) ValidateAPIKey(ctx context.Context, req *ValidateAPIKeyRequest) (*ValidateAPIKeyResponse, error) {
	return doValidateAPIKey(s.db, req)
}

func (s *collabServer) IsWorkspaceMember(ctx context.Context, req *IsWorkspaceMemberRequest) (*IsWorkspaceMemberResponse, error) {
	return doIsWorkspaceMember(s.db, req)
}

func (s *collabServer) GetNote(ctx context.Context, req *GetNoteRequest) (*GetNoteResponse, error) {
	note, err := s.db.FindNote(model.Note{ID: req.ID})
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return &GetNoteResponse{Found: false}, nil
		}
		return nil, status.Errorf(codes.Internal, "find note: %v", err)
	}
	resp := &GetNoteResponse{
		Found:       true,
		ID:          note.ID,
		Title:       note.Title,
		Content:     note.Content,
		Visibility:  note.Visibility,
		WorkspaceID: note.WorkspaceID,
		CreatedBy:   note.CreatedBy,
	}
	if req.WithState {
		st, err := s.db.FindNoteCollabState(note.ID)
		if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, status.Errorf(codes.Internal, "find note state: %v", err)
		}
		if err == nil {
			resp.State = st.State
			resp.StateStale = st.ContentHash != noteContentHash(note.Title, note.Content)
		}
	}
	return resp, nil
}

func noteContentHash(title, content string) string {
	sum := sha256.Sum256([]byte(title + "\x00" + content))
	return hex.EncodeToString(sum[:])
}

func noteCollabState(noteID, title, content string, state []byte) model.NoteCollabState {
	return model.NoteCollabState{
		NoteID:      noteID,
		State:       state,
		ContentHash: noteContentHash(title, content),
		UpdatedAt:   time.Now().UTC().Format(time.RFC3339),
	}
}

func (s *collabServer) SaveNoteState(ctx context.Context, req *SaveNoteStateRequest) (*SaveNoteStateResponse, error) {
	if len(req.State) == 0 {
		return nil, status.Error(codes.InvalidArgument, "state is required")
	}
	if _, err := s.db.FindNote(model.Note{ID: req.ID}); err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, status.Error(codes.NotFound, "note not found")
		}
		return nil, status.Errorf(codes.Internal, "find note: %v", err)
	}
	saved, err := s.db.ClaimNoteCollabState(noteCollabState(req.ID, req.Title, req.Content, req.State))
	if err != nil {
		return nil, status.Errorf(codes.Internal, "save note state: %v", err)
	}
	return &SaveNoteStateResponse{Saved: saved}, nil
}

// updateNoteAndState writes both in one transaction, so the saved state always
// matches the note unless the note is written outside the room.
func (s *collabServer) updateNoteAndState(ctx context.Context, note model.Note, state []byte) error {
	if len(state) == 0 {
		return s.db.UpdateNote(note)
	}
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return err
	}
	if err := tx.UpdateNote(note); err != nil {
		tx.Rollback()
		return err
	}
	if err := tx.SaveNoteCollabState(noteCollabState(note.ID, note.Title, note.Content, state)); err != nil {
		tx.Rollback()
		return err
	}
	return tx.Commit()
}

func (s *collabServer) GetView(ctx context.Context, req *GetViewRequest) (*GetViewResponse, error) {
	view, err := s.db.FindView(model.View{ID: req.ID})
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return &GetViewResponse{Found: false}, nil
		}
		return nil, status.Errorf(codes.Internal, "find view: %v", err)
	}
	return &GetViewResponse{
		Found:       true,
		ID:          view.ID,
		Data:        view.Data,
		Visibility:  view.Visibility,
		WorkspaceID: view.WorkspaceID,
		CreatedBy:   view.CreatedBy,
	}, nil
}

func (s *collabServer) UpdateNote(ctx context.Context, req *UpdateNoteRequest) (*UpdateNoteResponse, error) {
	// Fetch current note to preserve visibility and workspace_id
	note, err := s.db.FindNote(model.Note{ID: req.ID})
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, status.Errorf(codes.NotFound, "note not found")
		}
		return nil, status.Errorf(codes.Internal, "find note: %v", err)
	}
	noteversion.Record(s.db, note, req.Title, req.Content, false)
	note.Title = req.Title
	note.Content = req.Content
	note.UpdatedAt = req.UpdatedAt
	note.UpdatedBy = req.UpdatedBy
	if err := s.updateNoteAndState(ctx, note, req.State); err != nil {
		return nil, status.Errorf(codes.Internal, "update note: %v", err)
	}
	notefile.SyncNote(s.db, note)
	if s.engine != nil {
		s.engine.NotifyNoteEvent(model.WorkflowEventNoteUpdated, note, req.UpdatedBy)
	}
	return &UpdateNoteResponse{}, nil
}

func (s *collabServer) UpdateViewData(ctx context.Context, req *UpdateViewDataRequest) (*UpdateViewDataResponse, error) {
	// UpdateView with struct uses GORM Updates which skips zero-value fields,
	// so only Data and UpdatedAt are changed.
	if err := s.db.UpdateView(model.View{ID: req.ID, Data: req.Data, UpdatedAt: req.UpdatedAt}); err != nil {
		return nil, status.Errorf(codes.Internal, "update view: %v", err)
	}
	return &UpdateViewDataResponse{}, nil
}

func (s *collabServer) GetViewObjects(ctx context.Context, req *GetViewObjectsRequest) (*GetViewObjectsResponse, error) {
	if req.ViewID == "" {
		return nil, status.Error(codes.InvalidArgument, "view_id is required")
	}
	objs, err := s.db.FindViewObjects(model.ViewObjectFilter{ViewID: req.ViewID})
	if err != nil {
		return nil, status.Errorf(codes.Internal, "find view objects: %v", err)
	}
	result := make([]ViewObjectData, len(objs))
	for i, o := range objs {
		result[i] = ViewObjectData{
			ID:        o.ID,
			ViewID:    o.ViewID,
			Name:      o.Name,
			Type:      o.Type,
			Data:      o.Data,
			CreatedAt: o.CreatedAt,
			CreatedBy: o.CreatedBy,
			UpdatedAt: o.UpdatedAt,
			UpdatedBy: o.UpdatedBy,
		}
	}
	return &GetViewObjectsResponse{Objects: result}, nil
}

func (s *collabServer) CreateViewObject(ctx context.Context, req *CreateViewObjectRequest) (*CreateViewObjectResponse, error) {
	o := req.Object
	if o.ID == "" || o.ViewID == "" {
		return nil, status.Error(codes.InvalidArgument, "object id and view_id are required")
	}
	if err := s.db.CreateViewObject(model.ViewObject{
		ID:        o.ID,
		ViewID:    o.ViewID,
		Name:      o.Name,
		Type:      o.Type,
		Data:      o.Data,
		CreatedAt: o.CreatedAt,
		CreatedBy: o.CreatedBy,
		UpdatedAt: o.UpdatedAt,
		UpdatedBy: o.UpdatedBy,
	}); err != nil {
		return nil, status.Errorf(codes.Internal, "create view object: %v", err)
	}
	return &CreateViewObjectResponse{}, nil
}

func (s *collabServer) UpdateViewObject(ctx context.Context, req *UpdateViewObjectRequest) (*UpdateViewObjectResponse, error) {
	if req.ID == "" {
		return nil, status.Error(codes.InvalidArgument, "id is required")
	}
	// GORM Updates skips zero-value fields, so empty fields are left unchanged.
	if err := s.db.UpdateViewObject(model.ViewObject{
		ID:        req.ID,
		Name:      req.Name,
		Type:      req.Type,
		Data:      req.Data,
		UpdatedBy: req.UpdatedBy,
		UpdatedAt: req.UpdatedAt,
	}); err != nil {
		return nil, status.Errorf(codes.Internal, "update view object: %v", err)
	}
	return &UpdateViewObjectResponse{}, nil
}

func (s *collabServer) DeleteViewObject(ctx context.Context, req *DeleteViewObjectRequest) (*DeleteViewObjectResponse, error) {
	if req.ID == "" {
		return nil, status.Error(codes.InvalidArgument, "id is required")
	}
	if err := s.db.DeleteViewObject(model.ViewObject{ID: req.ID}); err != nil {
		return nil, status.Errorf(codes.Internal, "delete view object: %v", err)
	}
	return &DeleteViewObjectResponse{}, nil
}

// ---------- Start ----------

// maxMessageSize fits a large note plus its Yjs document (gRPC's default is
// 4 MB). collab/src/grpc/client.js sets the same limit for responses.
const maxMessageSize = 32 << 20

// NewServer builds the gRPC server with both the collab service and the
// runner service registered. Shared with tests.
func NewServer(database db.DB, engine *workflow.Engine, store storage.Storage) *grpc.Server {
	srv := grpc.NewServer(
		grpc.ChainUnaryInterceptor(internalAuthInterceptor(), runnerAuthInterceptor(database)),
		grpc.MaxRecvMsgSize(maxMessageSize),
	)
	registerCollabServiceServer(srv, &collabServer{db: database, engine: engine})
	registerRunnerServiceServer(srv, &runnerServer{db: database, engine: engine, storage: store})
	registerMessagingServiceServer(srv, &messagingServer{db: database, engine: engine})
	return srv
}

func Start(database db.DB, port string, engine *workflow.Engine, store storage.Storage) {
	lis, err := net.Listen("tcp", ":"+port)
	if err != nil {
		log.Fatalf("[gRPC] listen on :%s failed: %v", port, err)
	}
	srv := NewServer(database, engine, store)
	log.Printf("[gRPC] CollabService and RunnerService listening on :%s", port)
	if err := srv.Serve(lis); err != nil {
		log.Fatalf("[gRPC] serve failed: %v", err)
	}
}
