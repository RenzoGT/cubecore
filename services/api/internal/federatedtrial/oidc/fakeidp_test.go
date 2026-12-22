package oidc

import (
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/rsa"
	"encoding/json"
	"html/template"
	"maps"
	"net/http"
	"net/http/httptest"
	"net/url"
	"slices"
	"sync"
	"testing"
	"time"

	"github.com/go-jose/go-jose/v4"
	"github.com/go-jose/go-jose/v4/jwt"
	"golang.org/x/oauth2"

	trial "github.com/RenzoGT/cubecore/services/api/internal/federatedtrial"
)

// Keys are generated per run. Nothing here is a real credential.
var (
	idpKey    = must(rsa.GenerateKey(rand.Reader, 2048))
	otherKey  = must(rsa.GenerateKey(rand.Reader, 2048))
	clientKey = must(ecdsa.GenerateKey(elliptic.P256(), rand.Reader))
)

func must[T any](v T, err error) T {
	if err != nil {
		panic(err)
	}
	return v
}

// idp is a synthetic OpenID provider with signed tokens over HTTP.
type idp struct {
	issuer   string
	clientID string
	secret   func(string) bool
	now      func() time.Time
	srv      *httptest.Server

	mu      sync.Mutex
	person  map[string]any // identity claims for the next approval
	tamper  func(map[string]any)
	signKey any
	down    bool
	codes   map[string]url.Values
	grants  map[string]bool
	lastReq url.Values
	first   bool // Apple sends the name only until the first approval
}

func newIDP(issuer, clientID string, secret func(string) bool, now func() time.Time) *idp {
	i := &idp{issuer: issuer, clientID: clientID, secret: secret, now: now, signKey: idpKey, first: true,
		codes: map[string]url.Values{}, grants: map[string]bool{}, person: map[string]any{"sub": "s-1"}}
	mux := http.NewServeMux()
	mux.HandleFunc("GET /authorize", i.page)
	mux.HandleFunc("POST /decide", i.decide)
	mux.HandleFunc("POST /token", i.token)
	mux.HandleFunc("POST /revoke", i.revoke)
	mux.HandleFunc("GET /keys", func(w http.ResponseWriter, _ *http.Request) {
		_ = json.NewEncoder(w).Encode(jose.JSONWebKeySet{Keys: []jose.JSONWebKey{{Key: &idpKey.PublicKey, KeyID: "k1", Algorithm: "RS256", Use: "sig"}}})
	})
	i.srv = httptest.NewUnstartedServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		i.mu.Lock()
		down := i.down
		i.mu.Unlock()
		if down {
			http.Error(w, "synthetic outage", http.StatusServiceUnavailable)
			return
		}
		mux.ServeHTTP(w, r)
	}))
	return i
}

func (i *idp) endpoints() Endpoints {
	return Endpoints{Issuer: i.issuer, AuthURL: i.srv.URL + "/authorize", TokenURL: i.srv.URL + "/token",
		JWKSURL: i.srv.URL + "/keys", RevokeURL: i.srv.URL + "/revoke"}
}

var consent = template.Must(template.New("").Parse(`<!doctype html><meta charset="utf-8"><title>Synthetic provider</title>
<h1>Synthetic provider</h1><p>Not a real identity provider. Client {{.client_id}}</p>
<form method="post" action="/decide">{{range $k, $v := .}}<input type="hidden" name="{{$k}}" value="{{$v}}">{{end}}
<button name="decision" value="approve">Continue</button> <button name="decision" value="cancel">Cancel</button></form>`))

func (i *idp) page(w http.ResponseWriter, r *http.Request) {
	q := map[string]string{}
	for k := range r.URL.Query() {
		q[k] = r.URL.Query().Get(k)
	}
	_ = consent.Execute(w, q)
}

var autoPost = template.Must(template.New("").Parse(`<!doctype html><title>Returning</title>
<form method="post" action="{{.To}}">{{range $k, $v := .Fields}}<input type="hidden" name="{{$k}}" value="{{index $v 0}}">{{end}}</form>
<script>document.forms[0].submit()</script>`))

func (i *idp) decide(w http.ResponseWriter, r *http.Request) {
	_ = r.ParseForm()
	out := i.authorize(r.PostForm, r.PostForm.Get("decision") == "approve")
	to := r.PostForm.Get("redirect_uri")
	if r.PostForm.Get("response_mode") == "form_post" {
		_ = autoPost.Execute(w, map[string]any{"To": to, "Fields": out})
		return
	}
	http.Redirect(w, r, to+"?"+out.Encode(), http.StatusFound)
}

// authorize returns the parameters a provider would send back.
func (i *idp) authorize(req url.Values, approve bool) url.Values {
	i.mu.Lock()
	defer i.mu.Unlock()
	i.lastReq = req
	out := url.Values{"state": {req.Get("state")}}
	form := req.Get("response_mode") == "form_post"
	if !approve {
		out.Set("error", "access_denied")
		if form {
			out.Set("error", "user_cancelled_authorize")
		}
		return out
	}
	code := rand.Text()
	i.codes[code] = req
	out.Set("code", code)
	if !form {
		out.Set("iss", i.issuer)
	} else if i.first {
		out.Set("user", `{"name":{"firstName":"Ada","lastName":"Cuber"},"email":"ignored@example.test"}`)
	}
	i.first = false
	return out
}

