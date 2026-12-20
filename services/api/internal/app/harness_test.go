package app_test

// Deterministic adapters for BE2 tests. None of them exists in production
// code: cmd/api wires the closed provider and mailer.

import (
	"bytes"
	"context"
	"crypto/x509"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/RenzoGT/cubecore/services/api/internal/app"
	"github.com/RenzoGT/cubecore/services/api/internal/identity"
	"github.com/RenzoGT/cubecore/services/api/internal/platform/config"
	"github.com/RenzoGT/cubecore/services/api/internal/testsupport/mediadata"
	"github.com/RenzoGT/cubecore/services/api/internal/testsupport/testkeys"
)

const (
	testOrigin = "http://localhost:3000"
	testIssuer = "https://securetoken.test/cubecore-test"
)

var epoch = time.Date(2026, 12, 19, 12, 0, 0, 0, time.UTC)

// clock is a controllable time source shared by the service and the test.
type clock struct {
	mu sync.Mutex
	t  time.Time
}

func (c *clock) Now() time.Time {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.t
}

func (c *clock) Advance(d time.Duration) {
	c.mu.Lock()
	c.t = c.t.Add(d)
	c.mu.Unlock()
}

// fakeProvider stands in for a managed credential provider. A proof is an
// opaque test token mapped to the identity it vouches for.
type fakeProvider struct {
	mu     sync.Mutex
	proofs map[string]identity.VerifiedProof
	states map[string]identity.ProviderState
	resets []string
	down   bool
}

func newFakeProvider() *fakeProvider {
	return &fakeProvider{proofs: map[string]identity.VerifiedProof{}, states: map[string]identity.ProviderState{}}
}

func (f *fakeProvider) VerifyProof(_ context.Context, method identity.Method, proof string) (identity.VerifiedProof, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.down {
		return identity.VerifiedProof{}, identity.ErrProviderUnavailable
	}
	p, ok := f.proofs[proof]
	if !ok {
		return identity.VerifiedProof{}, identity.ErrProofRejected
	}
	return p, nil
}

func (f *fakeProvider) IdentityState(_ context.Context, issuer, subject string) (identity.ProviderState, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.down {
		return identity.ProviderState{}, identity.ErrProviderUnavailable
	}
	st, ok := f.states[issuer+"|"+subject]
	if !ok {
		return identity.ProviderState{}, nil
	}
	return st, nil
}

func (f *fakeProvider) SendPasswordReset(_ context.Context, email string) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.resets = append(f.resets, email)
	return nil
}

func (f *fakeProvider) setState(subject string, st identity.ProviderState) {
	f.mu.Lock()
	f.states[testIssuer+"|"+subject] = st
	f.mu.Unlock()
}

func (f *fakeProvider) setDown(down bool) {
	f.mu.Lock()
	f.down = down
	f.mu.Unlock()
}

// user is a provider account with a credential version.
type user struct {
	subject, provider, email string
	verified                 bool
	credential               string
}

// proof registers a fresh proof for u, authenticated at authTime.
func (f *fakeProvider) proof(u user, authTime time.Time) string {
	token := "test-proof-" + uuid.NewString()
	if u.credential == "" {
		u.credential = "v1"
	}
	f.mu.Lock()
	f.proofs[token] = identity.VerifiedProof{
		Issuer: testIssuer, Subject: u.subject, Provider: u.provider, Email: u.email,
		EmailVerified: u.verified, AuthTime: authTime, CredentialVersion: u.credential,
	}
	if _, ok := f.states[testIssuer+"|"+u.subject]; !ok {
		f.states[testIssuer+"|"+u.subject] = identity.ProviderState{Exists: true, CredentialVersion: u.credential}
	}
	f.mu.Unlock()
	return token
}

// fresh registers a proof from a new authentication: the clock moves one
// second so the original authentication time differs from every earlier one.
func (e *env) fresh(u user) string {
	e.clock.Advance(time.Second)
	return e.provider.proof(u, e.clock.Now())
}

