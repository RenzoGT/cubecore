// Package oidc implements federatedtrial.Provider for Google and Apple with
// established libraries: go-oidc verifies tokens, go-jose signs Apple's
// client secret and golang.org/x/oauth2 runs the code exchange. The trial
// runs it only against the synthetic issuer in the tests.
package oidc

import (
	"context"
	"crypto/ecdsa"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"

	goidc "github.com/coreos/go-oidc/v3/oidc"
	"github.com/go-jose/go-jose/v4"
	"github.com/go-jose/go-jose/v4/jwt"
	"golang.org/x/oauth2"

	trial "github.com/RenzoGT/cubecore/services/api/internal/federatedtrial"
	"github.com/RenzoGT/cubecore/services/api/internal/identity"
)

// Endpoints locates one issuer. Explicit values avoid a discovery request at
// startup; compare them with the discovery document in the live trial.
type Endpoints struct {
	Issuer, AuthURL, TokenURL, JWKSURL string
	RevokeURL                          string // Apple
	EventsJWKSURL                      string // Google Cross-Account Protection
}

// Published endpoints. Google's come from its OpenID and RISC discovery
// documents, read on 2026-12-22. Apple's come from its REST API documentation;
// the marked value needs confirmation against Apple's discovery document.
var (
	GoogleEndpoints = Endpoints{
		Issuer:        "https://accounts.google.com",
		AuthURL:       "https://accounts.google.com/o/oauth2/v2/auth",
		TokenURL:      "https://oauth2.googleapis.com/token",
		JWKSURL:       "https://www.googleapis.com/oauth2/v3/certs",
		EventsJWKSURL: "https://www.googleapis.com/oauth2/v3/certs",
	}
	AppleEndpoints = Endpoints{
		Issuer:    "https://appleid.apple.com",
		AuthURL:   "https://appleid.apple.com/auth/authorize",
		TokenURL:  "https://appleid.apple.com/auth/token",
		JWKSURL:   "https://appleid.apple.com/auth/keys", // confirm in discovery
		RevokeURL: "https://appleid.apple.com/auth/revoke",
	}
)

type client struct {
	name     string
	ep       Endpoints
	conf     oauth2.Config
	http     *http.Client
	now      func() time.Time
	verifier *goidc.IDTokenVerifier
	events   *goidc.IDTokenVerifier
}

func newClient(name string, ep Endpoints, id, redirect string, scopes, algs []string, hc *http.Client, now func() time.Time) client {
	if now == nil {
		now = time.Now
	}
	c := http.Client{Timeout: 5 * time.Second}
	if hc != nil {
		c = *hc
	}
	c.Transport = outage{c.Transport}
	ctx := goidc.ClientContext(context.Background(), &c)
	eventKeys := ep.EventsJWKSURL
	if eventKeys == "" {
		eventKeys = ep.JWKSURL
	}
	return client{
		name: name, ep: ep, http: &c, now: now,
		conf: oauth2.Config{
			ClientID: id, RedirectURL: redirect, Scopes: scopes,
			Endpoint: oauth2.Endpoint{AuthURL: ep.AuthURL, TokenURL: ep.TokenURL, AuthStyle: oauth2.AuthStyleInParams},
		},
		verifier: goidc.NewVerifier(ep.Issuer, goidc.NewRemoteKeySet(ctx, ep.JWKSURL),
			&goidc.Config{ClientID: id, SupportedSigningAlgs: algs, Now: now}),
		// Security events describe the past and carry no expiry. Google
		// writes their issuer with a trailing slash, so claims compares it.
		events: goidc.NewVerifier(ep.Issuer, goidc.NewRemoteKeySet(ctx, eventKeys),
			&goidc.Config{ClientID: id, SupportedSigningAlgs: algs, Now: now, SkipExpiryCheck: true, SkipIssuerCheck: true}),
	}
}

// outage turns provider 5xx answers into transport errors, so an outage is
// never mistaken for a rejected proof.
type outage struct{ next http.RoundTripper }

func (o outage) RoundTrip(r *http.Request) (*http.Response, error) {
	next := o.next
	if next == nil {
		next = http.DefaultTransport
	}
	res, err := next.RoundTrip(r)
	if err == nil && res.StatusCode >= 500 {
		_ = res.Body.Close()
		return nil, fmt.Errorf("provider answered %d", res.StatusCode)
	}
	return res, err
}

func (c *client) ctx(ctx context.Context) context.Context {
	return context.WithValue(ctx, oauth2.HTTPClient, c.http)
}

