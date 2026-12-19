package app_test

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"log/slog"
	"net"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	_ "github.com/jackc/pgx/v5/stdlib"

	"github.com/RenzoGT/cubecore/services/api/internal/app"
	"github.com/RenzoGT/cubecore/services/api/internal/identity"
	"github.com/RenzoGT/cubecore/services/api/internal/platform/config"
	"github.com/RenzoGT/cubecore/services/api/internal/platform/database"
	"github.com/RenzoGT/cubecore/services/api/internal/testsupport/pgtest"
	"github.com/RenzoGT/cubecore/services/api/internal/transport/httpapi"
	"github.com/RenzoGT/cubecore/services/api/migrations"
)

// Test-only authenticators. Production code has no way to inject a principal.

type fixedPrincipal struct{ id uuid.UUID }

func (f fixedPrincipal) Authenticate(*http.Request) (identity.Principal, bool, error) {
	return identity.Principal{MemberID: f.id}, true, nil
}

type rejectingAuth struct{}

func (rejectingAuth) Authenticate(*http.Request) (identity.Principal, bool, error) {
	return identity.Principal{}, false, httpapi.ErrInvalidCredential
}

var (
	ada       = pgtest.Member{ID: uuid.MustParse("0b5f1c3e-7a2d-4c1e-9f00-000000000001"), Handle: "ada", DisplayName: "Ada Cuber"}
	suspended = pgtest.Member{ID: uuid.MustParse("0b5f1c3e-7a2d-4c1e-9f00-000000000002"), Handle: "paused", DisplayName: "Paused", Status: "suspended"}
)

func testConfig(dbURL string) config.Config {
	return config.Config{
		Addr:             "127.0.0.1:0",
		DatabaseURL:      dbURL,
		DatabaseMaxConns: 4,
		ReadyTimeout:     2 * time.Second,
		RequestTimeout:   5 * time.Second,
		ShutdownTimeout:  5 * time.Second,
		LogLevel:         "error",
	}
}

func quietLogger() *slog.Logger { return slog.New(slog.NewTextHandler(io.Discard, nil)) }

