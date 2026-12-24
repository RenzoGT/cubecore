package federatedtrial

import (
	"context"
	"encoding/json"
	"net/url"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/RenzoGT/cubecore/services/api/internal/identity"
	"github.com/RenzoGT/cubecore/services/api/internal/platform/apperror"
)

// Everything here is synthetic. Issuers use the reserved .test domain.

var epoch = time.Date(2026, 12, 22, 12, 0, 0, 0, time.UTC)

type clock struct {
	mu sync.Mutex
	t  time.Time
}

func (c *clock) Now() time.Time { c.mu.Lock(); defer c.mu.Unlock(); return c.t }
func (c *clock) advance(d time.Duration) {
	c.mu.Lock()
	c.t = c.t.Add(d)
	c.mu.Unlock()
}

// person is an account at a synthetic provider.
type person struct {
	sub, email, name string
	unverified       bool
	trust            EmailTrust
	authTime         time.Time // disclosed login time; zero when undisclosed
	issuedAt         time.Time // token issue time; zero means now
}

type issuedCode struct {
	person   person
	nonce    string
	verifier string
}

// fakeProvider answers like a real one without tokens or network.
type fakeProvider struct {
	name    string
	clock   *clock
	mu      sync.Mutex
	n       int
	codes   map[string]issuedCode
	pending map[string]AuthorizationRequest // by state
	grants  map[string]bool
	down    bool
	checks  int
	revoked []string
	hold    chan struct{} // when set, Redeem waits for it to close
}

func newFake(name string, c *clock) *fakeProvider {
	return &fakeProvider{name: name, clock: c, codes: map[string]issuedCode{}, pending: map[string]AuthorizationRequest{}, grants: map[string]bool{}}
}

func (f *fakeProvider) Issuer() string { return "https://" + f.name + ".test" }

func (f *fakeProvider) AuthorizationURL(r AuthorizationRequest) string {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.pending[r.State] = r
	return f.Issuer() + "/authorize?state=" + url.QueryEscape(r.State)
}

// approve plays the person accepting at the provider.
func (f *fakeProvider) approve(redirect string, p person) Callback {
	u, _ := url.Parse(redirect)
	state := u.Query().Get("state")
	f.mu.Lock()
	defer f.mu.Unlock()
	f.n++
	code := "code-" + uuid.NewString()
	r := f.pending[state]
	f.codes[code] = issuedCode{person: p, nonce: r.Nonce, verifier: r.PKCEVerifier}
	return Callback{Provider: f.name, State: state, Code: code, Issuer: f.Issuer()}
}

func (f *fakeProvider) Redeem(_ context.Context, r Redemption) (Assertion, error) {
	if f.hold != nil {
		<-f.hold
	}
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.down {
		return Assertion{}, identity.ErrProviderUnavailable
	}
	c, ok := f.codes[r.Code]
	delete(f.codes, r.Code)
	if !ok || c.nonce != r.Nonce || c.verifier != r.PKCEVerifier {
		return Assertion{}, identity.ErrProofRejected
	}
	a := Assertion{
		VerifiedProof: identity.VerifiedProof{
			Issuer: f.Issuer(), Subject: c.person.sub, Provider: f.name, Email: c.person.email,
			EmailVerified: !c.person.unverified && c.person.email != "", AuthTime: f.clock.Now(),
		},
		EmailTrust: c.person.trust, ProviderAuthTime: c.person.authTime,
	}
	if !c.person.issuedAt.IsZero() {
		a.AuthTime = c.person.issuedAt
	}
	if a.EmailTrust == "" {
		a.EmailTrust = EmailAuthoritative
	}
	if f.name == identity.ProviderGoogle {
		a.NameHint = c.person.name
	} else {
		a.Grant = "grant-" + uuid.NewString()
		f.grants[a.Grant] = true
	}
	return a, nil
}

func (f *fakeProvider) CheckGrant(_ context.Context, g string) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.checks++
	switch {
	case f.down:
		return identity.ErrProviderUnavailable
	case !f.grants[g]:
		return ErrGrantRevoked
	}
	return nil
}

func (f *fakeProvider) RevokeGrant(_ context.Context, g string) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.down {
		return identity.ErrProviderUnavailable
	}
	delete(f.grants, g)
	f.revoked = append(f.revoked, g)
	return nil
}

// ParseEvents trusts JSON with a "signed" marker. Real signatures are tested
// in the oidc module.
func (f *fakeProvider) ParseEvents(_ context.Context, raw []byte) ([]Event, error) {
	body, ok := strings.CutPrefix(string(raw), "signed:")
	var e []Event
	if !ok || json.Unmarshal([]byte(body), &e) != nil {
		return nil, identity.ErrProofRejected
	}
	return e, nil
}

// env is one trial service with both synthetic providers.
type env struct {
	*testing.T
	clock  *clock
	google *fakeProvider
	apple  *fakeProvider
	svc    *Service
}

