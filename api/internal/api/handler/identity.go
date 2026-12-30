package handler

import (
	"context"
	"crypto/hmac"
	"errors"
	"log"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	"github.com/labstack/echo/v4"
	"github.com/notomate/notomate/internal/api/auth"
	"github.com/notomate/notomate/internal/config"
	"github.com/notomate/notomate/internal/model"
	"github.com/notomate/notomate/internal/sso"
	"github.com/notomate/notomate/internal/util"
	"golang.org/x/oauth2"
	"gorm.io/gorm"
)

// Signing in with an account at another service, and linking such accounts to a
// user. An account is never linked just because its email matches: emails here
// are not verified, so that would let one person into another's notes.

// providerError is why a sign-in or link did not happen. The web app has a text
// for each.
type providerError string

func (e providerError) Error() string { return string(e) }

const (
	errProviderCancelled      providerError = "cancelled"
	errProviderExpired        providerError = "expired"
	errProviderFailed         providerError = "failed"
	errProviderDisabled       providerError = "disabled"
	errProviderSignUpDisabled providerError = "signup_disabled"
	errProviderOwnerFirst     providerError = "owner_first"
	errProviderNoEmail        providerError = "no_email"
	errProviderEmailTaken     providerError = "email_taken"
	errProviderLinkedToOther  providerError = "linked_to_other"
)

const maxDerivedName = 100

type signInProvider struct {
	ID   string `json:"id"`
	Name string `json:"name"`
}

type identityResponse struct {
	model.UserIdentity
	ProviderName string `json:"provider_name"`
}

type listIdentitiesResponse struct {
	HasPassword bool               `json:"has_password"`
	Identities  []identityResponse `json:"identities"`
}

func (h Handler) findProvider(id string) *sso.Provider {
	for _, p := range h.signInWith {
		if p.ID == id {
			return p
		}
	}
	return nil
}

// ListSignInProviders tells the sign-in page which buttons to show.
func (h Handler) ListSignInProviders(c echo.Context) error {
	res := make([]signInProvider, 0, len(h.signInWith))
	for _, p := range h.signInWith {
		res = append(res, signInProvider{ID: p.ID, Name: p.Name})
	}
	return c.JSON(http.StatusOK, res)
}

// StartProviderSignIn returns the URL that signs the browser in.
func (h Handler) StartProviderSignIn(c echo.Context) error {
	var req struct {
		Next string `json:"next"`
	}
	if err := c.Bind(&req); err != nil {
		return echo.NewHTTPError(http.StatusBadRequest, "invalid request")
	}
	flow := auth.ProviderFlow{}
	// Only the OAuth consent page sends people to sign in and expects them back.
	if strings.HasPrefix(req.Next, "/oauth/authorize?") && len(req.Next) <= 2048 {
		flow.Next = req.Next
	}
	return h.startFlow(c, flow)
}

// StartLinkIdentity returns the URL that links an account to the signed-in user.
func (h Handler) StartLinkIdentity(c echo.Context) error {
	user, err := h.identityOwner(c)
	if err != nil {
		return err
	}
	return h.startFlow(c, auth.ProviderFlow{LinkUserID: user.ID, LinkStamp: auth.SessionStamp(*user), Flow: sso.Flow{Linking: true}})
}

func (h Handler) startFlow(c echo.Context, flow auth.ProviderFlow) error {
	p := h.findProvider(c.Param("provider"))
	if p == nil {
		return echo.NewHTTPError(http.StatusNotFound, "unknown provider")
	}
	flow.Provider = p.ID
	flow.State = oauth2.GenerateVerifier()
	flow.Nonce = oauth2.GenerateVerifier()
	flow.Verifier = oauth2.GenerateVerifier()
	flow.RedirectURI = oauthPublicBaseURL(c) + flowCookiePath() + p.ID + "/callback"

	target, err := p.AuthURL(c.Request().Context(), flow.Flow)
	if err != nil {
		log.Printf("Sign-in with %s: %v", p.Name, err)
		return echo.NewHTTPError(http.StatusBadGateway, p.Name+" could not be reached")
	}
	cookie, err := auth.CreateFlowCookie(flow, flowCookiePath(), isHTTPSURL(flow.RedirectURI))
	if err != nil {
		return echo.NewHTTPError(http.StatusInternalServerError, "failed to start the sign-in")
	}
	c.SetCookie(cookie)
	c.Response().Header().Set("Cache-Control", "no-store")
	return c.JSON(http.StatusOK, map[string]string{"url": target})
}

func flowCookiePath() string {
	return strings.TrimRight(config.C.GetString(config.SERVER_API_ROOT_PATH), "/") + "/auth/"
}