// Issuer returns the canonical issuer used in identity bindings.
func (c *client) Issuer() string { return c.ep.Issuer }

// classify drops library errors, which may quote provider responses.
func classify(err error) error {
	var transport *url.Error
	if errors.As(err, &transport) || errors.Is(err, context.DeadlineExceeded) || errors.Is(err, context.Canceled) {
		return identity.ErrProviderUnavailable
	}
	return identity.ErrProofRejected
}

// loose accepts true or "true": Apple documents both forms.
type loose bool

func (b *loose) UnmarshalJSON(raw []byte) error {
	switch strings.Trim(string(raw), `"`) {
	case "true":
		*b = true
	case "false", "null", "":
		*b = false
	default:
		return errors.New("not a boolean")
	}
	return nil
}

type claims struct {
	AZP            string `json:"azp"`
	Email          string `json:"email"`
	EmailVerified  loose  `json:"email_verified"`
	IsPrivateEmail loose  `json:"is_private_email"`
	HD             string `json:"hd"`
	Name           string `json:"name"`
	AuthTime       int64  `json:"auth_time"`
}

func (c *client) redeem(ctx context.Context, conf oauth2.Config, r trial.Redemption, opts ...oauth2.AuthCodeOption) (trial.Assertion, claims, error) {
	var cl claims
	tok, err := conf.Exchange(c.ctx(ctx), r.Code, opts...)
	if err != nil {
		return trial.Assertion{}, cl, classify(err)
	}
	raw, _ := tok.Extra("id_token").(string)
	id, err := c.verifier.Verify(c.ctx(ctx), raw)
	if err != nil {
		return trial.Assertion{}, cl, classify(err)
	}
	// The nonce is mandatory for both providers: every request sends one.
	if r.Nonce == "" || id.Nonce != r.Nonce || id.Claims(&cl) != nil || id.IssuedAt.IsZero() {
		return trial.Assertion{}, cl, identity.ErrProofRejected
	}
	if len(id.Audience) != 1 || (cl.AZP != "" && cl.AZP != conf.ClientID) {
		return trial.Assertion{}, cl, identity.ErrProofRejected
	}
	a := trial.Assertion{
		VerifiedProof: identity.VerifiedProof{
			// go-oidc also accepts Google's scheme-less issuer. Binding the
			// configured value keeps one member per subject.
			Issuer: c.ep.Issuer, Subject: id.Subject, Provider: c.name,
			Email: cl.Email, EmailVerified: bool(cl.EmailVerified), AuthTime: id.IssuedAt,
		},
		EmailTrust: trial.EmailUnverified,
		Grant:      tok.RefreshToken,
	}
	if cl.AuthTime > 0 {
		a.ProviderAuthTime = time.Unix(cl.AuthTime, 0)
	}
	if cl.Email != "" && cl.EmailVerified {
		a.EmailTrust = trial.EmailAsserted
	}
	if a.EmailTrust != trial.EmailUnverified && c.name == identity.ProviderGoogle &&
		(strings.HasSuffix(strings.ToLower(cl.Email), "@gmail.com") || cl.HD != "") {
		a.EmailTrust = trial.EmailAuthoritative
	}
	if a.EmailTrust != trial.EmailUnverified && bool(cl.IsPrivateEmail) {
		a.EmailTrust = trial.EmailRelay
	}
	return a, cl, nil
}

// notification verifies a signed event token and decodes its payload.
func (c *client) notification(ctx context.Context, raw string, into any) (*goidc.IDToken, error) {
	tok, err := c.events.Verify(c.ctx(ctx), raw)
	if err != nil {
		return nil, classify(err)
	}
	if strings.TrimSuffix(tok.Issuer, "/") != c.ep.Issuer || tok.Claims(into) != nil {
		return nil, identity.ErrProofRejected
	}
	return tok, nil
}

// Google implements federatedtrial.Provider for Google accounts.
type Google struct{ client }

// GoogleConfig is one Google OAuth web client.
type GoogleConfig struct {
	ClientID, ClientSecret, RedirectURL string
	Endpoints                           Endpoints
	HTTP                                *http.Client
	Now                                 func() time.Time
}

// NewGoogle returns the Google adapter.
func NewGoogle(cfg GoogleConfig) *Google {
	g := &Google{newClient(identity.ProviderGoogle, cfg.Endpoints, cfg.ClientID, cfg.RedirectURL,
		[]string{goidc.ScopeOpenID, "email", "profile"}, []string{goidc.RS256}, cfg.HTTP, cfg.Now)}
	g.conf.ClientSecret = cfg.ClientSecret
	return g
}