func migrate(t *testing.T, dbURL string) {
	t.Helper()
	m, err := database.OpenMigrator(context.Background(), dbURL, migrations.FS, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer m.Close()
	if _, err := m.Up(context.Background()); err != nil {
		t.Fatalf("migrate: %v", err)
	}
}

// migratedDB returns a migrated database with two members.
func migratedDB(t *testing.T) string {
	t.Helper()
	dbURL := pgtest.NewDatabase(t)
	migrate(t, dbURL)
	pgtest.InsertMember(t, dbURL, ada)
	pgtest.InsertMember(t, dbURL, suspended)
	return dbURL
}

func startServer(t *testing.T, dbURL string, auth httpapi.Authenticator) *httptest.Server {
	t.Helper()
	a, err := app.New(context.Background(), testConfig(dbURL), quietLogger(), app.Options{Authenticator: auth})
	if err != nil {
		t.Fatalf("app.New: %v", err)
	}
	srv := httptest.NewServer(a.Handler())
	t.Cleanup(srv.Close)
	return srv
}

type gqlResponse struct {
	Status int             `json:"-"`
	Header http.Header     `json:"-"`
	Body   string          `json:"-"`
	Data   json.RawMessage `json:"data"`
	Errors []gqlError      `json:"errors"`
}

type gqlError struct {
	Message    string         `json:"message"`
	Path       []any          `json:"path"`
	Extensions map[string]any `json:"extensions"`
}

func post(t *testing.T, srv *httptest.Server, query string, headers map[string]string) gqlResponse {
	t.Helper()
	body, _ := json.Marshal(map[string]string{"query": query})
	req, _ := http.NewRequest(http.MethodPost, srv.URL+"/graphql", bytes.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	for k, v := range headers {
		req.Header.Set(k, v)
	}
	return do(t, req)
}

func do(t *testing.T, req *http.Request) gqlResponse {
	t.Helper()
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatalf("request: %v", err)
	}
	defer resp.Body.Close()
	raw, _ := io.ReadAll(resp.Body)
	out := gqlResponse{Status: resp.StatusCode, Header: resp.Header, Body: string(raw)}
	if strings.HasPrefix(resp.Header.Get("Content-Type"), "application/json") {
		if err := json.Unmarshal(raw, &out); err != nil {
			t.Fatalf("decode %q: %v", raw, err)
		}
	}
	return out
}

func get(t *testing.T, srv *httptest.Server, path string) gqlResponse {
	t.Helper()
	req, _ := http.NewRequest(http.MethodGet, srv.URL+path, nil)
	return do(t, req)
}

func requireCode(t *testing.T, r gqlResponse, code string) gqlError {
	t.Helper()
	if len(r.Errors) != 1 {
		t.Fatalf("errors = %s, want exactly one %s", r.Body, code)
	}
	if got := r.Errors[0].Extensions["code"]; got != code {
		t.Fatalf("error code = %v, want %s (body %s)", got, code, r.Body)
	}
	return r.Errors[0]
}

const meQuery = `query Me { me { id handle displayName createdAt } }`

// API-01 / BE1: anonymous access is denied without revealing anything.
func TestMeDeniesAnonymousRequests(t *testing.T) {
	srv := startServer(t, migratedDB(t), httpapi.ClosedAuthenticator{})

	// Headers a development bypass might look for must change nothing.
	r := post(t, srv, meQuery, map[string]string{
		"Authorization": "Bearer anything",
		"Cookie":        "session=anything",
		"X-Member-Id":   ada.ID.String(),
		"X-User-Id":     ada.ID.String(),
	})
	if r.Status != http.StatusOK {
		t.Fatalf("status = %d, want 200", r.Status)
	}
	if string(r.Data) != "null" {
		t.Fatalf("data = %s, want null", r.Data)
	}
	e := requireCode(t, r, "UNAUTHENTICATED")
	if e.Message != "authentication required" {
		t.Fatalf("message = %q", e.Message)
	}
	if got := r.Header.Get("Cache-Control"); got != "no-store" {
		t.Fatalf("Cache-Control = %q, want no-store", got)
	}
	if strings.Contains(r.Body, ada.Handle) || strings.Contains(r.Body, ada.ID.String()) {
		t.Fatalf("anonymous response leaks member data: %s", r.Body)
	}
}

// API-01 / BE1: an injected test principal reads exactly its own viewer.
func TestMeReturnsAuthenticatedViewer(t *testing.T) {
	srv := startServer(t, migratedDB(t), fixedPrincipal{id: ada.ID})

	r := post(t, srv, meQuery, nil)
	if r.Status != http.StatusOK || len(r.Errors) != 0 {
		t.Fatalf("status %d body %s", r.Status, r.Body)
	}
	want := `{"me":{"id":"0b5f1c3e-7a2d-4c1e-9f00-000000000001","handle":"ada","displayName":"Ada Cuber","createdAt":"2026-12-18T12:00:00Z"}}`
	if string(r.Data) != want {
		t.Fatalf("data = %s\nwant   %s", r.Data, want)
	}
	if r.Header.Get(httpHeaderRequestID) == "" {
		t.Fatal("missing X-Request-Id")
	}
}

const httpHeaderRequestID = "X-Request-Id"

func TestMeDeniesSuspendedAndUnknownMembersAlike(t *testing.T) {
	dbURL := migratedDB(t)
	for name, id := range map[string]uuid.UUID{"suspended": suspended.ID, "unknown": uuid.New()} {
		t.Run(name, func(t *testing.T) {
			r := post(t, startServer(t, dbURL, fixedPrincipal{id: id}), meQuery, nil)
			e := requireCode(t, r, "UNAUTHENTICATED")
			if e.Message != "authentication required" || string(r.Data) != "null" {
				t.Fatalf("unexpected response %s", r.Body)
			}
		})
	}
}

func TestInvalidCredentialIsRejectedAtTheGate(t *testing.T) {
	r := post(t, startServer(t, migratedDB(t), rejectingAuth{}), meQuery, nil)
	if r.Status != http.StatusUnauthorized {
		t.Fatalf("status = %d, want 401", r.Status)
	}
	requireCode(t, r, "UNAUTHENTICATED")
}

func TestPrivateFieldsCannotBeQueried(t *testing.T) {
	srv := startServer(t, migratedDB(t), fixedPrincipal{id: ada.ID})
	for _, field := range []string{"status", "email", "handleNormalized"} {
		r := post(t, srv, `{ me { id `+field+` } }`, nil)
		requireCode(t, r, "GRAPHQL_VALIDATION_FAILED")
		if strings.Contains(r.Body, "active") || strings.Contains(r.Body, ada.ID.String()) {
			t.Fatalf("validation failure leaked data: %s", r.Body)
		}
	}
}

func TestIntrospectionIsDisabled(t *testing.T) {
	r := post(t, startServer(t, migratedDB(t), fixedPrincipal{id: ada.ID}), `{ __schema { types { name } } }`, nil)
	if len(r.Errors) == 0 || strings.Contains(r.Body, "Viewer") {
		t.Fatalf("introspection answered: %s", r.Body)
	}
}

func TestGraphQLTransportLimits(t *testing.T) {
	srv := startServer(t, migratedDB(t), fixedPrincipal{id: ada.ID})

	if r := get(t, srv, "/graphql?query={me{id}}"); r.Status != http.StatusMethodNotAllowed {
		t.Fatalf("GET status = %d, want 405", r.Status)
	}

	huge := `{"query":"{ me { id } }","variables":{"pad":"` + strings.Repeat("x", 300<<10) + `"}}`
	req, _ := http.NewRequest(http.MethodPost, srv.URL+"/graphql", strings.NewReader(huge))
	req.Header.Set("Content-Type", "application/json")
	if r := do(t, req); r.Status != http.StatusRequestEntityTooLarge {
		t.Fatalf("oversized status = %d, want 413", r.Status)
	}

	req, _ = http.NewRequest(http.MethodPost, srv.URL+"/graphql", strings.NewReader(`query=%7Bme%7Bid%7D%7D`))
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	if r := do(t, req); r.Status == http.StatusOK && !strings.Contains(r.Body, "errors") {
		t.Fatalf("form-encoded request executed: %s", r.Body)
	}
}

func TestProbesBeforeMigration(t *testing.T) {
	srv := startServer(t, pgtest.NewDatabase(t), httpapi.ClosedAuthenticator{})
	if r := get(t, srv, "/healthz"); r.Status != http.StatusOK {
		t.Fatalf("healthz = %d", r.Status)
	}
	r := get(t, srv, "/readyz")
	if r.Status != http.StatusServiceUnavailable {
		t.Fatalf("readyz = %d, want 503", r.Status)
	}
	if want := `{"status":"not_ready","checks":{"database":"ok","schema":"missing"}}`; strings.TrimSpace(r.Body) != want {
		t.Fatalf("readyz body = %s, want %s", r.Body, want)
	}
}

func TestProbesAfterMigration(t *testing.T) {
	srv := startServer(t, migratedDB(t), httpapi.ClosedAuthenticator{})
	r := get(t, srv, "/readyz")
	if r.Status != http.StatusOK {
		t.Fatalf("readyz = %d body %s", r.Status, r.Body)
	}
	if want := `{"status":"ready","checks":{"database":"ok","schema":"ok"}}`; strings.TrimSpace(r.Body) != want {
		t.Fatalf("readyz body = %s", r.Body)
	}
}

// API-08 (database): liveness stays up, readiness and data reads fail safely.
func TestDatabaseOutage(t *testing.T) {
	dbURL := migratedDB(t)
	srv := startServer(t, dbURL, fixedPrincipal{id: ada.ID})
	if r := post(t, srv, meQuery, nil); len(r.Errors) != 0 {
		t.Fatalf("before outage: %s", r.Body)
	}

	pgtest.DropNow(t, dbURL)

	if r := get(t, srv, "/healthz"); r.Status != http.StatusOK {
		t.Fatalf("healthz during outage = %d, want 200", r.Status)
	}
	r := get(t, srv, "/readyz")
	if r.Status != http.StatusServiceUnavailable || !strings.Contains(r.Body, `"database":"unreachable"`) {
		t.Fatalf("readyz during outage = %d %s", r.Status, r.Body)
	}
	r = post(t, srv, meQuery, nil)
	e := requireCode(t, r, "UNAVAILABLE")
	if id, _ := e.Extensions["requestId"].(string); id == "" || id != r.Header.Get(httpHeaderRequestID) {
		t.Fatalf("requestId = %v, header %q", e.Extensions["requestId"], r.Header.Get(httpHeaderRequestID))
	}
	for _, leak := range []string{"cubecore_api_test", "SQLSTATE", "postgres", "dial"} {
		if strings.Contains(r.Body, leak) {
			t.Fatalf("error leaks %q: %s", leak, r.Body)
		}
	}
}

func TestServerStartsWhileDatabaseIsDown(t *testing.T) {
	srv := startServer(t, "postgres://nobody:nothing@127.0.0.1:1/none?sslmode=disable&connect_timeout=1", httpapi.ClosedAuthenticator{})
	if r := get(t, srv, "/healthz"); r.Status != http.StatusOK {
		t.Fatalf("healthz = %d", r.Status)
	}
	if r := get(t, srv, "/readyz"); r.Status != http.StatusServiceUnavailable {
		t.Fatalf("readyz = %d, want 503", r.Status)
	}
}

// blockingAuth holds a request inside the handler until released.
type blockingAuth struct {
	entered chan struct{}
	release chan struct{}
}

func (b blockingAuth) Authenticate(*http.Request) (identity.Principal, bool, error) {
	close(b.entered)
	<-b.release
	return identity.Principal{MemberID: ada.ID}, true, nil
}

func TestGracefulShutdownDrainsInFlightRequests(t *testing.T) {
	dbURL := migratedDB(t)
	auth := blockingAuth{entered: make(chan struct{}), release: make(chan struct{})}
	a, err := app.New(context.Background(), testConfig(dbURL), quietLogger(), app.Options{Authenticator: auth})
	if err != nil {
		t.Fatal(err)
	}
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	base := "http://" + ln.Addr().String()
	ctx, cancel := context.WithCancel(context.Background())
	served := make(chan error, 1)
	go func() { served <- a.Serve(ctx, ln) }()

	inflight := make(chan gqlResponse, 1)
	go func() {
		req, _ := http.NewRequest(http.MethodPost, base+"/graphql", strings.NewReader(`{"query":"{ me { handle } }"}`))
		req.Header.Set("Content-Type", "application/json")
		inflight <- do(t, req)
	}()
	<-auth.entered

	cancel()
	select {
	case err := <-served:
		t.Fatalf("Serve returned before in-flight request finished: %v", err)
	case <-time.After(200 * time.Millisecond):
	}
	if _, err := http.Get(base + "/healthz"); err == nil {
		t.Fatal("server accepted a new connection while draining")
	}

	close(auth.release)
	r := <-inflight
	if r.Status != http.StatusOK || string(r.Data) != `{"me":{"handle":"ada"}}` {
		t.Fatalf("in-flight request = %d %s", r.Status, r.Body)
	}
	select {
	case err := <-served:
		if err != nil {
			t.Fatalf("Serve: %v", err)
		}
	case <-time.After(5 * time.Second):
		t.Fatal("Serve did not return after drain")
	}
}

// Review P2 over HTTP: only a CubeCore-owned, compatible schema is ready.
func TestReadyzRejectsForeignAndIncompatibleSchemas(t *testing.T) {
	cases := []struct {
		name  string
		setup func(t *testing.T) string
		want  string
	}{
		{"foreign goose version 1", func(t *testing.T) string {
			url := pgtest.NewDatabase(t)
			pgtest.ApplyForeignGoose(t, url, `CREATE TABLE other_project (id int);`, ``)
			return url
		}, `{"status":"not_ready","checks":{"database":"ok","schema":"missing"}}`},
		{"foreign members table at version 1", func(t *testing.T) string {
			url := pgtest.NewDatabase(t)
			pgtest.ApplyForeignGoose(t, url, `CREATE TABLE members (other_id int);`, ``)
			return url
		}, `{"status":"not_ready","checks":{"database":"ok","schema":"missing"}}`},
		{"current version without members", func(t *testing.T) string {
			url := migratedDB(t)
			pgtest.Exec(t, url, `DROP TABLE members CASCADE`)
			return url
		}, `{"status":"not_ready","checks":{"database":"ok","schema":"incompatible"}}`},
		{"current version with incompatible members", func(t *testing.T) string {
			url := migratedDB(t)
			pgtest.Exec(t, url, `ALTER TABLE members DROP COLUMN handle`)
			return url
		}, `{"status":"not_ready","checks":{"database":"ok","schema":"incompatible"}}`},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			r := get(t, startServer(t, c.setup(t), httpapi.ClosedAuthenticator{}), "/readyz")
			if r.Status != http.StatusServiceUnavailable || strings.TrimSpace(r.Body) != c.want {
				t.Fatalf("readyz = %d %s, want 503 %s", r.Status, r.Body, c.want)
			}
		})
	}
}

