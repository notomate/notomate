package grpcserver

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"strings"

	"google.golang.org/grpc"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/metadata"
	"google.golang.org/grpc/status"

	"github.com/notomate/notomate/internal/config"
)

// internalTokenHeader carries the token collab and messaging prove themselves
// with. It is derived from APP_SECRET, not the secret itself: the connection
// is not encrypted, and whoever has the secret can sign sessions.
// collab/src/app-secret.js and messaging/src/app-secret.js derive the same.
const internalTokenHeader = "x-internal-token"

func internalToken() string {
	mac := hmac.New(sha256.New, []byte(config.C.GetString(config.APP_SECRET)))
	mac.Write([]byte("internal-grpc"))
	return hex.EncodeToString(mac.Sum(nil))
}

// internalAuthInterceptor lets only Notomate's own services call anything but
// the runner service, which shares the port and may be reachable from outside.
func internalAuthInterceptor() grpc.UnaryServerInterceptor {
	want := []byte(internalToken())
	return func(ctx context.Context, req interface{}, info *grpc.UnaryServerInfo, handler grpc.UnaryHandler) (interface{}, error) {
		if !strings.HasPrefix(info.FullMethod, "/runner.RunnerService/") {
			md, _ := metadata.FromIncomingContext(ctx)
			got := md.Get(internalTokenHeader)
			if len(got) != 1 || !hmac.Equal([]byte(got[0]), want) {
				return nil, status.Error(codes.Unauthenticated, "internal token required: check that every service has the same APP_SECRET and version")
			}
		}
		return handler(ctx, req)
	}
}