// AuthorizationURL requests a code with state, nonce and S256 PKCE. It asks
// for auth_time, which Google returns only to verified apps that enable it.
func (g *Google) AuthorizationURL(r trial.AuthorizationRequest) string {
	opts := []oauth2.AuthCodeOption{
		goidc.Nonce(r.Nonce), oauth2.S256ChallengeOption(r.PKCEVerifier),
		oauth2.SetAuthURLParam("claims", `{"id_token":{"auth_time":{"essential":true}}}`),
	}
	if r.Interactive {
		opts = append(opts, oauth2.SetAuthURLParam("prompt", "select_account"))
	}
	return g.conf.AuthCodeURL(r.State, opts...)
}

// Redeem exchanges the code and verifies the ID token. No Google token is
// kept: the trial needs no Google API access.
func (g *Google) Redeem(ctx context.Context, r trial.Redemption) (trial.Assertion, error) {
	a, cl, err := g.redeem(ctx, g.conf, r, oauth2.VerifierOption(r.PKCEVerifier))
	a.NameHint, a.Grant = cl.Name, ""
	return a, err
}

// CheckGrant has nothing to check without a stored token.
func (g *Google) CheckGrant(context.Context, string) error { return nil }

// RevokeGrant has nothing to revoke without a stored token.
func (g *Google) RevokeGrant(context.Context, string) error { return nil }

// ParseEvents verifies a Cross-Account Protection token.
func (g *Google) ParseEvents(ctx context.Context, raw []byte) ([]trial.Event, error) {
	var body struct {
		JTI    string `json:"jti"`
		Events map[string]struct {
			Subject struct{ Iss, Sub string } `json:"subject"`
			Reason  string                    `json:"reason"`
		} `json:"events"`
	}
	tok, err := g.notification(ctx, string(raw), &body)
	if err != nil {
		return nil, err
	}
	var out []trial.Event
	for uri, e := range body.Events {
		typ, ok := map[string]trial.EventType{
			"https://schemas.openid.net/secevent/risc/event-type/sessions-revoked": trial.EventSessionsRevoked,
			"https://schemas.openid.net/secevent/oauth/event-type/tokens-revoked":  trial.EventConsentRevoked,
			"https://schemas.openid.net/secevent/risc/event-type/account-disabled": trial.EventAccountDisabled,
			"https://schemas.openid.net/secevent/risc/event-type/account-enabled":  trial.EventAccountEnabled,
		}[uri]
		if !ok || strings.TrimSuffix(e.Subject.Iss, "/") != g.ep.Issuer || e.Subject.Sub == "" {
			continue // verification pings and events that need no action
		}
		if typ == trial.EventAccountDisabled && e.Reason == "hijacking" {
			typ = trial.EventAccountHijacked
		}
		out = append(out, trial.Event{ID: body.JTI, Type: typ, Issuer: g.ep.Issuer, Subject: e.Subject.Sub, OccurredAt: tok.IssuedAt})
	}
	return out, nil
}

// Apple implements federatedtrial.Provider for Sign in with Apple on the web.
type Apple struct {
	client
	cfg AppleConfig
}

// AppleConfig is one Services ID with its signing key.
type AppleConfig struct {
	ServicesID, TeamID, KeyID, RedirectURL string
	Key                                    *ecdsa.PrivateKey
	Endpoints                              Endpoints
	HTTP                                   *http.Client
	Now                                    func() time.Time
}

// NewApple returns the Apple adapter.
func NewApple(cfg AppleConfig) *Apple {
	return &Apple{cfg: cfg, client: newClient(trial.ProviderApple, cfg.Endpoints, cfg.ServicesID, cfg.RedirectURL,
		// Apple's prose names ES256. Accept both until the live key set is read.
		[]string{"name", "email"}, []string{goidc.RS256, goidc.ES256}, cfg.HTTP, cfg.Now)}
}

// AuthorizationURL uses form_post, which Apple requires with any scope. Its
// documentation lists no PKCE parameter, so none is sent: the nonce and the
// signed client secret bind the code instead.
func (a *Apple) AuthorizationURL(r trial.AuthorizationRequest) string {
	return a.conf.AuthCodeURL(r.State, goidc.Nonce(r.Nonce), oauth2.SetAuthURLParam("response_mode", "form_post"))
}

// secretTTL is far below Apple's six-month limit. A secret is made per call.
const secretTTL = 5 * time.Minute

