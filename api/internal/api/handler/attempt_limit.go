package handler

import (
	"net"
	"net/http"
	"sync"
	"time"

	"github.com/labstack/echo/v4"
	"golang.org/x/crypto/bcrypt"
	"golang.org/x/time/rate"
)

// unknownUserHash is compared against when an email has no account.
var unknownUserHash = func() []byte {
	hash, err := bcrypt.GenerateFromPassword([]byte("no such user"), bcrypt.DefaultCost)
	if err != nil {
		panic(err)
	}
	return hash
}()

const (
	passwordAttempts      = 10
	passwordAttemptRefill = time.Minute
)

// attemptLimiter slows down password guessing: each key gets a few attempts at
// once, then one per refill. A correct password resets its key.
type attemptLimiter struct {
	mu     sync.Mutex
	burst  int
	refill time.Duration
	keys   map[string]*rate.Limiter
}

func newAttemptLimiter(burst int, refill time.Duration) *attemptLimiter {
	return &attemptLimiter{burst: burst, refill: refill, keys: map[string]*rate.Limiter{}}
}

func (l *attemptLimiter) allow(key string) bool {
	l.mu.Lock()
	defer l.mu.Unlock()

	limiter, ok := l.keys[key]
	if !ok {
		// A key with all its attempts back is the same as a new one.
		if len(l.keys) >= 1000 {
			for k, other := range l.keys {
				if other.Tokens() >= float64(l.burst) {
					delete(l.keys, k)
				}
			}
		}
		limiter = rate.NewLimiter(rate.Every(l.refill), l.burst)
		l.keys[key] = limiter
	}
	return limiter.Allow()
}

func (l *attemptLimiter) reset(key string) {
	l.mu.Lock()
	defer l.mu.Unlock()
	delete(l.keys, key)
}

func tooManyAttempts(c echo.Context) error {
	c.Response().Header().Set("Retry-After", "60")
	return c.JSON(http.StatusTooManyRequests, map[string]string{
		"error": "Too many attempts. Please try again in a minute.",
	})
}

// clientIP is the address nginx saw. Unlike echo's RealIP it ignores
// X-Forwarded-For, which a client can set to look like someone new each time.
// Behind a further proxy it is that proxy's address, shared by everyone.
func clientIP(c echo.Context) string {
	if ip := c.Request().Header.Get("X-Real-IP"); ip != "" {
		return ip
	}
	host, _, err := net.SplitHostPort(c.Request().RemoteAddr)
	if err != nil {
		return c.Request().RemoteAddr
	}
	return host
}

// LimitByIP caps how often one address may call an endpoint.
func LimitByIP(burst int, refill time.Duration) echo.MiddlewareFunc {
	limiter := newAttemptLimiter(burst, refill)
	return func(next echo.HandlerFunc) echo.HandlerFunc {
		return func(c echo.Context) error {
			if !limiter.allow(clientIP(c)) {
				return tooManyAttempts(c)
			}
			return next(c)
		}
	}
}
