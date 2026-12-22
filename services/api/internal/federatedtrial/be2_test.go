package federatedtrial_test

// These tests run the unchanged BE2 API on PostgreSQL with the trial Bridge
// as its credential provider. They record what already works and pin the gaps
// that contract.md proposes to close.

import (
	"bytes"
	"context"
	"encoding/json"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/RenzoGT/cubecore/services/api/internal/app"
	trial "github.com/RenzoGT/cubecore/services/api/internal/federatedtrial"
	"github.com/RenzoGT/cubecore/services/api/internal/identity"
	"github.com/RenzoGT/cubecore/services/api/internal/platform/config"
	"github.com/RenzoGT/cubecore/services/api/internal/platform/database"
	"github.com/RenzoGT/cubecore/services/api/internal/testsupport/mediadata"
	"github.com/RenzoGT/cubecore/services/api/internal/testsupport/pgtest"
	"github.com/RenzoGT/cubecore/services/api/migrations"
)

const be2Origin = "http://localhost:3000"

type mailbox struct {
	mu   sync.Mutex
	msgs []identity.CodeMessage
}

func (m *mailbox) SendCode(_ context.Context, msg identity.CodeMessage) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.msgs = append(m.msgs, msg)
	return nil
}

// passwords is a stand-in for the separate password provider.
type passwords struct{ now func() time.Time }

func (p passwords) VerifyProof(context.Context, identity.Method, string) (identity.VerifiedProof, error) {
	return identity.VerifiedProof{
		Issuer: "https://password.test", Subject: "p-ada", Provider: identity.ProviderPassword,
		Email: "ada@example.test", EmailVerified: true, AuthTime: p.now(), CredentialVersion: "v1",
	}, nil
}
func (passwords) IdentityState(context.Context, string, string) (identity.ProviderState, error) {
	return identity.ProviderState{Exists: true, CredentialVersion: "v1"}, nil
}
func (passwords) SendPasswordReset(context.Context, string) error { return nil }

type be2 struct {
	*testing.T
	url    string
	bridge *trial.Bridge
	mail   *mailbox
	mu     sync.Mutex
	t      time.Time
}