func newEnv(t *testing.T) *env {
	t.Helper()
	c := &clock{t: epoch}
	e := &env{T: t, clock: c, google: newFake(identity.ProviderGoogle, c), apple: newFake(ProviderApple, c)}
	e.svc = New(Config{Now: c.Now, Providers: map[string]Provider{identity.ProviderGoogle: e.google, ProviderApple: e.apple}})
	return e
}

func (e *env) provider(name string) *fakeProvider {
	if name == ProviderApple {
		return e.apple
	}
	return e.google
}

// tab is one browser's cookies.
type tab struct {
	binding string
	Browser
}

func (e *env) start(b *tab, provider string, purpose Purpose) (Started, error) {
	st, err := e.svc.Start(context.Background(), StartInput{Provider: provider, Purpose: purpose, ReturnTo: "/u/ada", Browser: b.Browser})
	if err == nil {
		b.binding = st.Binding
	}
	return st, err
}

func (e *env) finish(b *tab) (Result, error) {
	r, err := e.svc.Finish(context.Background(), b.binding, b.Browser)
	b.adopt(r)
	return r, err
}

func (b *tab) adopt(r Result) {
	if r.Session != nil {
		b.Browser = Browser{Access: r.Session.AccessSecret, Refresh: r.Session.RefreshSecret}
	}
}

// visit runs a whole round trip as p.
func (e *env) visit(b *tab, provider string, purpose Purpose, p person) (Result, error) {
	e.Helper()
	st, err := e.start(b, provider, purpose)
	if err != nil {
		return Result{}, err
	}
	if err := e.svc.Park(context.Background(), e.provider(provider).approve(st.RedirectURL, p)); err != nil {
		return Result{}, err
	}
	return e.finish(b)
}

func (e *env) complete(b *tab, handle, name string) (Result, error) {
	r, err := e.svc.CompleteSignup(context.Background(), b.binding, b.Browser, identity.SignupInput{Handle: handle, DisplayName: name, AgeConfirmed: true})
	b.adopt(r)
	return r, err
}

// join signs p up and returns the signed-in browser.
func (e *env) join(provider string, p person, handle string) *tab {
	e.Helper()
	b := &tab{}
	r, err := e.visit(b, provider, PurposeSignIn, p)
	e.step(r, err, identity.StepChooseHandle)
	r, err = e.complete(b, handle, "Cuber "+handle)
	e.step(r, err, identity.StepSignedIn)
	return b
}

// passwordMember stands in for a member the separate BE2 password flow
// created and just signed in with its inbox code. That flow is not part of
// the trial, so the test writes its outcome directly.
func (e *env) passwordMember(handle, email string) *tab {
	e.Helper()
	s := e.svc
	s.mu.Lock()
	defer s.mu.Unlock()
	m := &member{id: uuid.New(), handle: handle, handleNormalized: strings.ToLower(handle), email: email, emailTrust: EmailAuthoritative}
	s.members[m.id] = m
	i := &boundIdentity{id: uuid.New(), member: m.id, provider: identity.ProviderPassword, email: email}
	s.identities[subjectKey{"https://password.test", handle}] = i
	now := s.clock()
	sess, err := s.issue(m.id, i.id, Assertion{ProviderAuthTime: now}, "", now)
	if err != nil {
		e.Fatal(err)
	}
	return &tab{Browser: Browser{Access: sess.AccessSecret, Refresh: sess.RefreshSecret}}
}

func (e *env) step(r Result, err error, want string) {
	e.Helper()
	if err != nil || r.Step != want {
		e.Fatalf("step %q err %v, want %q", r.Step, err, want)
	}
}

func (e *env) reason(err error, want string) {
	e.Helper()
	a, ok := apperror.As(err)
	if !ok || (a.Reason != want && string(a.Code) != want) {
		e.Fatalf("error %v, want %s", err, want)
	}
}

func (e *env) signedIn(b *tab) uuid.UUID {
	e.Helper()
	id, err := e.svc.Authenticate(b.Access)
	if err != nil {
		e.Fatalf("expected a live session: %v", err)
	}
	return id
}

func (e *env) signedOut(b *tab) {
	e.Helper()
	if _, err := e.svc.Authenticate(b.Access); err == nil {
		e.Fatal("access still works")
	}
	if _, err := e.svc.Refresh(context.Background(), b.Refresh); err == nil {
		e.Fatal("refresh still works")
	}
}

func (e *env) notify(provider string, typ EventType, sub string, at time.Time) string {
	e.Helper()
	raw, _ := json.Marshal([]Event{{ID: uuid.NewString(), Type: typ, Issuer: e.provider(provider).Issuer(), Subject: sub, OccurredAt: at}})
	body := "signed:" + string(raw)
	if err := e.svc.HandleEvents(context.Background(), provider, []byte(body)); err != nil {
		e.Fatal(err)
	}
	return body
}

var (
	ada      = person{sub: "g-ada", email: "ada@gmail.test", name: "Ada Cuber"}
	grace    = person{sub: "g-grace", email: "grace@gmail.test", name: "Grace"}
	adaApple = person{sub: "a-ada", email: "x7k2@privaterelay.test", trust: EmailRelay}
)
