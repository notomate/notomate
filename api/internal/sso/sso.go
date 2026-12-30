// Package sso signs people in with their account at another service: Google,
// GitHub, or any OpenID Connect server. It only learns who they are; the tokens
// it gets for that are not kept.
package sso

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/coreos/go-oidc/v3/oidc"
	"github.com/notomate/notomate/internal/config"
	"golang.org/x/oauth2"
)

const (
	Google = "google"
	GitHub = "github"
	OIDC   = "oidc"

	googleIssuer = "https://accounts.google.com"
	githubIssuer = "https://github.com"
)

// The services are slow at worst, and someone is waiting.
var httpClient = &http.Client{Timeout: 10 * time.Second}

// Profile is what a service says about the person who signed in there.
type Profile struct {
	// Subject never changes, unlike the rest.
	Subject  string
	Email    string
	Username string
	Name     string
}

// Label is what tells this account from the person's others.
func (p Profile) Label() string {
	for _, s := range []string{p.Email, p.Username, p.Name} {
		if s != "" {
			return s
		}
	}
	return p.Subject
}

// Flow holds the one-time values of one trip to a service. They must come back
// from the same browser.
type Flow struct {
	RedirectURI string
	State       string
	Nonce       string
	Verifier    string
	// Linking adds an account to a signed-in user, who may have another one
	// open at the same service.
	Linking bool
}

// Provider is one service people can sign in with.
type Provider struct {
	ID   string
	Name string
	// Issuer names the service in stored identities. Pointing the server at
	// another one must not let its users in as those of the first.
	Issuer string

	clientID     string
	clientSecret string

	mu         sync.Mutex
	discovered *oidc.Provider

	githubAuth oauth2.Endpoint
	githubAPI  string
}

// FromConfig returns the services that are set up, in display order.
func FromConfig() []*Provider {
	get := func(key string) string { return strings.TrimSpace(config.C.GetString(key)) }

	var providers []*Provider
	for _, p := range []*Provider{
		{ID: Google, Name: "Google", Issuer: googleIssuer, clientID: get(config.AUTH_GOOGLE_CLIENT_ID), clientSecret: get(config.AUTH_GOOGLE_CLIENT_SECRET)},
		NewGitHub(get(config.AUTH_GITHUB_CLIENT_ID), get(config.AUTH_GITHUB_CLIENT_SECRET), githubIssuer, "https://api.github.com"),
		{ID: OIDC, Name: get(config.AUTH_OIDC_NAME), Issuer: get(config.AUTH_OIDC_ISSUER), clientID: get(config.AUTH_OIDC_CLIENT_ID), clientSecret: get(config.AUTH_OIDC_CLIENT_SECRET)},
	} {
		if p.clientID == "" && p.clientSecret == "" && (p.ID != OIDC || p.Issuer == "") {
			continue
		}
		if p.clientID == "" || p.clientSecret == "" || p.Issuer == "" {
			log.Printf("Sign-in with %s is off: some of its AUTH_%s_* settings are missing", p.Name, strings.ToUpper(p.ID))
			continue
		}
		providers = append(providers, p)
	}
	return providers
}

// NewGitHub returns GitHub, or a server that answers like it.
func NewGitHub(clientID, clientSecret, webURL, apiURL string) *Provider {
	return &Provider{
		ID: GitHub, Name: "GitHub", Issuer: githubIssuer,
		clientID: clientID, clientSecret: clientSecret,
		githubAuth: oauth2.Endpoint{
			AuthURL:   webURL + "/login/oauth/authorize",
			TokenURL:  webURL + "/login/oauth/access_token",
			AuthStyle: oauth2.AuthStyleInParams,
		},
		githubAPI: apiURL,
	}
}

// discover reads the OpenID Connect server's settings, once it answers.
func (p *Provider) discover(ctx context.Context) (*oidc.Provider, error) {
	p.mu.Lock()
	defer p.mu.Unlock()
	if p.discovered == nil {
		found, err := oidc.NewProvider(ctx, p.Issuer)
		if err != nil {
			return nil, err
		}
		p.discovered = found
	}
	return p.discovered, nil
}

func (p *Provider) oauth(ctx context.Context, redirectURI string) (*oauth2.Config, *oidc.Provider, error) {
	c := &oauth2.Config{ClientID: p.clientID, ClientSecret: p.clientSecret, RedirectURL: redirectURI}
	if p.ID == GitHub {
		c.Endpoint = p.githubAuth
		c.Scopes = []string{"read:user", "user:email"}
		return c, nil, nil
	}
	server, err := p.discover(ctx)
	if err != nil {
		return nil, nil, err
	}
	c.Endpoint = server.Endpoint()
	c.Scopes = []string{oidc.ScopeOpenID, "profile", "email"}
	return c, server, nil
}

