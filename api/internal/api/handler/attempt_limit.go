package handler

import (
	"math"
	"net"
	"net/http"
	"net/netip"
	"slices"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/labstack/echo/v4"
	"github.com/notomate/notomate/internal/config"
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

// failureLimiter refuses a key for a while after too many failures. The count
// starts over that long after the first failure.
type failureLimiter struct {
	mu   sync.Mutex
	max  int // 0 is no limit
	span time.Duration
	keys map[string]*failures
}

type failures struct {
	count int
	until time.Time
}

func newFailureLimiter(maxKey, minutesKey string) *failureLimiter {
	return &failureLimiter{
		max:  config.C.GetInt(maxKey),
		span: time.Duration(config.C.GetInt(minutesKey)) * time.Minute,
		keys: map[string]*failures{},
	}
}

// take counts an attempt as a failure until reset or giveBack says otherwise,
// so that attempts at the same time do not get past the limit. When the key is
// refused it returns how long that lasts.
func (l *failureLimiter) take(key string) time.Duration {
	if l.max <= 0 {
		return 0
	}
	l.mu.Lock()
	defer l.mu.Unlock()

	now := time.Now()
	f := l.keys[key]
	if f == nil || !now.Before(f.until) {
		if len(l.keys) >= 1000 {
			for k, other := range l.keys {
				if !now.Before(other.until) {
					delete(l.keys, k)
				}
			}
		}
		f = &failures{until: now.Add(l.span)}
		l.keys[key] = f
	}
	if f.count >= l.max {
		return f.until.Sub(now)
	}
	f.count++
	if f.count == l.max {
		f.until = now.Add(l.span)
	}
	return 0
}

// wait is how long the key is still refused, without counting an attempt.
func (l *failureLimiter) wait(key string) time.Duration {
	l.mu.Lock()
	defer l.mu.Unlock()
	if f := l.keys[key]; l.max > 0 && f != nil && f.count >= l.max {
		return max(0, time.Until(f.until))
	}
	return 0
}

func (l *failureLimiter) locked(key string) bool { return l.wait(key) > 0 }

// giveBack takes back one attempt.
func (l *failureLimiter) giveBack(key string) {
	l.mu.Lock()
	defer l.mu.Unlock()
	if f := l.keys[key]; f != nil && f.count > 0 {
		f.count--
	}
}

func (l *failureLimiter) reset(key string) {
	l.mu.Lock()
	defer l.mu.Unlock()
	delete(l.keys, key)
}

func tooManyFailures(c echo.Context, wait time.Duration) error {
	c.Response().Header().Set("Retry-After", strconv.Itoa(int(math.Ceil(wait.Seconds()))))
	return c.JSON(http.StatusTooManyRequests, map[string]string{
		"error": "Too many failed sign-ins. Please try again later.",
	})
}

// RefuseBlockedIP keeps out addresses with too many wrong passwords. People who
// are signed in already are not affected.
func (h Handler) RefuseBlockedIP(next echo.HandlerFunc) echo.HandlerFunc {
	return func(c echo.Context) error {
		if wait := h.signInIPs.wait(clientIP(c)); wait > 0 {
			return tooManyFailures(c, wait)
		}
		return next(c)
	}
}

// clientIP is the address nginx saw. Unlike echo's RealIP it ignores
// X-Forwarded-For, which a client can set to look like someone new each time,
// except for what the proxies in APP_TRUSTED_PROXIES added to it. Behind any
// other proxy it is that proxy's address, shared by everyone.
func clientIP(c echo.Context) string {
	seen := c.Request().Header.Get("X-Real-IP")
	if seen == "" {
		seen = c.Request().RemoteAddr
		if host, _, err := net.SplitHostPort(seen); err == nil {
			seen = host
		}
	}
	ip, err := netip.ParseAddr(seen)
	if err != nil {
		return seen
	}
	ip = ip.Unmap()

	proxies, _ := config.TrustedProxies() // checked at startup
	trusted := func(ip netip.Addr) bool {
		return slices.ContainsFunc(proxies, func(p netip.Prefix) bool { return p.Contains(ip) })
	}
	// Each proxy adds whom it saw at the end, so go back from there.
	hops := strings.Split(strings.Join(c.Request().Header.Values("X-Forwarded-For"), ","), ",")
	for i := len(hops) - 1; i >= 0 && trusted(ip); i-- {
		hop, err := netip.ParseAddr(strings.TrimSpace(hops[i]))
		if err != nil {
			break
		}
		ip = hop.Unmap()
	}

	// One IPv6 customer has at least a /64 to pick addresses from.
	if ip.Is6() {
		return netip.PrefixFrom(ip.WithZone(""), 64).Masked().String()
	}
	return ip.String()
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