// mailbox is the local test mailbox.
type mailbox struct {
	mu   sync.Mutex
	msgs []identity.CodeMessage
	down bool
}

func (m *mailbox) SendCode(_ context.Context, msg identity.CodeMessage) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.down {
		return identity.ErrProviderUnavailable
	}
	m.msgs = append(m.msgs, msg)
	return nil
}

func (m *mailbox) setDown(down bool) {
	m.mu.Lock()
	m.down = down
	m.mu.Unlock()
}

func (m *mailbox) count() int {
	m.mu.Lock()
	defer m.mu.Unlock()
	return len(m.msgs)
}

func (m *mailbox) last(t *testing.T, to string) identity.CodeMessage {
	t.Helper()
	m.mu.Lock()
	defer m.mu.Unlock()
	for i := len(m.msgs) - 1; i >= 0; i-- {
		if m.msgs[i].To == to {
			return m.msgs[i]
		}
	}
	t.Fatalf("no mail to %s", to)
	return identity.CodeMessage{}
}

// env is one API instance on a fresh migrated database.
type env struct {
	t        *testing.T
	dbURL    string
	srv      *httptest.Server
	clock    *clock
	provider *fakeProvider
	mail     *mailbox
	logs     *syncBuffer
}

type syncBuffer struct {
	mu sync.Mutex
	b  bytes.Buffer
}

func (s *syncBuffer) Write(p []byte) (int, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.b.Write(p)
}

func (s *syncBuffer) String() string {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.b.String()
}

func authConfig(dbURL string) config.Config {
	cfg := testConfig(dbURL)
	cfg.PublicOrigin = testOrigin
	cfg.AuthSecret = &config.Secret{Version: "t1", Key: bytes.Repeat([]byte{7}, 32)}
	der, err := x509.MarshalPKCS8PrivateKey(testkeys.GrantKey())
	if err != nil {
		panic(err)
	}
	cfg.GrantSigningKey = &config.KeyMaterial{KeyID: testkeys.GrantKeyID, DER: der}
	return cfg
}

func newEnv(t *testing.T) *env {
	t.Helper()
	dbURL := migratedDB(t)
	e := &env{t: t, dbURL: dbURL, clock: &clock{t: epoch}, provider: newFakeProvider(), mail: &mailbox{}, logs: &syncBuffer{}}
	e.srv = e.start(authConfig(dbURL))
	return e
}

// start runs another API instance over the same database and adapters.
func (e *env) start(cfg config.Config) *httptest.Server {
	logger := slog.New(slog.NewJSONHandler(e.logs, &slog.HandlerOptions{Level: slog.LevelDebug}))
	a, err := app.New(context.Background(), cfg, logger, app.Options{Provider: e.provider, Mailer: e.mail, Now: e.clock.Now, MediaProcessor: mediadata.Processor{}, Lessons: mediadata.Lessons{}})
	if err != nil {
		e.t.Fatalf("app.New: %v", err)
	}
	srv := httptest.NewServer(a.Handler())
	e.t.Cleanup(srv.Close)
	return srv
}

func (e *env) count(query string, args ...any) int {
	e.t.Helper()
	ctx := context.Background()
	conn, err := pgx.Connect(ctx, e.dbURL)
	if err != nil {
		e.t.Fatal(err)
	}
	defer conn.Close(ctx)
	var n int
	if err := conn.QueryRow(ctx, query, args...).Scan(&n); err != nil {
		e.t.Fatalf("%s: %v", query, err)
	}
	return n
}

func (e *env) exec(query string, args ...any) {
	e.t.Helper()
	ctx := context.Background()
	conn, err := pgx.Connect(ctx, e.dbURL)
	if err != nil {
		e.t.Fatal(err)
	}
	defer conn.Close(ctx)
	if _, err := conn.Exec(ctx, query, args...); err != nil {
		e.t.Fatalf("%s: %v", query, err)
	}
}

