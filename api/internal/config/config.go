package config

import (
	"errors"
	"fmt"
	"net/netip"
	"strconv"
	"strings"

	"github.com/spf13/viper"
)

type DatabaseConfig struct {
	Driver  string
	DSN     string
	MaxIdle int
	MaxOpen int
}

type StorageConfig struct {
	Type string
	Root string
	// S3/MinIO Configuration
	S3Endpoint        string
	S3AccessKeyID     string
	S3SecretAccessKey string
	S3Bucket          string
	S3UseSSL          bool
}

type ServerConfig struct {
	ApiRootPath string
	Port        string
	Timeout     int
}

type AppConfig struct {
	DB      DatabaseConfig
	Storage StorageConfig
	Server  ServerConfig
}

var C *viper.Viper

const (
	DB_DRIVER             = "db_driver"
	DB_DSN                = "db_dsn"
	STORAGE_TYPE          = "storage_type"
	STORAGE_ROOT          = "storage_root"
	STORAGE_S3_ENDPOINT   = "storage_s3_endpoint"
	STORAGE_S3_ACCESS_KEY = "storage_s3_access_key"
	STORAGE_S3_SECRET_KEY = "storage_s3_secret_key"
	STORAGE_S3_BUCKET     = "storage_s3_bucket"
	STORAGE_S3_USE_SSL    = "storage_s3_use_ssl"
	SERVER_API_ROOT_PATH  = "server_api_root_path"
	APP_DISABLE_SIGNUP    = "app_disable_signup"
	APP_SECRET            = "app_secret"
	APP_PUBLIC_URL        = "app_public_url"
	GRPC_PORT             = "grpc_port"
	MESSAGING_ADDR        = "messaging_addr"

	// Sign-in with other services (see internal/sso). Each is on once its
	// client id and secret are set.
	AUTH_GOOGLE_CLIENT_ID     = "auth_google_client_id"
	AUTH_GOOGLE_CLIENT_SECRET = "auth_google_client_secret"
	AUTH_GITHUB_CLIENT_ID     = "auth_github_client_id"
	AUTH_GITHUB_CLIENT_SECRET = "auth_github_client_secret"
	AUTH_OIDC_ISSUER          = "auth_oidc_issuer"
	AUTH_OIDC_NAME            = "auth_oidc_name"
	AUTH_OIDC_CLIENT_ID       = "auth_oidc_client_id"
	AUTH_OIDC_CLIENT_SECRET   = "auth_oidc_client_secret"

	// Limits on wrong passwords at sign-in. 0 failures turns a limit off.
	SIGNIN_LOCK_FAILURES     = "signin_lock_failures"
	SIGNIN_LOCK_MINUTES      = "signin_lock_minutes"
	SIGNIN_IP_BLOCK_FAILURES = "signin_ip_block_failures"
	SIGNIN_IP_BLOCK_MINUTES  = "signin_ip_block_minutes"
	// APP_TRUSTED_PROXIES are the proxies in front of nginx (see TrustedProxies).
	APP_TRUSTED_PROXIES = "app_trusted_proxies"

	RUNNER_REGISTRATION_TOKEN      = "runner_registration_token"
	WORKFLOW_NOTE_DEBOUNCE_SECONDS = "workflow_note_debounce_seconds"
	WORKFLOW_LOG_MAX_LINES         = "workflow_log_max_lines"
	WORKFLOW_RUN_RETENTION_DAYS    = "workflow_run_retention_days"

	WORKFLOW_FILE_MAX_SIZE_BYTES  = "workflow_file_max_size_bytes"
	WORKFLOW_FILE_MAX_COUNT       = "workflow_file_max_count"
	WORKFLOW_FILE_MAX_TOTAL_BYTES = "workflow_file_max_total_bytes"

	TRASH_RETENTION_DAYS = "trash_retention_days"

	UPLOAD_TMP_DIR      = "upload_tmp_dir"
	UPLOAD_MAX_SIZE     = "upload_max_size"
	UPLOAD_EXPIRE_HOURS = "upload_expire_hours"

	// The optional video encoder (cmd/video-encoder).
	VIDEO_COMPRESS_EXISTING       = "video_compress_existing"
	VIDEO_COMPRESS_THREADS        = "video_compress_threads"
	VIDEO_COMPRESS_MAX_BITRATE    = "video_compress_max_bitrate"
	VIDEO_COMPRESS_MAX_RESOLUTION = "video_compress_max_resolution"
	VIDEO_TMP_DIR                 = "video_tmp_dir"

	SEARCH_WORKERS               = "search_workers"
	SEARCH_SCAN_INTERVAL_SECONDS = "search_scan_interval_seconds"
	SEARCH_BATCH_SIZE            = "search_batch_size"

	// NOTE_VERSION_INTERVAL_MINUTES is the minimum gap between two automatic
	// versions of a note (see internal/noteversion).
	NOTE_VERSION_INTERVAL_MINUTES = "note_version_interval_minutes"
)

