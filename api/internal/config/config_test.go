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
