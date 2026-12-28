//go:build !(WITHOUT_DOCKER || !(linux || darwin || windows || netbsd))

package container

import (
	"fmt"
	"strings"

	"github.com/spf13/pflag"
)

// AllowHostAccess lets workflows mount host paths and any Docker volume, and
// use every container option. Whoever writes a workflow can then take over the
// Docker host, so it is off unless the runner's operator turns it on.
//
// It is checked here, where every container is created, so that it also covers
// services, reusable workflows and values that come from expressions.
var AllowHostAccess = false

// Options that stay within the container. Left out are those that reach the
// host, other containers or the runner itself: --env and --env-file, for
// example, can read the runner's own environment and files.
var safeOptions = map[string]bool{
	"add-host": true, "cpu-period": true, "cpu-quota": true, "cpu-shares": true, "cpus": true,
	"cpuset-cpus": true, "dns": true, "dns-option": true, "dns-search": true, "entrypoint": true,
	"expose": true, "group-add": true, "health-cmd": true, "health-interval": true, "health-retries": true,
	"health-start-interval": true, "health-start-period": true, "health-timeout": true, "hostname": true,
	"init": true, "interactive": true, "label": true, "memory": true, "memory-reservation": true,
	"memory-swap": true, "network-alias": true, "no-healthcheck": true, "pids-limit": true,
	"read-only": true, "shm-size": true, "stop-signal": true, "stop-timeout": true, "tmpfs": true,
	"tty": true, "ulimit": true, "user": true, "workdir": true,
}

func checkOptions(flags *pflag.FlagSet) error {
	if AllowHostAccess {
		return nil
	}
	var err error
	flags.Visit(func(f *pflag.Flag) {
		if err == nil && !safeOptions[f.Name] {
			err = fmt.Errorf("container option --%s is not allowed on this runner", f.Name)
		}
	})
	return err
}

// checkMounts allows anonymous volumes and the ones act makes for the job.
func checkMounts(input *NewContainerInput) error {
	if AllowHostAccess {
		return nil
	}
	for _, bind := range input.Binds {
		if strings.Contains(bind, ":") {
			return fmt.Errorf("mounting %q is not allowed on this runner", bind)
		}
	}
	for source := range input.Mounts {
		if !strings.HasPrefix(source, "act-") {
			return fmt.Errorf("mounting volume %q is not allowed on this runner", source)
		}
	}
	return nil
}
