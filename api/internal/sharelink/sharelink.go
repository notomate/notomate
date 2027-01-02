// Package sharelink turns the short links the Threads, TikTok, Instagram
// and Facebook apps copy into the full post URLs the embed blocks need. Browsers cannot do this
// themselves: the redirects carry no CORS headers.
package sharelink

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"time"
)

var (
	// ErrUnsupported means the URL is not a Threads, TikTok, Instagram or Facebook link.
	ErrUnsupported = errors.New("not a Threads, TikTok, Instagram or Facebook link")
	// ErrNotFound means the link does not lead to a post, e.g. because the
	// post was deleted.
	ErrNotFound = errors.New("the link does not lead to a post")
)

const maxRedirects = 5

type site struct {
	hosts map[string]bool
	post  *regexp.Regexp
	// query names the parameters that are part of a post's URL.
	query []string
}

var sites = []site{
	{
		hosts: map[string]bool{
			"threads.com": true, "www.threads.com": true,
			"threads.net": true, "www.threads.net": true,
		},
		post: regexp.MustCompile(`^/@[^/]+/post/[A-Za-z0-9_-]+`),
	},
	{
		hosts: map[string]bool{
			"tiktok.com": true, "www.tiktok.com": true, "m.tiktok.com": true,
			"vt.tiktok.com": true, "vm.tiktok.com": true,
		},
		post: regexp.MustCompile(`^/@[^/]*/video/\d+`),
	},
	{
		hosts: map[string]bool{
			"instagram.com": true, "www.instagram.com": true,
		},
		post: regexp.MustCompile(`^/(?:p|reels?|tv)/[A-Za-z0-9_-]+`),
	},
	{
		hosts: map[string]bool{
			"facebook.com": true, "www.facebook.com": true, "m.facebook.com": true,
			"web.facebook.com": true, "fb.watch": true,
		},
		post:  regexp.MustCompile(`^/(?:reel/\d+|[^/]+/(?:posts|videos|photos)/.*\w|(?:permalink|story|photo)\.php|photo/?$|watch/?$)`),
		query: []string{"story_fbid", "id", "fbid", "v"},
	},
}

type Resolver struct {
	http *http.Client
}

func NewResolver() *Resolver {
	return &Resolver{http: &http.Client{
		Timeout: 10 * time.Second,
		// Resolve checks every hop before requesting it.
		CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
	}}
}

// Resolve follows a share link to its post and returns the post's URL without
// tracking parameters. It only ever requests hosts of the site the link
// belongs to, so callers cannot use it to reach other servers.
func (r *Resolver) Resolve(ctx context.Context, raw string) (string, error) {
	u, err := url.Parse(strings.TrimSpace(raw))
	if err != nil {
		return "", ErrUnsupported
	}
	s := siteOf(u)
	if s == nil {
		return "", ErrUnsupported
	}
	for range maxRedirects + 1 {
		if path := s.post.FindString(u.EscapedPath()); path != "" {
			return "https://" + strings.ToLower(u.Host) + path + s.queryOf(u), nil
		}
		if u, err = r.next(ctx, u); err != nil {
			return "", err
		}
		if siteOf(u) != s {
			return "", ErrNotFound
		}
	}
	return "", ErrNotFound
}

// queryOf returns the part of u's query that names the post, with its "?".
func (s *site) queryOf(u *url.URL) string {
	kept := url.Values{}
	for _, name := range s.query {
		if v := u.Query().Get(name); v != "" {
			kept.Set(name, v)
		}
	}
	if len(kept) == 0 {
		return ""
	}
	return "?" + kept.Encode()
}

// siteOf returns the site a URL belongs to, or nil. Hosts must match exactly,
// which also rejects explicit ports.
func siteOf(u *url.URL) *site {
	if u.Scheme != "https" && u.Scheme != "http" {
		return nil
	}
	for i := range sites {
		if sites[i].hosts[strings.ToLower(u.Host)] {
			return &sites[i]
		}
	}
	return nil
}

// next requests u and returns where it redirects to.
func (r *Resolver) next(ctx context.Context, u *url.URL) (*url.URL, error) {
	target := url.URL{Scheme: "https", Host: u.Host, Path: u.Path, RawPath: u.RawPath, RawQuery: u.RawQuery}
	// The default Go User-Agent is deliberate: Threads and Instagram answer
	// browsers with a page that redirects in JavaScript instead of a Location
	// header.
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, target.String(), nil)
	if err != nil {
		return nil, err
	}
	res, err := r.http.Do(req)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	if res.StatusCode == http.StatusTooManyRequests || res.StatusCode >= 500 {
		return nil, fmt.Errorf("%s answered %s", u.Host, res.Status)
	}
	location, err := res.Location()
	if err != nil {
		return nil, ErrNotFound
	}
	return location, nil
}
