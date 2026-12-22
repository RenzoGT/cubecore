package oidc

import (
	"context"
	"encoding/json"
	"strings"
	"testing"
	"time"

	"github.com/go-jose/go-jose/v4"
	"github.com/go-jose/go-jose/v4/jwt"

	trial "github.com/RenzoGT/cubecore/services/api/internal/federatedtrial"
	"github.com/RenzoGT/cubecore/services/api/internal/identity"
)

const callback = "https://cubecore.test/auth/federated/x/callback"

var bg = context.Background()

func TestGoogleRequestAndRedeem(t *testing.T) {
	i := startIDP(t, newGoogleIDP("https://google.test", time.Now))
	g := googleFor(i, callback)
	r := approve(t, i, g)
	q := i.lastReq
	if q.Get("response_type") != "code" || q.Get("code_challenge_method") != "S256" || q.Get("code_challenge") == "" ||
		q.Get("scope") != "openid email profile" || q.Get("redirect_uri") != callback || q.Get("prompt") != "" ||
		strings.Contains(q.Encode(), request.PKCEVerifier) || strings.Contains(q.Encode(), "offline") {
		t.Fatalf("request %v", q)
	}
	a, err := g.Redeem(bg, r)
	if err != nil {
		t.Fatal(err)
	}
	if a.Subject != "g-ada" || a.Issuer != "https://google.test" || a.Provider != identity.ProviderGoogle || a.NameHint != "Ada Cuber" ||
		a.EmailTrust != trial.EmailAsserted || !a.ProviderAuthTime.IsZero() || a.Grant != "" || time.Since(a.AuthTime) > time.Minute {
		t.Fatalf("assertion %+v", a)
	}
	if _, err := g.Redeem(bg, r); err != identity.ErrProofRejected {
		t.Fatalf("replayed code: %v", err)
	}
	r = approve(t, i, g)
	r.PKCEVerifier = strings.Repeat("x", 43)
	if _, err := g.Redeem(bg, r); err != identity.ErrProofRejected {
		t.Fatalf("wrong verifier: %v", err)
	}
	in := request
	in.Interactive = true
	if !strings.Contains(g.AuthorizationURL(in), "prompt=select_account") {
		t.Fatal("linking must be interactive")
	}
}

func TestTokenChecks(t *testing.T) {
	for name, tamper := range map[string]func(map[string]any){
		"issuer":         func(c map[string]any) { c["iss"] = "https://evil.test" },
		"audience":       func(c map[string]any) { c["aud"] = "another-client" },
		"two audiences":  func(c map[string]any) { c["aud"] = []string{c["aud"].(string), "another-client"} },
		"azp":            func(c map[string]any) { c["azp"] = "another-client" },
		"expired":        func(c map[string]any) { c["exp"] = time.Now().Add(-time.Second).Unix() },
		"nonce":          func(c map[string]any) { c["nonce"] = "other" },
		"missing nonce":  func(c map[string]any) { delete(c, "nonce") },
		"missing iat":    func(c map[string]any) { delete(c, "iat") },
		"email_verified": func(c map[string]any) { c["email_verified"] = "maybe" },
	} {
		for provider, run := range adapters(t) {
			t.Run(provider+"/"+name, func(t *testing.T) {
				run.idp.tamper = tamper
				if _, err := run.p.Redeem(bg, approve(t, run.idp, run.p)); err != identity.ErrProofRejected {
					t.Fatalf("got %v", err)
				}
			})
		}
	}
	for provider, run := range adapters(t) {
		t.Run(provider+"/signature", func(t *testing.T) {
			run.idp.signKey = otherKey
			if _, err := run.p.Redeem(bg, approve(t, run.idp, run.p)); err != identity.ErrProofRejected {
				t.Fatalf("got %v", err)
			}
		})
		t.Run(provider+"/outage", func(t *testing.T) {
			r := approve(t, run.idp, run.p)
			run.idp.down = true
			if _, err := run.p.Redeem(bg, r); err != identity.ErrProviderUnavailable {
				t.Fatalf("got %v", err)
			}
		})
	}
}

type adapter struct {
	idp *idp
	p   trial.Provider
}

func adapters(t *testing.T) map[string]adapter {
	g := startIDP(t, newGoogleIDP("https://google.test", time.Now))
	a := startIDP(t, newAppleIDP("https://apple.test", time.Now))
	return map[string]adapter{"google": {g, googleFor(g, callback)}, "apple": {a, appleFor(a, callback)}}
}