func newBE2(t *testing.T) *be2 {
	t.Helper()
	dbURL := pgtest.NewDatabase(t)
	m, err := database.OpenMigrator(context.Background(), dbURL, migrations.FS, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer m.Close()
	if _, err := m.Up(context.Background()); err != nil {
		t.Fatal(err)
	}
	b := &be2{T: t, mail: &mailbox{}, t: time.Date(2026, 12, 22, 12, 0, 0, 0, time.UTC)}
	b.bridge = trial.NewBridge(passwords{b.now}, b.now)
	a, err := app.New(context.Background(), config.Config{
		Addr: "127.0.0.1:0", DatabaseURL: dbURL, DatabaseMaxConns: 4, LogLevel: "error",
		ReadyTimeout: 2 * time.Second, RequestTimeout: 5 * time.Second, ShutdownTimeout: 5 * time.Second,
		PublicOrigin: be2Origin, AuthSecret: &config.Secret{Version: "t1", Key: bytes.Repeat([]byte{7}, 32)},
	}, slog.New(slog.DiscardHandler), app.Options{
		Provider: b.bridge, Mailer: b.mail, Now: b.now, MediaProcessor: mediadata.Processor{}, Lessons: mediadata.Lessons{},
	})
	if err != nil {
		t.Fatal(err)
	}
	srv := httptest.NewServer(a.Handler())
	t.Cleanup(srv.Close)
	b.url = srv.URL
	return b
}

func (b *be2) now() time.Time { b.mu.Lock(); defer b.mu.Unlock(); return b.t }

// assertion is a fresh provider answer, one second after the previous one.
func (b *be2) assertion(provider, sub, email string) trial.Assertion {
	b.mu.Lock()
	b.t = b.t.Add(time.Second)
	b.mu.Unlock()
	return trial.Assertion{VerifiedProof: identity.VerifiedProof{
		Issuer: "https://" + provider + ".test", Subject: sub, Provider: provider,
		Email: email, EmailVerified: true, AuthTime: b.now(),
	}}
}

type jar map[string]string

// post returns the step or the error reason.
func (b *be2) post(j jar, path string, body map[string]any) (string, map[string]any) {
	b.Helper()
	raw, _ := json.Marshal(body)
	r, _ := http.NewRequest(http.MethodPost, b.url+path, bytes.NewReader(raw))
	r.Header.Set("Content-Type", "application/json")
	r.Header.Set("Origin", be2Origin)
	r.Header.Set("X-CubeCore-CSRF", "1")
	for k, v := range j {
		r.AddCookie(&http.Cookie{Name: k, Value: v})
	}
	res, err := http.DefaultClient.Do(r)
	if err != nil {
		b.Fatal(err)
	}
	defer res.Body.Close()
	for _, c := range res.Cookies() {
		if c.MaxAge < 0 {
			delete(j, c.Name)
		} else {
			j[c.Name] = c.Value
		}
	}
	var out struct {
		Data   map[string]any
		Errors []struct{ Extensions map[string]string }
	}
	if err := json.NewDecoder(res.Body).Decode(&out); err != nil {
		b.Fatal(err)
	}
	if len(out.Errors) > 0 {
		x := out.Errors[0].Extensions
		if x["reason"] != "" {
			return x["reason"], nil
		}
		return x["code"], nil
	}
	step, _ := out.Data["step"].(string)
	return step, out.Data
}

func (b *be2) signIn(j jar, method string, proof string) (string, map[string]any) {
	b.Helper()
	b.post(j, "/auth/login/start", map[string]any{})
	return b.post(j, "/auth/login/exchange", map[string]any{"method": method, "proof": proof})
}

// signup finishes BE2 signup with the mailed code.
func (b *be2) signup(j jar, method, proof, handle string) {
	b.Helper()
	step, data := b.signIn(j, method, proof)
	if step != identity.StepVerifyEmail {
		b.Fatalf("step %s", step)
	}
	id := data["challenge"].(map[string]any)["id"]
	b.post(j, "/auth/signup/verify", map[string]any{"challengeId": id, "code": b.mail.msgs[len(b.mail.msgs)-1].Code})
	step, _ = b.post(j, "/auth/signup/complete", map[string]any{"handle": handle, "displayName": "Ada", "ageConfirmed": true})
	if step != identity.StepSignedIn {
		b.Fatalf("signup %s", step)
	}
}

func (b *be2) want(got, want string) {
	b.Helper()
	if got != want {
		b.Fatalf("got %s, want %s", got, want)
	}
}

func TestBE2AcceptsTheBridgeUnchanged(t *testing.T) {
	b := newBE2(t)
	j := jar{}
	google := func() string { return b.bridge.Mint(b.assertion("google", "g-ada", "ada@gmail.test")) }

	// Gap 1: BE2 mails a code to every new Google member.
	b.signup(j, "GOOGLE", google(), "ada")
	if len(b.mail.msgs) != 1 {
		t.Fatalf("%d mails", len(b.mail.msgs))
	}

	// Returning members already sign in with one proof and no mail.
	ticket := google()
	step, _ := b.signIn(j, "GOOGLE", ticket)
	b.want(step, identity.StepSignedIn)
	if len(b.mail.msgs) != 1 {
		t.Fatal("a returning member received a code")
	}
	step, _ = b.signIn(jar{}, "GOOGLE", ticket)
	b.want(step, "PROOF_REJECTED") // BE2 owns the single use
	step, data := b.post(j, "/auth/refresh", map[string]any{})
	if data["session"] == nil {
		t.Fatalf("refresh: %s", step)
	}

	// A provider event ends the session at the next renewal.
	b.bridge.Apply(trial.Event{Type: trial.EventSessionsRevoked, Issuer: "https://google.test", Subject: "g-ada"})
	step, _ = b.post(j, "/auth/refresh", map[string]any{})
	b.want(step, "UNAUTHENTICATED")
	step, _ = b.signIn(j, "GOOGLE", google())
	b.want(step, identity.StepSignedIn)

	// Gap 2: a changed Google address locks the member out.
	step, _ = b.signIn(jar{}, "GOOGLE", b.bridge.Mint(b.assertion("google", "g-ada", "ada.new@gmail.test")))
	b.want(step, "PROOF_REJECTED")

	b.bridge.Apply(trial.Event{Type: trial.EventAccountDeleted, Issuer: "https://google.test", Subject: "g-ada"})
	step, _ = b.post(j, "/auth/refresh", map[string]any{})
	b.want(step, "UNAUTHENTICATED")
	step, _ = b.signIn(j, "GOOGLE", google())
	b.want(step, "PROOF_REJECTED")
}

func TestBE2PasswordFlowStaysSeparate(t *testing.T) {
	b := newBE2(t)
	j := jar{}
	b.signup(j, "PASSWORD", "pw", "ada")
	b.assertion("password", "", "") // next second, so the proof is new
	step, _ := b.signIn(j, "PASSWORD", "pw")
	b.want(step, identity.StepSignInCode) // the password path keeps its code

	// Same address at Google: no merge, and linking stays explicit.
	other := jar{}
	step, data := b.signIn(other, "GOOGLE", b.bridge.Mint(b.assertion("google", "g-ada", "ada@example.test")))
	b.want(step, identity.StepVerifyEmail)
	id := data["challenge"].(map[string]any)["id"]
	b.post(other, "/auth/signup/verify", map[string]any{"challengeId": id, "code": "000000"})
	step, _ = b.post(other, "/auth/signup/verify", map[string]any{"challengeId": id, "code": b.mail.msgs[len(b.mail.msgs)-1].Code})
	b.want(step, "ACCOUNT_EXISTS")
}

func TestBE2HasNoAppleMethodYet(t *testing.T) {
	b := newBE2(t)
	step, _ := b.signIn(jar{}, "APPLE", b.bridge.Mint(b.assertion("apple", "a-ada", "x@privaterelay.test")))
	b.want(step, "PROOF_REJECTED") // Gap 3
	step, _ = b.signIn(jar{}, "GOOGLE", b.bridge.Mint(b.assertion("apple", "a-ada", "x@privaterelay.test")))
	b.want(step, "PROOF_REJECTED") // and it cannot pose as Google

	// The proposed ticket expires with the clock and never reaches a URL.
	ticket := b.bridge.Mint(b.assertion("google", "g-ada", "ada@gmail.test"))
	if strings.ContainsAny(ticket, "/+=&?") {
		t.Fatal("unexpected ticket alphabet")
	}
	b.mu.Lock()
	b.t = b.t.Add(time.Minute)
	b.mu.Unlock()
	step, _ = b.signIn(jar{}, "GOOGLE", ticket)
	b.want(step, "PROOF_REJECTED")
}