func isHTTPSURL(u string) bool { return strings.HasPrefix(u, "https://") }

// ProviderCallback is where the other service sends the browser back to. It
// always ends on a page of the web app.
func (h Handler) ProviderCallback(c echo.Context) error {
	c.Response().Header().Set("Cache-Control", "no-store")
	page, query := "/signin", url.Values{}
	fail := func(err error) error {
		var reason providerError
		if !errors.As(err, &reason) {
			log.Printf("Sign-in with %s: %v", c.Param("provider"), err)
			reason = errProviderFailed
		}
		query.Set("error", string(reason))
		return c.Redirect(http.StatusSeeOther, page+"?"+query.Encode())
	}

	flow, err := auth.FlowFromRequest(c.Request())
	p := h.findProvider(c.Param("provider"))
	if err != nil || p == nil || flow.Provider != p.ID || !hmac.Equal([]byte(flow.State), []byte(c.QueryParam("state"))) {
		return fail(errProviderExpired)
	}
	c.SetCookie(auth.ClearFlowCookie(flowCookiePath()))
	if flow.LinkUserID != "" {
		page = "/account/account"
	} else if flow.Next != "" {
		// Trying again must still lead to the consent page.
		query.Set("next", flow.Next)
	}

	if reason := c.QueryParam("error"); reason == "access_denied" {
		return fail(errProviderCancelled)
	} else if reason != "" {
		return fail(errors.New("the service answered " + strconv.Quote(reason)))
	}
	profile, err := p.Identify(c.Request().Context(), flow.Flow, c.QueryParam("code"))
	if err != nil {
		return fail(err)
	}

	if flow.LinkUserID != "" {
		if err := h.linkIdentity(p, profile, flow); err != nil {
			return fail(err)
		}
		return c.Redirect(http.StatusSeeOther, page+"?"+url.Values{"linked": {p.Name}}.Encode())
	}

	user, err := h.userOfProfile(p, profile)
	if err != nil {
		return fail(err)
	}
	cookie, err := auth.CreateUserCookie(user, c.Request())
	if err != nil {
		return fail(err)
	}
	// This request comes from the other service, so only our own URL tells.
	cookie.Secure = isHTTPSURL(flow.RedirectURI)
	c.SetCookie(cookie)
	if flow.Next != "" {
		return c.Redirect(http.StatusSeeOther, flow.Next)
	}
	return c.Redirect(http.StatusSeeOther, "/")
}

func newIdentity(p *sso.Provider, profile sso.Profile, userID string) model.UserIdentity {
	return model.UserIdentity{
		ID:        util.NewId(),
		UserID:    userID,
		Provider:  p.ID,
		Issuer:    p.Issuer,
		Subject:   profile.Subject,
		Label:     truncate(profile.Label(), 255),
		CreatedAt: time.Now().UTC().Format(time.RFC3339),
	}
}

func (h Handler) linkIdentity(p *sso.Provider, profile sso.Profile, flow auth.ProviderFlow) error {
	user, err := h.db.FindUserByID(flow.LinkUserID)
	if err != nil || user.Disabled || !hmac.Equal([]byte(flow.LinkStamp), []byte(auth.SessionStamp(user))) {
		return errProviderExpired
	}
	existing, err := h.db.FindUserIdentity(p.Issuer, profile.Subject)
	if err == nil {
		if existing.UserID != user.ID {
			return errProviderLinkedToOther
		}
		return nil
	}
	if !errors.Is(err, gorm.ErrRecordNotFound) {
		return err
	}
	return h.db.CreateUserIdentity(newIdentity(p, profile, user.ID))
}

// userOfProfile returns the user the account signs in, or signs them up.
func (h Handler) userOfProfile(p *sso.Provider, profile sso.Profile) (model.User, error) {
	identity, err := h.db.FindUserIdentity(p.Issuer, profile.Subject)
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return h.signUpWith(p, profile)
	}
	if err != nil {
		return model.User{}, err
	}
	user, err := h.db.FindUserByID(identity.UserID)
	if err != nil {
		return model.User{}, err
	}
	if user.Disabled {
		return model.User{}, errProviderDisabled
	}
	return user, nil
}

