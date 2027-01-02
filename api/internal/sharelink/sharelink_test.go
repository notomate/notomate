package sharelink

import (
	"context"
	"errors"
	"io"
	"net/http"
	"strings"
	"testing"
)

type roundTrip func(*http.Request) (*http.Response, error)

func (f roundTrip) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }

func TestResolve(t *testing.T) {
	redirects := map[string]string{
		"https://www.threads.com/share/abc":        "https://www.threads.com/@ann/post/DhX_-5?xmt=track&slof=1",
		"https://threads.net/share/abc":            "https://www.threads.com/share/abc",
		"https://vt.tiktok.com/ZS1/":               "https://www.tiktok.com/@ann.tv/video/772?_r=1&_t=track",
		"https://www.tiktok.com/t/ZS1/":            "/@ann.tv/video/772?_r=1",
		"https://vt.tiktok.com/gone/":              "https://www.tiktok.com/",
		"https://vt.tiktok.com/evil/":              "http://169.254.169.254/@a/video/1",
		"https://vt.tiktok.com/crosssite/":         "https://www.threads.com/@ann/post/1",
		"https://vt.tiktok.com/loop/":              "https://vt.tiktok.com/loop/",
		"https://www.instagram.com/share/BAK":      "https://www.instagram.com/reel/DC6_-b/?igsh=track",
		"https://instagram.com/share/p/BAK/":       "https://www.instagram.com/p/DDw/?igsh=track",
		"https://www.instagram.com/share/reel/out": "https://www.instagram.com/accounts/login/",
		"https://www.facebook.com/share/p/1Ab/":    "https://www.facebook.com/ann/posts/pfbid0Xy?rdid=track",
		"https://www.facebook.com/share/1Cd/":      "https://www.facebook.com/permalink.php?story_fbid=pfbid0Xy&id=615&rdid=track",
		"https://www.facebook.com/share/r/1Ef/":    "https://www.facebook.com/reel/772/?rdid=track",
		"https://fb.watch/abc/":                    "https://www.facebook.com/watch/?v=772&ref=track",
	}
	var requests []string
	r := NewResolver()
	r.http.Transport = roundTrip(func(req *http.Request) (*http.Response, error) {
		requests = append(requests, req.URL.String())
		res := &http.Response{StatusCode: http.StatusOK, Header: http.Header{}, Body: io.NopCloser(strings.NewReader("")), Request: req}
		if to, ok := redirects[req.URL.String()]; ok {
			res.StatusCode = http.StatusFound
			res.Header.Set("Location", to)
		} else if strings.HasSuffix(req.URL.Path, "/busy/") {
			res.StatusCode = http.StatusServiceUnavailable
		}
		return res, nil
	})

	const threads, tiktok = "https://www.threads.com/@ann/post/DhX_-5", "https://www.tiktok.com/@ann.tv/video/772"
	for _, tc := range []struct {
		in, want string
		err      error
		requests int
	}{
		{" https://www.threads.com/share/abc ", threads, nil, 1},
		{"http://www.threads.com/share/abc?x=1#y", "", ErrNotFound, 1},
		{"http://www.threads.com/share/abc", threads, nil, 1},
		{"https://threads.net/share/abc", threads, nil, 2},
		{"https://vt.tiktok.com/ZS1/", tiktok, nil, 1},
		{"https://www.tiktok.com/t/ZS1/", tiktok, nil, 1},
		{tiktok + "?_r=1", tiktok, nil, 0},
		{"https://vt.tiktok.com/gone/", "", ErrNotFound, 2},
		{"https://vt.tiktok.com/evil/", "", ErrNotFound, 1},
		{"https://vt.tiktok.com/crosssite/", "", ErrNotFound, 1},
		{"https://vt.tiktok.com/loop/", "", ErrNotFound, maxRedirects + 1},
		{"https://www.instagram.com/share/BAK", "https://www.instagram.com/reel/DC6_-b", nil, 1},
		{"https://instagram.com/share/p/BAK/", "https://www.instagram.com/p/DDw", nil, 1},
		{"https://www.instagram.com/share/reel/gone", "", ErrNotFound, 1},
		{"https://www.instagram.com/share/reel/out", "", ErrNotFound, 2},
		{"https://www.facebook.com/share/p/1Ab/", "https://www.facebook.com/ann/posts/pfbid0Xy", nil, 1},
		{"https://www.facebook.com/share/1Cd/", "https://www.facebook.com/permalink.php?id=615&story_fbid=pfbid0Xy", nil, 1},
		{"https://www.facebook.com/share/r/1Ef/", "https://www.facebook.com/reel/772", nil, 1},
		{"https://fb.watch/abc/", "https://www.facebook.com/watch/?v=772", nil, 1},
		{"https://example.com/share/abc", "", ErrUnsupported, 0},
		{"https://vt.tiktok.com.example.com/ZS1/", "", ErrUnsupported, 0},
		{"https://vt.tiktok.com:8080/ZS1/", "", ErrUnsupported, 0},
		{"https://vt.tiktok.com@example.com/ZS1/", "", ErrUnsupported, 0},
		{"file:///etc/passwd", "", ErrUnsupported, 0},
		{"", "", ErrUnsupported, 0},
	} {
		requests = nil
		got, err := r.Resolve(context.Background(), tc.in)
		if got != tc.want || !errors.Is(err, tc.err) {
			t.Errorf("%q: got %q, %v; want %q, %v", tc.in, got, err, tc.want, tc.err)
		}
		if len(requests) != tc.requests {
			t.Errorf("%q: requested %v, want %d requests", tc.in, requests, tc.requests)
		}
	}

	_, err := r.Resolve(context.Background(), "https://vt.tiktok.com/busy/")
	if err == nil || errors.Is(err, ErrNotFound) || errors.Is(err, ErrUnsupported) {
		t.Errorf("busy: got %v, want a temporary error", err)
	}
}