// browser keeps cookies the way a browser would for one origin. Go's jar
// refuses Secure cookies over the plain-HTTP test server, so it is manual.
type browser struct {
	e       *env
	srv     *httptest.Server
	mu      sync.Mutex
	cookies map[string]string
	set     []string // raw Set-Cookie headers, for attribute checks
}

func (e *env) browser() *browser {
	return &browser{e: e, srv: e.srv, cookies: map[string]string{}}
}

type resp struct {
	Status int
	Header http.Header
	Raw    string
	Data   map[string]any
	Errors []struct {
		Message    string            `json:"message"`
		Path       []any             `json:"path"`
		Extensions map[string]string `json:"extensions"`
	}
}

func (r resp) code() string {
	if len(r.Errors) == 0 {
		return ""
	}
	return r.Errors[0].Extensions["code"]
}

func (r resp) reason() string {
	if len(r.Errors) == 0 {
		return ""
	}
	return r.Errors[0].Extensions["reason"]
}

func (r resp) str(path ...string) string {
	var v any = r.Data
	for _, p := range path {
		m, ok := v.(map[string]any)
		if !ok {
			return ""
		}
		v = m[p]
	}
	s, _ := v.(string)
	return s
}

func (b *browser) request(path string, body any, headers map[string]string) resp {
	b.e.t.Helper()
	raw, _ := json.Marshal(body)
	req, _ := http.NewRequest(http.MethodPost, b.srv.URL+path, bytes.NewReader(raw))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Origin", testOrigin)
	req.Header.Set("X-CubeCore-CSRF", "1")
	for k, v := range headers {
		if v == "" {
			req.Header.Del(k)
		} else {
			req.Header.Set(k, v)
		}
	}
	b.mu.Lock()
	var parts []string
	for k, v := range b.cookies {
		parts = append(parts, k+"="+v)
	}
	b.mu.Unlock()
	if len(parts) > 0 {
		req.Header.Set("Cookie", strings.Join(parts, "; "))
	}
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		b.e.t.Fatalf("POST %s: %v", path, err)
	}
	defer res.Body.Close()
	data, _ := io.ReadAll(res.Body)
	b.mu.Lock()
	for _, c := range res.Cookies() {
		if c.MaxAge < 0 || c.Value == "" {
			delete(b.cookies, c.Name)
		} else {
			b.cookies[c.Name] = c.Value
		}
	}
	b.set = append(b.set, res.Header.Values("Set-Cookie")...)
	b.mu.Unlock()
	out := resp{Status: res.StatusCode, Header: res.Header, Raw: string(data)}
	var envelope struct {
		Data   json.RawMessage `json:"data"`
		Errors json.RawMessage `json:"errors"`
	}
	if json.Unmarshal(data, &envelope) == nil {
		_ = json.Unmarshal(envelope.Data, &out.Data)
		var errs []map[string]any
		if json.Unmarshal(envelope.Errors, &errs) == nil {
			for _, e := range errs {
				item := struct {
					Message    string            `json:"message"`
					Path       []any             `json:"path"`
					Extensions map[string]string `json:"extensions"`
				}{Extensions: map[string]string{}}
				item.Message, _ = e["message"].(string)
				item.Path, _ = e["path"].([]any)
				if ext, ok := e["extensions"].(map[string]any); ok {
					for k, v := range ext {
						if s, ok := v.(string); ok {
							item.Extensions[k] = s
						}
					}
				}
				out.Errors = append(out.Errors, item)
			}
		}
	}
	return out
}

func (b *browser) post(path string, body any) resp { return b.request(path, body, nil) }

func (b *browser) gql(query string, vars map[string]any) resp {
	return b.post("/graphql", map[string]any{"query": query, "variables": vars})
}

func (b *browser) cookie(name string) string {
	b.mu.Lock()
	defer b.mu.Unlock()
	return b.cookies[name]
}