// AuthURL is where to send the browser.
func (p *Provider) AuthURL(ctx context.Context, f Flow) (string, error) {
	c, _, err := p.oauth(oidc.ClientContext(ctx, httpClient), f.RedirectURI)
	if err != nil {
		return "", err
	}
	opts := []oauth2.AuthCodeOption{oauth2.S256ChallengeOption(f.Verifier)}
	if p.ID != GitHub {
		opts = append(opts, oidc.Nonce(f.Nonce))
	}
	// People with several accounts must be able to pick one. Not every OpenID
	// Connect server knows select_account, but they all know login.
	if p.ID != OIDC {
		opts = append(opts, oauth2.SetAuthURLParam("prompt", "select_account"))
	} else if f.Linking {
		opts = append(opts, oauth2.SetAuthURLParam("prompt", "login"))
	}
	return c.AuthCodeURL(f.State, opts...), nil
}

// Identify trades the code the browser came back with for who the person is.
func (p *Provider) Identify(ctx context.Context, f Flow, code string) (Profile, error) {
	ctx = oidc.ClientContext(ctx, httpClient)
	c, server, err := p.oauth(ctx, f.RedirectURI)
	if err != nil {
		return Profile{}, err
	}
	token, err := c.Exchange(ctx, code, oauth2.VerifierOption(f.Verifier))
	if err != nil {
		return Profile{}, err
	}
	var profile Profile
	if p.ID == GitHub {
		profile, err = p.githubProfile(ctx, token)
	} else {
		profile, err = p.oidcProfile(ctx, server, token, f.Nonce)
	}
	if err == nil && (profile.Subject == "" || len(profile.Subject) > 255) {
		err = errors.New("the service did not say who signed in")
	}
	return profile, err
}

type oidcClaims struct {
	Email             string `json:"email"`
	Name              string `json:"name"`
	PreferredUsername string `json:"preferred_username"`
}

func (p *Provider) oidcProfile(ctx context.Context, server *oidc.Provider, token *oauth2.Token, nonce string) (Profile, error) {
	raw, ok := token.Extra("id_token").(string)
	if !ok {
		return Profile{}, errors.New("the service sent no id_token")
	}
	idToken, err := server.VerifierContext(ctx, &oidc.Config{ClientID: p.clientID}).Verify(ctx, raw)
	if err != nil {
		return Profile{}, err
	}
	if idToken.Nonce != nonce {
		return Profile{}, errors.New("the id_token is for another sign-in")
	}
	var claims oidcClaims
	if err := idToken.Claims(&claims); err != nil {
		return Profile{}, err
	}
	// Some servers keep the rest out of the id_token.
	if claims.Email == "" && server.UserInfoEndpoint() != "" {
		info, err := server.UserInfo(ctx, oauth2.StaticTokenSource(token))
		if err != nil {
			return Profile{}, err
		}
		if info.Subject != idToken.Subject {
			return Profile{}, errors.New("userinfo is about someone else")
		}
		if err := info.Claims(&claims); err != nil {
			return Profile{}, err
		}
	}
	return Profile{Subject: idToken.Subject, Email: claims.Email, Username: claims.PreferredUsername, Name: claims.Name}, nil
}

func (p *Provider) githubProfile(ctx context.Context, token *oauth2.Token) (Profile, error) {
	var user struct {
		ID    int64  `json:"id"`
		Login string `json:"login"`
		Name  string `json:"name"`
	}
	if err := p.githubGet(ctx, token, "/user", &user); err != nil {
		return Profile{}, err
	}
	if user.ID == 0 {
		return Profile{}, errors.New("GitHub sent no user id")
	}
	// The email in /user is the public one, which most people leave empty.
	var emails []struct {
		Email    string `json:"email"`
		Primary  bool   `json:"primary"`
		Verified bool   `json:"verified"`
	}
	if err := p.githubGet(ctx, token, "/user/emails", &emails); err != nil {
		return Profile{}, err
	}
	profile := Profile{Subject: strconv.FormatInt(user.ID, 10), Username: user.Login, Name: user.Name}
	for _, e := range emails {
		if e.Primary && e.Verified {
			profile.Email = e.Email
		}
	}
	return profile, nil
}

func (p *Provider) githubGet(ctx context.Context, token *oauth2.Token, path string, out any) error {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, p.githubAPI+path, nil)
	if err != nil {
		return err
	}
	req.Header.Set("Accept", "application/vnd.github+json")
	token.SetAuthHeader(req)
	res, err := httpClient.Do(req)
	if err != nil {
		return err
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		return fmt.Errorf("GitHub %s: %s", path, res.Status)
	}
	return json.NewDecoder(io.LimitReader(res.Body, 1<<20)).Decode(out)
}
