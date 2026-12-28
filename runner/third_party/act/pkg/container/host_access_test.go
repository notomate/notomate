//go:build !(WITHOUT_DOCKER || !(linux || darwin || windows || netbsd))

package container

import (
	"context"
	"testing"

	"github.com/moby/moby/api/types/container"
)

func TestHostAccess(t *testing.T) {
	options := func(o string) *NewContainerInput {
		return &NewContainerInput{Options: o, NetworkMode: "host"}
	}
	for name, c := range map[string]struct {
		input *NewContainerInput
		ok    bool
	}{
		"no options":        {options(""), true},
		"health and limits": {options(`--health-cmd "pg_isready -U x" --health-retries 5 --cpus 1 --memory 1g`), true},
		"privileged":        {options("--privileged"), false},
		"privileged after":  {options("--cpus 1 --privileged"), false},
		"bind":              {options("-v /:/host"), false},
		"mount":             {options("--mount type=bind,src=/,dst=/host"), false},
		"network":           {options("--network container:notomate-mysql"), false},
		"pid":               {options("--pid host"), false},
		"cap-add":           {options("--cap-add SYS_ADMIN"), false},
		"device":            {options("--device /dev/sda"), false},
		"runner env":        {options("-e NM_RUNNER_REGISTRATION_TOKEN"), false},
		"runner file":       {options("--env-file /data/.runner"), false},
		"act's volumes":     {&NewContainerInput{Mounts: map[string]string{"act-toolcache": "/opt", "act-job-env": "/var/run/act"}}, true},
		"anonymous volume":  {&NewContainerInput{Binds: []string{"/cache"}}, true},
		"host path":         {&NewContainerInput{Binds: []string{"/:/host"}}, false},
		"docker socket":     {&NewContainerInput{Binds: []string{"/var/run/docker.sock:/var/run/docker.sock"}}, false},
		"other volume":      {&NewContainerInput{Mounts: map[string]string{"notomate_mysql_data": "/x"}}, false},
	} {
		check := func() error {
			if err := checkMounts(c.input); err != nil {
				return err
			}
			cr := &containerReference{input: c.input}
			_, _, err := cr.mergeContainerConfigs(context.Background(), &container.Config{}, &container.HostConfig{})
			return err
		}
		if err := check(); (err == nil) != c.ok {
			t.Errorf("%s: %v", name, err)
		}
	}

	AllowHostAccess = true
	defer func() { AllowHostAccess = false }()
	if err := checkMounts(&NewContainerInput{Binds: []string{"/:/host"}}); err != nil {
		t.Errorf("with host access: %v", err)
	}
}
