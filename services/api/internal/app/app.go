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
	"sync/atomic"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/RenzoGT/cubecore/services/api/internal/identity"
	"github.com/RenzoGT/cubecore/services/api/internal/platform/config"
	"github.com/RenzoGT/cubecore/services/api/internal/platform/database"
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
}

// New builds the application. auth decides how requests obtain a principal;
// production passes httpapi.ClosedAuthenticator until BE2.
func New(ctx context.Context, cfg config.Config, logger *slog.Logger, auth httpapi.Authenticator) (*App, error) {
	expected, err := database.MigrationsLatestVersion(migrations.FS)
	if err != nil {
		return nil, err
	}
	pool, err := database.OpenPool(ctx, cfg.DatabaseURL, database.PoolOptions{MaxConns: cfg.DatabaseMaxConns})
	if err != nil {
		return nil, err
	}
	a := &App{cfg: cfg, logger: logger, pool: pool}
	resolver := &graphql.Resolver{Viewers: identity.NewViewerService(pool)}
	a.handler = httpapi.NewRouter(httpapi.Options{
		Logger: logger,
		Readiness: database.SchemaChecker{
			Pool:            pool,
			ExpectedVersion: expected,
			Required:        identity.RequiredSchema,
		},
		ReadyTimeout:   cfg.ReadyTimeout,
		RequestTimeout: cfg.RequestTimeout,
		Authenticator:  auth,
		GraphQL:        graphql.NewHandler(resolver, logger),
		Draining:       &a.draining,
	})
	return a, nil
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