func (b *browser) setCookie(name, value string) {
	b.mu.Lock()
	defer b.mu.Unlock()
	if value == "" {
		delete(b.cookies, name)
	} else {
		b.cookies[name] = value
	}
}

// clone copies the cookies, like a second tab of the same browser.
func (b *browser) clone() *browser {
	b.mu.Lock()
	defer b.mu.Unlock()
	c := &browser{e: b.e, srv: b.srv, cookies: map[string]string{}}
	for k, v := range b.cookies {
		c.cookies[k] = v
	}
	return c
}

func expect(t *testing.T, r resp, status int, code string) {
	t.Helper()
	if r.Status != status || r.code() != code {
		t.Fatalf("got HTTP %d code %q, want %d %q: %s", r.Status, r.code(), status, code, r.Raw)
	}
}

func expectReason(t *testing.T, r resp, status int, code, reason string) {
	t.Helper()
	expect(t, r, status, code)
	if r.reason() != reason {
		t.Fatalf("reason %q, want %q: %s", r.reason(), reason, r.Raw)
	}
}

// Flow helpers.

func (b *browser) start() resp {
	b.e.t.Helper()
	r := b.post("/auth/login/start", map[string]any{})
	expect(b.e.t, r, http.StatusOK, "")
	return r
}

func (b *browser) exchange(method, proof string) resp {
	return b.post("/auth/login/exchange", map[string]any{"method": method, "proof": proof})
}

func (b *browser) verify(path, challenge, code string) resp {
	return b.post(path, map[string]any{"challengeId": challenge, "code": code})
}

func wrongCode(code string) string {
	if code == "000000" {
		return "000001"
	}
	return "000000"
}

// signup registers u with handle through the full flow and returns the
// signed-in browser.
func (e *env) signup(u user, handle string) *browser {
	e.t.Helper()
	b := e.browser()
	b.start()
	r := b.exchange(methodFor(u), e.fresh(u))
	expect(e.t, r, http.StatusOK, "")
	if r.str("step") != "VERIFY_EMAIL" {
		e.t.Fatalf("step = %s", r.Raw)
	}
	r = b.verify("/auth/signup/verify", r.str("challenge", "id"), e.mail.last(e.t, u.email).Code)
	expect(e.t, r, http.StatusOK, "")
	r = b.post("/auth/signup/complete", map[string]any{"handle": handle, "displayName": handle + " Cuber", "ageConfirmed": true})
	expect(e.t, r, http.StatusOK, "")
	if r.str("step") != "SIGNED_IN" {
		e.t.Fatalf("signup did not sign in: %s", r.Raw)
	}
	return b
}

// signIn runs a password sign-in with the inbox code on b.
func (e *env) signIn(b *browser, u user) resp {
	e.t.Helper()
	b.start()
	r := b.exchange(methodFor(u), e.fresh(u))
	expect(e.t, r, http.StatusOK, "")
	if r.str("step") == "SIGNED_IN" {
		return r
	}
	r = b.verify("/auth/login/verify", r.str("challenge", "id"), e.mail.last(e.t, u.email).Code)
	expect(e.t, r, http.StatusOK, "")
	return r
}

func methodFor(u user) string {
	if u.provider == identity.ProviderGoogle {
		return "GOOGLE"
	}
	return "PASSWORD"
}

func (b *browser) me() resp {
	return b.gql(`query Me { me { id handle displayName createdAt } }`, nil)
}

func (b *browser) memberID(t *testing.T) string {
	t.Helper()
	r := b.me()
	expect(t, r, http.StatusOK, "")
	return r.str("me", "id")
}

var (
	adaUser   = user{subject: "sub-ada", provider: identity.ProviderPassword, email: "ada@example.test"}
	graceUser = user{subject: "sub-grace", provider: identity.ProviderPassword, email: "grace@example.test"}
	linusUser = user{subject: "sub-linus", provider: identity.ProviderPassword, email: "linus@example.test"}
)