func TestGoogleEmailTrust(t *testing.T) {
	i := startIDP(t, newGoogleIDP("https://google.test", time.Now))
	g := googleFor(i, callback)
	for _, tc := range []struct {
		claims map[string]any
		want   trial.EmailTrust
	}{
		{map[string]any{"email": "ada@gmail.com", "email_verified": true}, trial.EmailAuthoritative},
		{map[string]any{"email": "ada@corp.test", "email_verified": true, "hd": "corp.test"}, trial.EmailAuthoritative},
		{map[string]any{"email": "ada@corp.test", "email_verified": true}, trial.EmailAsserted},
		{map[string]any{"email": "ada@corp.test", "email_verified": false, "hd": "corp.test"}, trial.EmailUnverified},
		{map[string]any{}, trial.EmailUnverified},
	} {
		tc.claims["sub"], tc.claims["auth_time"] = "g-1", time.Now().Add(-time.Hour).Unix()
		i.person = tc.claims
		a, err := g.Redeem(bg, approve(t, i, g))
		if err != nil || a.EmailTrust != tc.want || time.Since(a.ProviderAuthTime) < 59*time.Minute {
			t.Fatalf("%v: %+v %v", tc.claims, a, err)
		}
	}
}

// Google may write its issuer without a scheme. go-oidc accepts that for the
// real issuer only, so this test signs synthetic tokens under that name.
func TestGoogleIssuerIsCanonical(t *testing.T) {
	i := startIDP(t, newGoogleIDP(GoogleEndpoints.Issuer, time.Now))
	g := googleFor(i, callback)
	i.tamper = func(c map[string]any) { c["iss"] = "accounts.google.com" }
	a, err := g.Redeem(bg, approve(t, i, g))
	if err != nil || a.Issuer != GoogleEndpoints.Issuer {
		t.Fatalf("issuer %q %v", a.Issuer, err)
	}
}

func TestAppleRequestRedeemCheckRevoke(t *testing.T) {
	i := startIDP(t, newAppleIDP("https://apple.test", time.Now))
	p := appleFor(i, callback)
	r := approve(t, i, p)
	if q := i.lastReq; q.Get("response_mode") != "form_post" || q.Get("scope") != "name email" || q.Get("nonce") != "no" || q.Get("code_challenge") != "" {
		t.Fatalf("request %v", q)
	}
	a, err := p.Redeem(bg, r)
	if err != nil {
		t.Fatal(err)
	}
	if a.EmailTrust != trial.EmailRelay || !a.EmailVerified || a.Grant == "" || a.NameHint != "" {
		t.Fatalf("assertion %+v", a)
	}
	if err := p.CheckGrant(bg, a.Grant); err != nil {
		t.Fatal(err)
	}
	i.down = true
	if err := p.CheckGrant(bg, a.Grant); err != identity.ErrProviderUnavailable {
		t.Fatalf("outage: %v", err)
	}
	if err := p.RevokeGrant(bg, a.Grant); err != identity.ErrProviderUnavailable {
		t.Fatalf("outage: %v", err)
	}
	i.down = false
	if err := p.RevokeGrant(bg, a.Grant); err != nil {
		t.Fatal(err)
	}
	if err := p.RevokeGrant(bg, a.Grant); err != nil {
		t.Fatal("revocation must be repeatable")
	}
	if err := p.CheckGrant(bg, a.Grant); err != trial.ErrGrantRevoked {
		t.Fatalf("revoked: %v", err)
	}

	// Booleans instead of strings, a real address, and no address at all.
	i.person = map[string]any{"sub": "a-ada", "email": "ada@corp.test", "email_verified": true, "is_private_email": false}
	if a, err = p.Redeem(bg, approve(t, i, p)); err != nil || a.EmailTrust != trial.EmailAsserted {
		t.Fatalf("%+v %v", a, err)
	}
	i.person = map[string]any{"sub": "a-ada", "email_verified": "false"}
	if a, err = p.Redeem(bg, approve(t, i, p)); err != nil || a.EmailTrust != trial.EmailUnverified || a.Subject != "a-ada" {
		t.Fatalf("%+v %v", a, err)
	}
}