func (i *idp) sign(c map[string]any) string {
	s := must(jose.NewSigner(jose.SigningKey{Algorithm: jose.RS256, Key: jose.JSONWebKey{Key: i.signKey, KeyID: "k1"}}, nil))
	return must(jwt.Signed(s).Claims(c).Serialize())
}

func (i *idp) token(w http.ResponseWriter, r *http.Request) {
	_ = r.ParseForm()
	i.mu.Lock()
	defer i.mu.Unlock()
	fail := func(code string) {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusBadRequest)
		_ = json.NewEncoder(w).Encode(map[string]string{"error": code})
	}
	if r.PostForm.Get("client_id") != i.clientID || !i.secret(r.PostForm.Get("client_secret")) {
		fail("invalid_client")
		return
	}
	if r.PostForm.Get("grant_type") == "refresh_token" {
		if !i.grants[r.PostForm.Get("refresh_token")] {
			fail("invalid_grant")
			return
		}
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(map[string]any{"access_token": "a", "token_type": "Bearer", "expires_in": 3600})
		return
	}
	req, ok := i.codes[r.PostForm.Get("code")]
	delete(i.codes, r.PostForm.Get("code"))
	challenge := req.Get("code_challenge")
	if !ok || req.Get("redirect_uri") != r.PostForm.Get("redirect_uri") ||
		(challenge != "" && challenge != oauth2.S256ChallengeFromVerifier(r.PostForm.Get("code_verifier"))) {
		fail("invalid_grant")
		return
	}
	now := i.now()
	c := map[string]any{"iss": i.issuer, "aud": i.clientID, "iat": now.Unix(), "exp": now.Add(10 * time.Minute).Unix(), "nonce": req.Get("nonce")}
	maps.Copy(c, i.person)
	if i.tamper != nil {
		i.tamper(c)
	}
	out := map[string]any{"access_token": "a", "token_type": "Bearer", "expires_in": 3600, "id_token": i.sign(c)}
	if req.Get("response_mode") == "form_post" {
		g := rand.Text()
		i.grants[g] = true
		out["refresh_token"] = g
	}
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(out)
}

func (i *idp) revoke(w http.ResponseWriter, r *http.Request) {
	_ = r.ParseForm()
	i.mu.Lock()
	defer i.mu.Unlock()
	if !i.secret(r.PostForm.Get("client_secret")) || r.PostForm.Get("token_type_hint") != "refresh_token" {
		w.WriteHeader(http.StatusBadRequest)
		return
	}
	delete(i.grants, r.PostForm.Get("token"))
}

const (
	googleClient, googleSecret = "synthetic-google-client", "synthetic-secret"
	servicesID, teamID, keyID  = "test.cubecore.web", "TEAM000000", "KEY0000000"
)

func newGoogleIDP(issuer string, now func() time.Time) *idp {
	i := newIDP(issuer, googleClient, func(s string) bool { return s == googleSecret }, now)
	i.person = map[string]any{"sub": "g-ada", "email": "ada@gmail.com.test", "email_verified": true, "name": "Ada Cuber"}
	return i
}

// newAppleIDP checks the signed client secret the way Apple describes it.
func newAppleIDP(issuer string, now func() time.Time) *idp {
	i := newIDP(issuer, servicesID, nil, now)
	i.secret = func(raw string) bool {
		tok, err := jwt.ParseSigned(raw, []jose.SignatureAlgorithm{jose.ES256})
		if err != nil || tok.Headers[0].KeyID != keyID {
			return false
		}
		var c jwt.Claims
		if tok.Claims(&clientKey.PublicKey, &c) != nil {
			return false
		}
		return c.Issuer == teamID && c.Subject == servicesID && slices.Contains(c.Audience, issuer) &&
			c.Expiry != nil && c.Expiry.Time().Before(now().Add(15777000*time.Second)) && c.Validate(jwt.Expected{Time: now()}) == nil
	}
	i.person = map[string]any{"sub": "a-ada", "email": "x7k2@privaterelay.test", "email_verified": "true", "is_private_email": "true"}
	return i
}

func googleFor(i *idp, redirect string) *Google {
	return NewGoogle(GoogleConfig{ClientID: googleClient, ClientSecret: googleSecret, RedirectURL: redirect, Endpoints: i.endpoints(), Now: i.now})
}

func appleFor(i *idp, redirect string) *Apple {
	return NewApple(AppleConfig{ServicesID: servicesID, TeamID: teamID, KeyID: keyID, RedirectURL: redirect, Key: clientKey, Endpoints: i.endpoints(), Now: i.now})
}

func startIDP(t *testing.T, i *idp) *idp {
	i.srv.Start()
	t.Cleanup(i.srv.Close)
	return i
}

var request = trial.AuthorizationRequest{State: "st", Nonce: "no", PKCEVerifier: "verifier-verifier-verifier-verifier-verifier-1"}

// approve sends request to the provider and returns the code to redeem.
func approve(t *testing.T, i *idp, p trial.Provider) trial.Redemption {
	t.Helper()
	u, err := url.Parse(p.AuthorizationURL(request))
	if err != nil {
		t.Fatal(err)
	}
	out := i.authorize(u.Query(), true)
	return trial.Redemption{Code: out.Get("code"), Nonce: request.Nonce, PKCEVerifier: request.PKCEVerifier}
}
