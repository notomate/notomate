package config

import "testing"

func TestCheckAppSecret(t *testing.T) {
	for secret, ok := range map[string]bool{"": false, "default_secret": false, "3f9c1b7e5a": true} {
		t.Setenv("APP_SECRET", secret)
		Init()
		if err := CheckAppSecret(); (err == nil) != ok {
			t.Errorf("CheckAppSecret() with %q = %v", secret, err)
		}
	}
}

func TestCheckSignInLimits(t *testing.T) {
	for _, c := range []struct {
		key, value string
		ok         bool
	}{
		{"SIGNIN_LOCK_FAILURES", "", true},
		{"SIGNIN_LOCK_FAILURES", "0", true},
		{"SIGNIN_LOCK_FAILURES", "five", false},
		{"SIGNIN_IP_BLOCK_FAILURES", "-1", false},
		{"SIGNIN_LOCK_MINUTES", "0", false},
		{"SIGNIN_IP_BLOCK_MINUTES", "1.5", false},
		{"APP_TRUSTED_PROXIES", "10.0.0.1, 172.16.0.0/12,fd00::/8", true},
		{"APP_TRUSTED_PROXIES", "my-proxy", false},
	} {
		t.Run(c.key+"="+c.value, func(t *testing.T) {
			t.Setenv(c.key, c.value)
			Init()
			if err := CheckSignInLimits(); (err == nil) != c.ok {
				t.Errorf("CheckSignInLimits() = %v", err)
			}
		})
	}
}