func Init() {
	C = viper.New()

	C.SetDefault(DB_DRIVER, "sqlite3")
	C.SetDefault(DB_DSN, "bin/notomate.db")
	C.SetDefault(STORAGE_TYPE, "local")
	C.SetDefault(STORAGE_ROOT, "./bin/uploads/")
	C.SetDefault(STORAGE_S3_ENDPOINT, "localhost:9000")
	C.SetDefault(STORAGE_S3_ACCESS_KEY, "")
	C.SetDefault(STORAGE_S3_SECRET_KEY, "")
	C.SetDefault(STORAGE_S3_BUCKET, "notomate")
	C.SetDefault(STORAGE_S3_USE_SSL, false)
	C.SetDefault(SERVER_API_ROOT_PATH, "/api/v1")
	C.SetDefault(APP_DISABLE_SIGNUP, false)
	C.SetDefault(APP_SECRET, "")
	C.SetDefault(APP_PUBLIC_URL, "")
	C.SetDefault(GRPC_PORT, "50051")
	C.SetDefault(MESSAGING_ADDR, "")
	C.SetDefault(AUTH_OIDC_NAME, "OpenID Connect")
	C.SetDefault(SIGNIN_LOCK_FAILURES, 5)
	C.SetDefault(SIGNIN_LOCK_MINUTES, 15)
	// Off: behind a proxy that is not in APP_TRUSTED_PROXIES everyone has the
	// same address, and one person could block them all.
	C.SetDefault(SIGNIN_IP_BLOCK_FAILURES, 0)
	C.SetDefault(SIGNIN_IP_BLOCK_MINUTES, 60)
	C.SetDefault(APP_TRUSTED_PROXIES, "")
	C.SetDefault(RUNNER_REGISTRATION_TOKEN, "")
	C.SetDefault(WORKFLOW_NOTE_DEBOUNCE_SECONDS, 10)
	C.SetDefault(WORKFLOW_LOG_MAX_LINES, 10000)
	C.SetDefault(WORKFLOW_RUN_RETENTION_DAYS, 30)
	C.SetDefault(TRASH_RETENTION_DAYS, 30)
	C.SetDefault(WORKFLOW_FILE_MAX_SIZE_BYTES, 5*1024*1024)
	C.SetDefault(WORKFLOW_FILE_MAX_COUNT, 200)
	C.SetDefault(WORKFLOW_FILE_MAX_TOTAL_BYTES, 20*1024*1024)
	C.SetDefault(UPLOAD_TMP_DIR, "./bin/tus-tmp/")
	C.SetDefault(UPLOAD_MAX_SIZE, 0)
	C.SetDefault(UPLOAD_EXPIRE_HOURS, 24)
	C.SetDefault(VIDEO_COMPRESS_EXISTING, false)
	C.SetDefault(VIDEO_COMPRESS_THREADS, 0)
	C.SetDefault(VIDEO_COMPRESS_MAX_BITRATE, 5)
	C.SetDefault(VIDEO_COMPRESS_MAX_RESOLUTION, 1080)
	C.SetDefault(VIDEO_TMP_DIR, "./bin/video-tmp/")
	C.SetDefault(SEARCH_WORKERS, 2)
	C.SetDefault(SEARCH_SCAN_INTERVAL_SECONDS, 3)
	C.SetDefault(SEARCH_BATCH_SIZE, 100)
	C.SetDefault(NOTE_VERSION_INTERVAL_MINUTES, 5)

	C.AutomaticEnv()
}

// CheckAppSecret refuses a missing APP_SECRET, and the default that older
// versions fell back to: it is public, so anyone could sign a session with it.
func CheckAppSecret() error {
	switch C.GetString(APP_SECRET) {
	case "":
		return errors.New("APP_SECRET is not set: set it to a long random string, e.g. from `openssl rand -hex 32`")
	case "default_secret":
		return errors.New("APP_SECRET is the public default: set it to a long random string, e.g. from `openssl rand -hex 32`")
	}
	return nil
}

// CheckSignInLimits refuses settings that are not understood: read as 0, a typo
// would turn a limit off.
func CheckSignInLimits() error {
	for key, least := range map[string]int{
		SIGNIN_LOCK_FAILURES:     0,
		SIGNIN_LOCK_MINUTES:      1,
		SIGNIN_IP_BLOCK_FAILURES: 0,
		SIGNIN_IP_BLOCK_MINUTES:  1,
	} {
		if n, err := strconv.Atoi(C.GetString(key)); err != nil || n < least {
			return fmt.Errorf("%s must be a whole number, at least %d", strings.ToUpper(key), least)
		}
	}
	_, err := TrustedProxies()
	return err
}

// TrustedProxies reads APP_TRUSTED_PROXIES, addresses and CIDR ranges with
// commas in between. Only these are believed about whom they forward for.
func TrustedProxies() ([]netip.Prefix, error) {
	var proxies []netip.Prefix
	for _, s := range strings.Split(C.GetString(APP_TRUSTED_PROXIES), ",") {
		s = strings.TrimSpace(s)
		if s == "" {
			continue
		}
		if ip, err := netip.ParseAddr(s); err == nil {
			proxies = append(proxies, netip.PrefixFrom(ip, ip.BitLen()))
			continue
		}
		p, err := netip.ParsePrefix(s)
		if err != nil {
			return nil, fmt.Errorf("APP_TRUSTED_PROXIES: %q is not an IP address or CIDR range", s)
		}
		proxies = append(proxies, p)
	}
	return proxies, nil
}
