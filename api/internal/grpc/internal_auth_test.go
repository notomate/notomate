package grpcserver

import (
	"context"
	"testing"

	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/metadata"
	"google.golang.org/grpc/status"
)

func TestInternalServicesNeedToken(t *testing.T) {
	_, _, conn := setupRunnerTest(t)
	for _, method := range []string{"/collab.CollabService/GetUser", "/messaging.MessagingService/GetUser"} {
		for token, want := range map[string]codes.Code{"wrong": codes.Unauthenticated, internalToken(): codes.OK} {
			ctx := metadata.AppendToOutgoingContext(context.Background(), internalTokenHeader, token)
			if err := conn.Invoke(ctx, method, &GetUserRequest{ID: "nobody"}, &GetUserResponse{}); status.Code(err) != want {
				t.Errorf("%s: %v, want %v", method, err, want)
			}
		}
	}
	if err := conn.Invoke(context.Background(), "/runner.RunnerService/Register", &RegisterRequest{RegistrationToken: "wrong"}, &RegisterResponse{}); status.Code(err) != codes.PermissionDenied {
		t.Errorf("Register answers its own check: %v", err)
	}
}