func (h Handler) signUpWith(p *sso.Provider, profile sso.Profile) (model.User, error) {
	if config.C.GetBool(config.APP_DISABLE_SIGNUP) {
		return model.User{}, errProviderSignUpDisabled
	}
	users, err := h.db.FindUsers(model.UserFilter{})
	if err != nil {
		return model.User{}, err
	}
	// Whoever is first owns the instance, and must be able to sign in when the
	// other service is gone.
	if len(users) == 0 {
		return model.User{}, errProviderOwnerFirst
	}
	if profile.Email == "" || len(profile.Email) > 255 {
		return model.User{}, errProviderNoEmail
	}
	names := make(map[string]bool, len(users))
	for _, u := range users {
		if strings.EqualFold(u.Email, profile.Email) {
			return model.User{}, errProviderEmailTaken
		}
		names[strings.ToLower(u.Name)] = true
	}

	id := util.NewId()
	user := model.User{
		ID:        id,
		Name:      freeUsername(profile, names),
		Email:     profile.Email,
		Role:      model.RoleUser,
		CreatedBy: id,
		CreatedAt: time.Now().UTC().String(),
	}
	tx, err := h.db.Begin(context.Background())
	if err != nil {
		return model.User{}, err
	}
	if err := errors.Join(tx.CreateUser(user), tx.CreateUserIdentity(newIdentity(p, profile, id))); err != nil {
		_ = tx.Rollback()
		return model.User{}, err
	}
	return user, tx.Commit()
}

// freeUsername picks a name nobody has. taken holds the names in lower case.
func freeUsername(profile sso.Profile, taken map[string]bool) string {
	name := "user"
	local, _, _ := strings.Cut(profile.Email, "@")
	username, _, _ := strings.Cut(profile.Username, "@")
	for _, s := range []string{username, profile.Name, local} {
		// Like the sign-up form, which wants three characters.
		if s = strings.TrimSpace(s); len([]rune(s)) >= 3 {
			name = truncate(s, maxDerivedName)
			break
		}
	}
	free := name
	for i := 2; taken[strings.ToLower(free)]; i++ {
		free = name + "-" + strconv.Itoa(i)
	}
	return free
}

func truncate(s string, runes int) string {
	if r := []rune(s); len(r) > runes {
		return string(r[:runes])
	}
	return s
}

// identityOwner returns the signed-in user when the path is about them. API keys
// don't count: they must not be able to open a way into the account.
func (h Handler) identityOwner(c echo.Context) (*model.User, error) {
	cookie, err := c.Cookie("token")
	if err != nil {
		return nil, echo.NewHTTPError(http.StatusUnauthorized, "missing or invalid token")
	}
	user, err := auth.UserFromCookie(cookie, h.db.FindUserByID)
	if err != nil {
		return nil, echo.NewHTTPError(http.StatusUnauthorized, "invalid token")
	}
	if user.ID != c.Param("id") {
		return nil, echo.NewHTTPError(http.StatusForbidden, "you can only manage your own linked accounts")
	}
	return user, nil
}

func (h Handler) ListIdentities(c echo.Context) error {
	user, err := h.identityOwner(c)
	if err != nil {
		return err
	}
	identities, err := h.db.FindUserIdentities(user.ID)
	if err != nil {
		return echo.NewHTTPError(http.StatusInternalServerError, "failed to fetch linked accounts")
	}
	res := listIdentitiesResponse{HasPassword: user.PasswordHash != "", Identities: make([]identityResponse, 0, len(identities))}
	for _, i := range identities {
		item := identityResponse{UserIdentity: i, ProviderName: i.Provider}
		if h.canSignIn(i) {
			item.ProviderName = h.findProvider(i.Provider).Name
		}
		res.Identities = append(res.Identities, item)
	}
	return c.JSON(http.StatusOK, res)
}

// canSignIn reports whether the identity's service is still set up.
func (h Handler) canSignIn(i model.UserIdentity) bool {
	p := h.findProvider(i.Provider)
	return p != nil && p.Issuer == i.Issuer
}

// DeleteIdentity unlinks an account, unless the user could not sign in without it.
func (h Handler) DeleteIdentity(c echo.Context) error {
	user, err := h.identityOwner(c)
	if err != nil {
		return err
	}
	identities, err := h.db.FindUserIdentities(user.ID)
	if err != nil {
		return echo.NewHTTPError(http.StatusInternalServerError, "failed to fetch linked accounts")
	}
	found, wayIn := false, user.PasswordHash != ""
	for _, i := range identities {
		if i.ID == c.Param("identityId") {
			found = true
		} else if h.canSignIn(i) {
			wayIn = true
		}
	}
	if !found {
		return echo.NewHTTPError(http.StatusNotFound, "linked account not found")
	}
	if !wayIn {
		return echo.NewHTTPError(http.StatusConflict, "Set a password first: this is your only way to sign in.")
	}
	if err := h.db.DeleteUserIdentity(c.Param("identityId")); err != nil {
		return echo.NewHTTPError(http.StatusInternalServerError, "failed to unlink the account")
	}
	return c.NoContent(http.StatusNoContent)
}
