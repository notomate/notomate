package handler

import (
	"net/http/httptest"
	"sync"
	"sync/atomic"
	"testing"
	"testing/synctest"
	"time"

	"github.com/labstack/echo/v4"
	"github.com/notomate/notomate/internal/config"
)

func testLimiter() *failureLimiter {
	return &failureLimiter{max: 3, span: 10 * time.Minute, keys: map[string]*failures{}}
}

func TestFailureLimiter(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		l := testLimiter()
		expect := func(what string, got, want time.Duration) {
			t.Helper()
			if got != want {
				t.Fatalf("%s: wait %s, want %s", what, got, want)
			}
		}
		expect("first", l.take("a"), 0)
		expect("second", l.take("a"), 0)
		time.Sleep(9 * time.Minute)
		expect("third", l.take("a"), 0)
		// Locked for the whole span from the last failure, however often it is tried.
		expect("fourth", l.take("a"), 10*time.Minute)
		time.Sleep(4 * time.Minute)
		expect("later", l.take("a"), 6*time.Minute)
		expect("another key", l.take("b"), 0)
		time.Sleep(6 * time.Minute)
		expect("lock over", l.wait("a"), 0)
		for range 3 {
			expect("a new count", l.take("a"), 0)
		}
		expect("locked again", l.wait("a"), 10*time.Minute)
		l.giveBack("a")
		expect("one given back", l.take("a"), 0)
		l.reset("a")
		expect("reset", l.take("a"), 0)

		// Failures are forgotten the span after the first one.
		l.take("c")
		l.take("c")
		time.Sleep(10 * time.Minute)
		l.take("c")
		expect("old failures", l.wait("c"), 0)
	})
}

func TestFailureLimiterAtOnce(t *testing.T) {
	l := testLimiter()
	var allowed atomic.Int32
	var wg sync.WaitGroup
	for range 50 {
		wg.Go(func() {
			if l.take("a") == 0 {
				allowed.Add(1)
			}
		})
	}
	wg.Wait()
	if allowed.Load() != 3 {
		t.Errorf("%d attempts allowed, want 3", allowed.Load())
	}
}

func TestClientIP(t *testing.T) {
	const proxies = "172.16.0.0/12, 198.51.100.7"
	for _, c := range []struct{ what, proxies, realIP, forwarded, want string }{
		{"no proxy", "", "203.0.113.9", "1.1.1.1, 203.0.113.9", "203.0.113.9"},
		{"an unlisted proxy", "", "172.18.0.1", "203.0.113.9, 172.18.0.1", "172.18.0.1"},
		{"a listed proxy", proxies, "172.18.0.1", "203.0.113.9, 172.18.0.1", "203.0.113.9"},
		{"two listed proxies", proxies, "172.18.0.1", "203.0.113.9, 198.51.100.7, 172.18.0.1", "203.0.113.9"},
		{"made up before the proxy", proxies, "172.18.0.1", "1.1.1.1, 203.0.113.9, 172.18.0.1", "203.0.113.9"},
		{"made up without the proxy", proxies, "203.0.113.9", "1.1.1.1, 203.0.113.9", "203.0.113.9"},
		{"nonsense", proxies, "172.18.0.1", "nonsense, 172.18.0.1", "172.18.0.1"},
		{"nothing forwarded", proxies, "172.18.0.1", "", "172.18.0.1"},
		{"no nginx", proxies, "", "1.1.1.1", "192.0.2.1"},
		{"ipv6", "", "2001:db8:1:2:3:4:5:6", "", "2001:db8:1:2::/64"},
		{"ipv4 in ipv6", "", "::ffff:203.0.113.9", "", "203.0.113.9"},
	} {
		t.Run(c.what, func(t *testing.T) {
			t.Setenv("APP_TRUSTED_PROXIES", c.proxies)
			config.Init()
			req := httptest.NewRequest("POST", "/", nil) // from 192.0.2.1
			if c.realIP != "" {
				req.Header.Set("X-Real-IP", c.realIP)
			}
			if c.forwarded != "" {
				req.Header.Set("X-Forwarded-For", c.forwarded)
			}
			if got := clientIP(echo.New().NewContext(req, nil)); got != c.want {
				t.Errorf("got %s, want %s", got, c.want)
			}
		})
	}
}