func TestAppleEvents(t *testing.T) {
	i := startIDP(t, newAppleIDP("https://apple.test", time.Now))
	p := appleFor(i, callback)
	body := func(typ string, asString bool) []byte {
		e := map[string]any{"type": typ, "sub": "a-ada", "event_time": 1766404800}
		var events any = e
		if asString {
			events = string(must(json.Marshal(e)))
		}
		tok := i.sign(map[string]any{"iss": i.issuer, "aud": servicesID, "iat": 1766404800, "jti": "j-" + typ, "events": events})
		return must(json.Marshal(map[string]string{"payload": tok}))
	}
	for typ, want := range map[string]trial.EventType{
		"consent-revoked": trial.EventConsentRevoked, "account-deleted": trial.EventAccountDeleted,
		"email-disabled": trial.EventEmailDisabled, "email-enabled": trial.EventEmailEnabled,
	} {
		for _, asString := range []bool{false, true} {
			got, err := p.ParseEvents(bg, body(typ, asString))
			if err != nil || len(got) != 1 || got[0].Type != want || got[0].Subject != "a-ada" || got[0].OccurredAt.Unix() != 1766404800 {
				t.Fatalf("%s: %+v %v", typ, got, err)
			}
		}
	}
	if got, err := p.ParseEvents(bg, body("something-new", false)); err != nil || len(got) != 0 {
		t.Fatalf("unknown: %v %v", got, err)
	}
	i.signKey = otherKey
	if _, err := p.ParseEvents(bg, body("consent-revoked", false)); err != identity.ErrProofRejected {
		t.Fatalf("forged: %v", err)
	}
	if _, err := p.ParseEvents(bg, []byte("{}")); err != identity.ErrProofRejected {
		t.Fatalf("empty: %v", err)
	}
}

func TestGoogleEvents(t *testing.T) {
	i := startIDP(t, newGoogleIDP("https://google.test", time.Now))
	g := googleFor(i, callback)
	risc := "https://schemas.openid.net/secevent/risc/event-type/"
	token := func(iss, uri string, event map[string]any) []byte {
		event["subject"] = map[string]string{"subject_type": "iss-sub", "iss": "https://google.test/", "sub": "g-ada"}
		return []byte(i.sign(map[string]any{"iss": iss, "aud": googleClient, "iat": time.Now().Add(-48 * time.Hour).Unix(), "jti": "j1", "events": map[string]any{uri: event}}))
	}
	for _, tc := range []struct {
		uri, reason string
		want        trial.EventType
	}{
		{risc + "sessions-revoked", "", trial.EventSessionsRevoked},
		{"https://schemas.openid.net/secevent/oauth/event-type/tokens-revoked", "", trial.EventConsentRevoked},
		{risc + "account-disabled", "bulk-account", trial.EventAccountDisabled},
		{risc + "account-disabled", "hijacking", trial.EventAccountHijacked},
		{risc + "account-enabled", "", trial.EventAccountEnabled},
	} {
		got, err := g.ParseEvents(bg, token("https://google.test/", tc.uri, map[string]any{"reason": tc.reason}))
		if err != nil || len(got) != 1 || got[0].Type != tc.want || got[0].Issuer != "https://google.test" {
			t.Fatalf("%s: %+v %v", tc.uri, got, err)
		}
	}
	if got, err := g.ParseEvents(bg, token("https://google.test/", risc+"verification", map[string]any{})); err != nil || len(got) != 0 {
		t.Fatalf("verification: %v %v", got, err)
	}
	if _, err := g.ParseEvents(bg, token("https://evil.test/", risc+"sessions-revoked", map[string]any{})); err != identity.ErrProofRejected {
		t.Fatalf("issuer: %v", err)
	}
	// An ID token is not a notification and a notification is not a proof.
	if got, err := g.ParseEvents(bg, []byte(i.sign(map[string]any{"iss": i.issuer, "aud": googleClient, "sub": "g-ada", "iat": 1}))); err != nil || len(got) != 0 {
		t.Fatalf("id token: %v %v", got, err)
	}
}

func TestAppleClientSecretIsShortLived(t *testing.T) {
	now := time.Now()
	p := appleFor(&idp{issuer: "https://apple.test", now: func() time.Time { return now }, srv: startIDP(t, newAppleIDP("https://apple.test", time.Now)).srv}, callback)
	tok := must(jwt.ParseSigned(must(p.secret()), []jose.SignatureAlgorithm{jose.ES256}))
	var c jwt.Claims
	if err := tok.Claims(&clientKey.PublicKey, &c); err != nil {
		t.Fatal(err)
	}
	if ttl := c.Expiry.Time().Sub(c.IssuedAt.Time()); ttl != secretTTL {
		t.Fatalf("lifetime %s", ttl)
	}
}

// Library errors can quote provider answers. The adapter returns sentinels.
func TestErrorsCarryNoProviderText(t *testing.T) {
	for name, run := range adapters(t) {
		r := approve(t, run.idp, run.p)
		r.Code = "secret-code"
		_, err := run.p.Redeem(bg, r)
		if err != identity.ErrProofRejected || strings.Contains(err.Error(), "secret-code") {
			t.Fatalf("%s: %v", name, err)
		}
	}
}
