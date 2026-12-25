// Package app is the composition root. It wires configuration, the database
// pool, use cases and transports, and owns the server lifecycle.
package app

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net"
	"net/http"
	"slices"
	"sync/atomic"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/RenzoGT/cubecore/services/api/internal/dm"
	"github.com/RenzoGT/cubecore/services/api/internal/identity"
	"github.com/RenzoGT/cubecore/services/api/internal/identity/offlinegrant"
	"github.com/RenzoGT/cubecore/services/api/internal/learn"
	"github.com/RenzoGT/cubecore/services/api/internal/platform/config"
	"github.com/RenzoGT/cubecore/services/api/internal/platform/database"
	"github.com/RenzoGT/cubecore/services/api/internal/relationships"
	"github.com/RenzoGT/cubecore/services/api/internal/social"
	"github.com/RenzoGT/cubecore/services/api/internal/training"
	"github.com/RenzoGT/cubecore/services/api/internal/transport/graphql"
	"github.com/RenzoGT/cubecore/services/api/internal/transport/httpapi"
	"github.com/RenzoGT/cubecore/services/api/migrations"
)

// App is one running API process.
type App struct {
	cfg      config.Config
	logger   *slog.Logger
	pool     *pgxpool.Pool
	handler  http.Handler
	draining atomic.Bool
	social   *social.Service
}

// Options are the adapters behind the configuration. The zero value is the
// production wiring: session cookies authenticate, and the credential
// provider and mailer are closed because BE2 configures no live provider.
type Options struct {
	// Authenticator replaces cookie sessions. Tests only.
	Authenticator httpapi.Authenticator
	// Provider verifies primary credentials. Nil means identity.ClosedProvider.
	Provider identity.CredentialProvider
	// Mailer delivers challenge codes. Nil means identity.ClosedMailer.
	Mailer identity.Mailer
	// Now replaces the clock. Tests only.
	Now func() time.Time
	// MediaProcessor and Lessons are local adapters wired by the integration tests.
	MediaProcessor social.MediaProcessor
	Lessons        social.Lessons
}

// New builds the application.
func New(ctx context.Context, cfg config.Config, logger *slog.Logger, opts Options) (*App, error) {
	expected, err := database.MigrationsLatestVersion(migrations.FS)
	if err != nil {
		return nil, err
	}
	grants, err := grantKeys(cfg)
	if err != nil {
		return nil, err
	}
	now := opts.Now
	if now == nil {
		now = time.Now
	}
	pool, err := database.OpenPool(ctx, cfg.DatabaseURL, database.PoolOptions{MaxConns: cfg.DatabaseMaxConns})
	if err != nil {
		return nil, err
	}
	a := &App{cfg: cfg, logger: logger, pool: pool}

	var secret *identity.Secret
	var cursorKey []byte
	if cfg.AuthSecret != nil {
		secret = &identity.Secret{Version: cfg.AuthSecret.Version, Key: cfg.AuthSecret.Key}
		cursorKey = secret.Derive("cursor")
	}
	sessions := identity.NewAuthService(identity.Config{
		DB: pool, Provider: opts.Provider, Mailer: opts.Mailer, Secret: secret,
		Grants: grants, Logger: logger, Now: now,
	})
	auth := opts.Authenticator
	if auth == nil {
		auth = httpapi.SessionAuthenticator{Sessions: sessions}
	}
	var socialKey, learnKey []byte
	if secret != nil {
		socialKey = secret.Derive("be4-social")
		learnKey = secret.Derive("learn-v1-cursor")
	}
	catalog := learn.New(pool, learnKey, now)
	lessons := opts.Lessons
	if lessons == nil {
		lessons = catalog
	}
	// Private contact stays closed: no policy, no limits and no route. Only its
	// step inside the block transaction runs.
	contacts := dm.New(pool, now, nil, dm.Limits{})
	a.social = social.New(pool, socialKey, now, opts.MediaProcessor, lessons, social.WithBlockStep(contacts.BlockStep))
	resolver := &graphql.Resolver{
		Learn:         catalog,
		Social:        a.social,
		Viewers:       identity.NewViewerService(pool),
		Relationships: relationships.NewService(pool, cursorKey, now),
		Training:      training.NewService(pool, now),
	}
	a.handler = httpapi.NewRouter(httpapi.Options{
		Logger: logger,
		Readiness: database.SchemaChecker{
			Pool:            pool,
			ExpectedVersion: expected,
			Required:        slices.Concat(identity.RequiredSchema, relationships.RequiredSchema, training.RequiredSchema, social.RequiredSchema, learn.CatalogSchema, learn.ProgressSchema, dm.RequiredSchema),
		},
		ReadyTimeout:   cfg.ReadyTimeout,
		RequestTimeout: cfg.RequestTimeout,
		Authenticator:  auth,
		GraphQL:        graphql.NewHandler(resolver, logger),
		Media:          a.social.MediaHandler(),
		Draining:       &a.draining,
		PublicOrigin:   cfg.PublicOrigin,
		Auth: &httpapi.AuthOptions{
			Service: sessions, PublicOrigin: cfg.PublicOrigin, Logger: logger, Now: now,
		},
	})
	return a, nil
}

