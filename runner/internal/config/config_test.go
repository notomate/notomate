package config

import "testing"

func TestHostAccessIsOptIn(t *testing.T) {
	for socket, want := range map[string]bool{"": false, "-": false, "/var/run/docker.sock": true} {
		t.Setenv("NM_RUNNER_DAEMON_SOCKET", socket)
		cfg, err := Load()
		if err != nil {
			t.Fatal(err)
		}
		if cfg.HostAccess() != want {
			t.Errorf("HostAccess() with socket %q = %v, want %v", socket, !want, want)
		}
		if cfg.DaemonSocket == "" {
			t.Error("an empty socket makes act mount its default one")
		}
	}
}