func (a *Apple) secret() (string, error) {
	s, err := jose.NewSigner(jose.SigningKey{Algorithm: jose.ES256, Key: jose.JSONWebKey{Key: a.cfg.Key, KeyID: a.cfg.KeyID}}, nil)
	if err != nil {
		return "", errors.New("apple client secret: unusable signing key")
	}
	now := a.now()
	return jwt.Signed(s).Claims(jwt.Claims{
		Issuer: a.cfg.TeamID, Subject: a.cfg.ServicesID, Audience: jwt.Audience{a.ep.Issuer},
		IssuedAt: jwt.NewNumericDate(now), Expiry: jwt.NewNumericDate(now.Add(secretTTL)),
	}).Serialize()
}

func (a *Apple) authed() (oauth2.Config, error) {
	conf := a.conf
	secret, err := a.secret()
	conf.ClientSecret = secret
	return conf, err
}

// Redeem exchanges the code and keeps Apple's refresh token for the daily
// check and for revocation at unlink or account deletion.
func (a *Apple) Redeem(ctx context.Context, r trial.Redemption) (trial.Assertion, error) {
	conf, err := a.authed()
	if err != nil {
		return trial.Assertion{}, err
	}
	as, _, err := a.redeem(ctx, conf, r)
	return as, err
}

// CheckGrant validates the refresh token. Apple allows this about once a day.
func (a *Apple) CheckGrant(ctx context.Context, grant string) error {
	conf, err := a.authed()
	if err != nil {
		return err
	}
	_, err = conf.TokenSource(a.ctx(ctx), &oauth2.Token{RefreshToken: grant}).Token()
	var answer *oauth2.RetrieveError
	switch {
	case err == nil:
		return nil
	case errors.As(err, &answer) && answer.ErrorCode == "invalid_grant":
		return trial.ErrGrantRevoked
	}
	return identity.ErrProviderUnavailable // including our own misconfiguration
}

// RevokeGrant withdraws the authorization. Apple answers 200 again for a
// token that is already invalid, so a retry is safe.
func (a *Apple) RevokeGrant(ctx context.Context, grant string) error {
	secret, err := a.secret()
	if err != nil {
		return err
	}
	form := url.Values{
		"client_id": {a.cfg.ServicesID}, "client_secret": {secret},
		"token": {grant}, "token_type_hint": {"refresh_token"},
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, a.ep.RevokeURL, strings.NewReader(form.Encode()))
	if err != nil {
		return identity.ErrProviderUnavailable
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	res, err := a.http.Do(req)
	if err != nil {
		return identity.ErrProviderUnavailable
	}
	defer res.Body.Close()
	_, _ = io.Copy(io.Discard, io.LimitReader(res.Body, 4096))
	if res.StatusCode != http.StatusOK {
		return identity.ErrProviderUnavailable
	}
	return nil
}

// ParseEvents verifies {"payload":"<JWS>"} from Apple's server notifications.
func (a *Apple) ParseEvents(ctx context.Context, raw []byte) ([]trial.Event, error) {
	var envelope struct {
		Payload string `json:"payload"`
	}
	if json.Unmarshal(raw, &envelope) != nil {
		return nil, identity.ErrProofRejected
	}
	var body struct {
		JTI    string          `json:"jti"`
		Events json.RawMessage `json:"events"`
	}
	if _, err := a.notification(ctx, envelope.Payload, &body); err != nil {
		return nil, err
	}
	// The documentation shows an object. Accept a JSON string as well until a
	// real notification has been observed.
	var quoted string
	if json.Unmarshal(body.Events, &quoted) == nil {
		body.Events = json.RawMessage(quoted)
	}
	var e struct {
		Type string `json:"type"`
		Sub  string `json:"sub"`
		Time int64  `json:"event_time"`
	}
	if json.Unmarshal(body.Events, &e) != nil || e.Sub == "" {
		return nil, identity.ErrProofRejected
	}
	typ, ok := map[string]trial.EventType{
		"consent-revoked": trial.EventConsentRevoked,
		"account-deleted": trial.EventAccountDeleted,
		"account-delete":  trial.EventAccountDeleted, // older spelling
		"email-disabled":  trial.EventEmailDisabled,
		"email-enabled":   trial.EventEmailEnabled,
	}[e.Type]
	if !ok {
		return nil, nil
	}
	at := time.Unix(e.Time, 0)
	if e.Time > 1e11 { // milliseconds
		at = time.UnixMilli(e.Time)
	}
	return []trial.Event{{ID: body.JTI, Type: typ, Issuer: a.ep.Issuer, Subject: e.Sub, OccurredAt: at}}, nil
}

var (
	_ trial.Provider = (*Google)(nil)
	_ trial.Provider = (*Apple)(nil)
)
