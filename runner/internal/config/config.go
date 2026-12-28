package config

import (
	"fmt"
	"os"
	"path/filepath"
	"strconv"
	"strings"
)

// Label is a runner label: the name is matched against a job's runs-on and
// the image is the Docker image act uses for that platform.
type Label struct {
	Name  string
	Image string
}

// NoDaemonSocket is act's value for not passing a Docker socket to jobs.
const NoDaemonSocket = "-"

type Config struct {
	// InstanceAddr is the Notomate API gRPC address (host:port).
	InstanceAddr string
	// RegistrationToken must match the instance's runner registration token.
	RegistrationToken string
	Name              string
	Labels            []Label
	// StateFile persists the registration (runner id + session token).
	StateFile string
	// DaemonSocket is passed to act as the Docker daemon socket for job
	// containers. Whoever writes a workflow controls the Docker host through
	// it, so jobs only get one when this names it (/var/run/docker.sock).
	DaemonSocket string
	// CacheDir persists the act cache server's contents (actions/cache).
	// Empty lets act use its own default (~/.cache/actcache).
	CacheDir string
	// CachePort is the fixed port the cache server binds to. It must be
	// published on the host (see docker-compose.runner.yml) because job
	// containers run in Docker's "host" network mode and reach the cache
	// server via the host's loopback address, not the runner container's
	// own network namespace.
	CachePort uint16
	// ActionCacheDir holds the bare git repos act fetches `uses:` actions
	// into. Distinct from CacheDir, which backs actions/cache. Point it at a
	// volume: what is cached here is what lets a job still run when the forge
	// is briefly unreachable.
	ActionCacheDir string
}

const (
	defaultLabels    = "ubuntu-latest:docker://catthehacker/ubuntu:act-latest"
	defaultCachePort = 8085
)

func Load() (Config, error) {
	cfg := Config{
		InstanceAddr:      envOr("NM_INSTANCE_ADDR", "localhost:50051"),
		RegistrationToken: os.Getenv("NM_RUNNER_REGISTRATION_TOKEN"),
		Name:              os.Getenv("NM_RUNNER_NAME"),
		StateFile:         envOr("NM_RUNNER_STATE_FILE", ".runner"),
		DaemonSocket:      envOr("NM_RUNNER_DAEMON_SOCKET", NoDaemonSocket),
		CacheDir:          os.Getenv("NM_RUNNER_CACHE_DIR"),
		ActionCacheDir:    envOr("NM_RUNNER_ACTION_CACHE_DIR", defaultActionCacheDir()),
	}

	if cfg.Name == "" {
		if host, err := os.Hostname(); err == nil {
			cfg.Name = host
		} else {
			cfg.Name = "runner"
		}
	}

	labels, err := ParseLabels(envOr("NM_RUNNER_LABELS", defaultLabels))
	if err != nil {
		return cfg, err
	}
	cfg.Labels = labels

	cachePort := defaultCachePort
	if raw := os.Getenv("NM_RUNNER_CACHE_PORT"); raw != "" {
		port, err := strconv.Atoi(raw)
		if err != nil || port <= 0 || port > 65535 {
			return cfg, fmt.Errorf("invalid NM_RUNNER_CACHE_PORT %q", raw)
		}
		cachePort = port
	}
	cfg.CachePort = uint16(cachePort)

	return cfg, nil
}

// ParseLabels parses a comma-separated list of labels in act_runner style:
// "name[:docker://image]". A bare name defaults to catthehacker/ubuntu:act-latest.
func ParseLabels(raw string) ([]Label, error) {
	var labels []Label
	for _, part := range strings.Split(raw, ",") {
		part = strings.TrimSpace(part)
		if part == "" {
			continue
		}
		name, scheme, found := strings.Cut(part, ":")
		if name == "" {
			return nil, fmt.Errorf("invalid label %q", part)
		}
		image := "catthehacker/ubuntu:act-latest"
		if found {
			img, ok := strings.CutPrefix(scheme, "docker://")
			if !ok || img == "" {
				return nil, fmt.Errorf("invalid label %q: only docker:// schemes are supported", part)
			}
			image = img
		}
		labels = append(labels, Label{Name: name, Image: image})
	}
	if len(labels) == 0 {
		return nil, fmt.Errorf("no labels configured")
	}
	return labels, nil
}

// HostAccess reports whether the operator trusts workflows with the Docker host.
func (c Config) HostAccess() bool {
	return c.DaemonSocket != "" && c.DaemonSocket != NoDaemonSocket
}

// Names returns just the label names, as sent to the server.
func Names(labels []Label) []string {
	names := make([]string, 0, len(labels))
	for _, l := range labels {
		names = append(names, l.Name)
	}
	return names
}

// Platforms returns the act platform map (label name -> image).
func Platforms(labels []Label) map[string]string {
	platforms := make(map[string]string, len(labels))
	for _, l := range labels {
		platforms[l.Name] = l.Image
	}
	return platforms
}

// defaultActionCacheDir mirrors how act resolves its own action cache
// directory, so an unset NM_RUNNER_ACTION_CACHE_DIR keeps act's default
// location. Unlike act we always resolve it eagerly: the path has to be known
// here to build the offline-capable ActionCache in the run package.
func defaultActionCacheDir() string {
	if xdg := os.Getenv("XDG_CACHE_HOME"); xdg != "" {
		return filepath.Join(xdg, "act")
	}
	if home, err := os.UserHomeDir(); err == nil && home != "" {
		return filepath.Join(home, ".cache", "act")
	}
	return filepath.Join(os.TempDir(), "act")
}

func envOr(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}
