package database

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"io/fs"
	"log/slog"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/jackc/pgx/v5/stdlib"
	"github.com/pressly/goose/v3"
	"github.com/pressly/goose/v3/lock"
)

// VersionTable is the CubeCore-specific Goose history table. Its name is the
// ownership marker: a generic goose_db_version table belongs to some other
// project and never proves that this service owns the schema.
const VersionTable = "cubecore_api_schema_migrations"

var (
	// ErrUnknownDatabase is returned when the schema holds relations but no
	// CubeCore migration history. The migrator never adopts existing data.
	ErrUnknownDatabase = errors.New("database: refusing to touch a non-empty schema without CubeCore migration history; use a dedicated database for the Go service")
	// ErrNoHistory is returned by status and rollback on an empty schema, so
	// that read-only or destructive commands never bootstrap a history table.
	ErrNoHistory = errors.New("database: no CubeCore migration history; run up first")
)

// Migrator applies the embedded Goose migrations.
type Migrator struct {
	pool     *pgxpool.Pool
	db       *sql.DB
	provider *goose.Provider
}

// OpenMigrator connects to url and prepares migrations from fsys. All of its
// connections are pinned to the owned schema (see PinSchema), so history,
// ownership checks and migration DDL share one schema. A session-level
// advisory lock serializes concurrent runs against the same database.
func OpenMigrator(ctx context.Context, url string, fsys fs.FS, logger *slog.Logger) (*Migrator, error) {
	pool, err := OpenPool(ctx, url, PoolOptions{MaxConns: 2})
	if err != nil {
		return nil, err
	}
	m, err := newMigrator(pool, fsys, logger)
	if err != nil {
		pool.Close()
		return nil, err
	}
	return m, nil
}

func newMigrator(pool *pgxpool.Pool, fsys fs.FS, logger *slog.Logger) (*Migrator, error) {
	db := stdlib.OpenDBFromPool(pool)
	locker, err := lock.NewPostgresSessionLocker()
	if err != nil {
		return nil, fmt.Errorf("database: create migration lock: %w", err)
	}
	opts := []goose.ProviderOption{
		goose.WithTableName(VersionTable),
		goose.WithSessionLocker(locker),
	}
	if logger != nil {
		opts = append(opts, goose.WithSlog(logger))
	}
	provider, err := goose.NewProvider(goose.DialectPostgres, db, fsys, opts...)
	if err != nil {
		return nil, fmt.Errorf("database: load migrations: %w", err)
	}
	return &Migrator{pool: pool, db: db, provider: provider}, nil
}

// Close releases the migrator's connections.
func (m *Migrator) Close() {
	_ = m.db.Close()
	m.pool.Close()
}

// LatestVersion is the newest migration version the binary knows about.
func (m *Migrator) LatestVersion() int64 {
	return LatestVersion(m.provider.ListSources())
}

// Up applies every pending migration. Each migration runs in its own
// transaction, so a failure leaves the database at the previous version.
// Only an empty schema may be bootstrapped.
func (m *Migrator) Up(ctx context.Context) ([]*goose.MigrationResult, error) {
	if err := m.checkOwnership(ctx, true); err != nil {
		return nil, err
	}
	return m.provider.Up(ctx)
}

// Down rolls back the most recent migration.
func (m *Migrator) Down(ctx context.Context) (*goose.MigrationResult, error) {
	if err := m.checkOwnership(ctx, false); err != nil {
		return nil, err
	}
	return m.provider.Down(ctx)
}

// Status lists every known migration and whether it is applied.
func (m *Migrator) Status(ctx context.Context) ([]*goose.MigrationStatus, error) {
	if err := m.checkOwnership(ctx, false); err != nil {
		return nil, err
	}
	return m.provider.Status(ctx)
}

// checkOwnership runs before every provider call. It accepts a schema with
// CubeCore history and, when bootstrap is true, a completely empty schema.
// Anything else, including another project's Goose history, is refused
// before Goose can read or write it.
func (m *Migrator) checkOwnership(ctx context.Context, bootstrap bool) error {
	var hasHistory bool
	if err := m.db.QueryRowContext(ctx,
		`SELECT to_regclass(quote_ident(current_schema()) || '.' || $1) IS NOT NULL`, VersionTable,
	).Scan(&hasHistory); err != nil {
		return fmt.Errorf("database: inspect migration history: %w", err)
	}
	if hasHistory {
		return nil
	}
	// Tables, views, sequences, indexes, standalone types and functions all
	// count: any of them means another owner has used this schema.
	var objects int
	if err := m.db.QueryRowContext(ctx, `
		WITH ns AS (SELECT oid FROM pg_catalog.pg_namespace WHERE nspname = current_schema())
		SELECT (SELECT count(*) FROM pg_catalog.pg_class c, ns WHERE c.relnamespace = ns.oid)
		     + (SELECT count(*) FROM pg_catalog.pg_type t, ns
		         WHERE t.typnamespace = ns.oid AND t.typrelid = 0 AND t.typelem = 0)
		     + (SELECT count(*) FROM pg_catalog.pg_proc p, ns WHERE p.pronamespace = ns.oid)`,
	).Scan(&objects); err != nil {
		return fmt.Errorf("database: inspect schema: %w", err)
	}
	if objects > 0 {
		return ErrUnknownDatabase
	}
	if !bootstrap {
		return ErrNoHistory
	}
	return nil
}

// LatestVersion returns the highest version among sources.
func LatestVersion(sources []*goose.Source) int64 {
	var latest int64
	for _, s := range sources {
		if s.Version > latest {
			latest = s.Version
		}
	}
	return latest
}

// MigrationsLatestVersion reads the newest version in fsys without a database.
func MigrationsLatestVersion(fsys fs.FS) (int64, error) {
	// A provider needs a non-nil *sql.DB but does not use it to list sources.
	provider, err := goose.NewProvider(goose.DialectPostgres, &sql.DB{}, fsys)
	if err != nil {
		return 0, fmt.Errorf("database: load migrations: %w", err)
	}
	return LatestVersion(provider.ListSources()), nil
}