// Retest P2: a nullable display_name breaks the viewer projection, so
// readiness must fail from the catalog alone, before any row holds NULL,
// and recover once the constraint is restored.
func TestReadyzRequiresNotNullViewerColumns(t *testing.T) {
	dbURL := migratedDB(t)
	srv := startServer(t, dbURL, fixedPrincipal{id: ada.ID})
	const wantMe = `{"me":{"id":"0b5f1c3e-7a2d-4c1e-9f00-000000000001","handle":"ada","displayName":"Ada Cuber","createdAt":"2026-12-18T12:00:00Z"}}`
	ready := `{"status":"ready","checks":{"database":"ok","schema":"ok"}}`
	incompatible := `{"status":"not_ready","checks":{"database":"ok","schema":"incompatible"}}`

	expect := func(step string, status int, body string, meOK bool) {
		t.Helper()
		r := get(t, srv, "/readyz")
		if r.Status != status || strings.TrimSpace(r.Body) != body {
			t.Fatalf("%s: readyz = %d %s, want %d %s", step, r.Status, r.Body, status, body)
		}
		for _, private := range []string{ada.Handle, ada.DisplayName, ada.ID.String(), "suspended", "display_name"} {
			if strings.Contains(r.Body, private) {
				t.Fatalf("%s: readyz leaks %q", step, private)
			}
		}
		me := post(t, srv, meQuery, nil)
		if meOK && (len(me.Errors) != 0 || string(me.Data) != wantMe) {
			t.Fatalf("%s: me = %s", step, me.Body)
		}
		if !meOK && len(me.Errors) == 0 {
			t.Fatalf("%s: me succeeded with a NULL display name: %s", step, me.Body)
		}
	}

	expect("healthy", http.StatusOK, ready, true)

	pgtest.Exec(t, dbURL, `ALTER TABLE members ALTER COLUMN display_name DROP NOT NULL`)
	expect("constraint dropped, no NULL rows", http.StatusServiceUnavailable, incompatible, true)

	pgtest.Exec(t, dbURL, `UPDATE members SET display_name = NULL WHERE handle = 'ada'`)
	expect("NULL display name", http.StatusServiceUnavailable, incompatible, false)

	pgtest.Exec(t, dbURL, `UPDATE members SET display_name = 'Ada Cuber' WHERE handle = 'ada';
		ALTER TABLE members ALTER COLUMN display_name SET NOT NULL`)
	expect("repaired", http.StatusOK, ready, true)
}

// Readiness on an empty members table also checks the constraint.
func TestReadyzRejectsNullableColumnOnEmptyTable(t *testing.T) {
	dbURL := pgtest.NewDatabase(t)
	migrate(t, dbURL)
	pgtest.Exec(t, dbURL, `ALTER TABLE members ALTER COLUMN display_name DROP NOT NULL`)
	r := get(t, startServer(t, dbURL, httpapi.ClosedAuthenticator{}), "/readyz")
	if want := `{"status":"not_ready","checks":{"database":"ok","schema":"incompatible"}}`; r.Status != http.StatusServiceUnavailable || strings.TrimSpace(r.Body) != want {
		t.Fatalf("readyz = %d %s, want 503 %s", r.Status, r.Body, want)
	}
}
