package app_test

// A local integration server for WEB3-INT and G1 rehearsals. It exists only
// in this _test.go file, so the production binary keeps sign-in closed.
// Usage is in docs/training-contract.md#local-integration-server.

import (
	"context"
	"encoding/json"
	"log/slog"
	"net"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/RenzoGT/cubecore/services/api/internal/app"
	"github.com/RenzoGT/cubecore/services/api/internal/identity"
	"github.com/RenzoGT/cubecore/services/api/internal/testsupport/mediadata"
)

// Environment of the local server. Unset means the test is skipped.
const (
	envLocalAddr    = "CUBECORE_API_LOCAL_SERVER"  // API address, e.g. 127.0.0.1:3002
	envLocalControl = "CUBECORE_API_LOCAL_CONTROL" // test control address, e.g. 127.0.0.1:3012
	envLocalOrigin  = "CUBECORE_API_LOCAL_ORIGIN"  // browser origin, default http://localhost:3000
)

// TestLocalIntegrationServer runs the real API with real cookie sessions,
// offline enrollment and training sync on a fresh disposable database. The
// credential provider and mailbox are the deterministic test doubles. A
// separate loopback control port mints provider proofs and reads codes.
// The database is dropped when the process stops (Ctrl-C).
func TestLocalIntegrationServer(t *testing.T) {
	addr, control := os.Getenv(envLocalAddr), os.Getenv(envLocalControl)
	if addr == "" || control == "" {
		t.Skipf("set %s and %s to run the local integration server", envLocalAddr, envLocalControl)
	}
	for _, a := range []string{addr, control} {
		if host, _, err := net.SplitHostPort(a); err != nil || (host != "127.0.0.1" && host != "localhost" && host != "::1") {
			t.Fatalf("%s must be a loopback address", a)
		}
	}
	dbURL := migratedDB(t)
	cfg := authConfig(dbURL)
	if origin := os.Getenv(envLocalOrigin); origin != "" {
		cfg.PublicOrigin = origin
	}
	provider, mail := newFakeProvider(), &mailbox{}
	logger := slog.New(slog.NewTextHandler(os.Stderr, &slog.HandlerOptions{Level: slog.LevelInfo}))
	a, err := app.New(context.Background(), cfg, logger, app.Options{Provider: provider, Mailer: mail, MediaProcessor: mediadata.Processor{}, Lessons: mediadata.Lessons{}})
	if err != nil {
		t.Fatal(err)
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	ln, err := net.Listen("tcp", addr)
	if err != nil {
		t.Fatal(err)
	}
	go func() { _ = a.Serve(ctx, ln) }()

	mux := http.NewServeMux()
	// POST /proof {"subject","email","provider":"password|google"} -> {"proof"}
	mux.HandleFunc("POST /proof", func(w http.ResponseWriter, r *http.Request) {
		var in struct{ Subject, Email, Provider string }
		if json.NewDecoder(r.Body).Decode(&in) != nil || in.Subject == "" || in.Email == "" {
			http.Error(w, "subject and email required", http.StatusBadRequest)
			return
		}
		if in.Provider == "" {
			in.Provider = identity.ProviderPassword
		}
		u := user{subject: in.Subject, provider: in.Provider, email: strings.ToLower(in.Email), verified: true}
		_ = json.NewEncoder(w).Encode(map[string]string{"proof": provider.proof(u, time.Now())})
	})
	// GET /mail?to=<email> -> the latest challenge sent to that address
	mux.HandleFunc("GET /mail", func(w http.ResponseWriter, r *http.Request) {
		to := strings.ToLower(r.URL.Query().Get("to"))
		mail.mu.Lock()
		defer mail.mu.Unlock()
		for i := len(mail.msgs) - 1; i >= 0; i-- {
			if mail.msgs[i].To == to {
				_ = json.NewEncoder(w).Encode(mail.msgs[i])
				return
			}
		}
		http.NotFound(w, r)
	})
	// GET /installation -> a fresh canonical installation UUID per member and device
	mux.HandleFunc("GET /installation", func(w http.ResponseWriter, _ *http.Request) {
		_ = json.NewEncoder(w).Encode(map[string]string{"installationId": uuid.NewString()})
	})
	ctl := &http.Server{Addr: control, Handler: mux, ReadHeaderTimeout: 5 * time.Second}
	go func() { _ = ctl.ListenAndServe() }()
	defer ctl.Close()

	t.Logf("API on http://%s (origin %s), control on http://%s, database %s", addr, cfg.PublicOrigin, control, redact(dbURL))
	<-ctx.Done() // pgtest drops the database during cleanup
}

func redact(u string) string {
	if i := strings.LastIndex(u, "/"); i >= 0 {
		return u[i+1:]
	}
	return ""
}