// grantKeys parses the offline grant keys. No signing key keeps enrollment
// closed.
func grantKeys(cfg config.Config) (*identity.GrantKeys, error) {
	if cfg.GrantSigningKey == nil {
		return nil, nil
	}
	key, err := offlinegrant.ParsePrivateKey(cfg.GrantSigningKey.DER)
	if err != nil {
		return nil, fmt.Errorf("%s: %w", config.EnvGrantSigningKey, err)
	}
	g := &identity.GrantKeys{Signer: offlinegrant.Signer{KeyID: cfg.GrantSigningKey.KeyID, Key: key}}
	for _, k := range cfg.GrantVerifyKeys {
		pub, err := offlinegrant.ParsePublicKey(k.DER)
		if err != nil {
			return nil, fmt.Errorf("%s: %w", config.EnvGrantVerifyKeys, err)
		}
		g.Previous = append(g.Previous, offlinegrant.Key{KeyID: k.KeyID, Public: pub})
	}
	return g, nil
}

// Handler exposes the HTTP handler, mainly for tests.
func (a *App) Handler() http.Handler { return a.handler }

// Serve accepts connections on ln until ctx is cancelled, then stops
// reporting ready, drains in-flight requests within the shutdown timeout and
// closes the database pool.
func (a *App) Serve(ctx context.Context, ln net.Listener) error {
	srv := &http.Server{
		Handler:           a.handler,
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      a.cfg.RequestTimeout + 5*time.Second,
		IdleTimeout:       60 * time.Second,
		MaxHeaderBytes:    32 << 10,
		ErrorLog:          slog.NewLogLogger(a.logger.Handler(), slog.LevelWarn),
	}
	defer a.pool.Close()
	workerCtx, cancelWorker := context.WithCancel(ctx)
	workerDone := make(chan struct{})
	go func() {
		defer close(workerDone)
		a.runSocial(workerCtx)
	}()
	defer func() {
		cancelWorker()
		<-workerDone
	}()

	serveErr := make(chan error, 1)
	go func() { serveErr <- srv.Serve(ln) }()
	a.logger.Info("api listening", slog.String("addr", ln.Addr().String()))

	select {
	case err := <-serveErr:
		return fmt.Errorf("serve: %w", err)
	case <-ctx.Done():
	}

	a.draining.Store(true)
	a.logger.Info("shutting down", slog.Duration("timeout", a.cfg.ShutdownTimeout))
	shutdownCtx, cancel := context.WithTimeout(context.Background(), a.cfg.ShutdownTimeout)
	defer cancel()
	if err := srv.Shutdown(shutdownCtx); err != nil {
		_ = srv.Close()
		return fmt.Errorf("shutdown: %w", err)
	}
	if err := <-serveErr; err != nil && !errors.Is(err, http.ErrServerClosed) {
		return fmt.Errorf("serve: %w", err)
	}
	a.logger.Info("shutdown complete")
	return nil
}

func (a *App) runSocial(ctx context.Context) {
	poll := time.NewTicker(time.Second)
	defer poll.Stop()
	cleanup := time.NewTicker(time.Minute)
	defer cleanup.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-poll.C:
			run, cancel := context.WithTimeout(ctx, a.cfg.RequestTimeout)
			_, err := a.social.ProcessOne(run)
			cancel()
			if err != nil && ctx.Err() == nil {
				a.logger.WarnContext(ctx, "media processing will be retried")
			}
		case <-cleanup.C:
			run, cancel := context.WithTimeout(ctx, a.cfg.RequestTimeout)
			err := a.social.Cleanup(run)
			cancel()
			if err != nil && ctx.Err() == nil {
				a.logger.WarnContext(ctx, "social cleanup will be retried")
			}
		}
	}
}
