package database

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"io/fs"
	"log/slog"

	"github.com/pressly/goose/v3"
	"github.com/pressly/goose/v3/lock"
)

// VersionTable is the Goose bookkeeping table in the connection's schema.
const VersionTable = "goose_db_version"

// ErrUnknownDatabase is returned when the target database already holds
// relations that Goose did not create. Migrations refuse to touch it.
var ErrUnknownDatabase = errors.New("database: refusing to migrate a non-empty database without Goose history; use a dedicated database for the Go service")

// Migrator applies the embedded Goose migrations.
type Migrator struct {
	db       *sql.DB
	provider *goose.Provider
}

// NewMigrator prepares migrations from fsys. A session-level advisory lock
// serializes concurrent runs against the same database.
func NewMigrator(db *sql.DB, fsys fs.FS, logger *slog.Logger) (*Migrator, error) {
	locker, err := lock.NewPostgresSessionLocker()
	if err != nil {
		return nil, fmt.Errorf("database: create migration lock: %w", err)
	}
	opts := []goose.ProviderOption{goose.WithSessionLocker(locker)}
	if logger != nil {
		opts = append(opts, goose.WithSlog(logger), goose.WithVerbose(true))
	}
	provider, err := goose.NewProvider(goose.DialectPostgres, db, fsys, opts...)
	if err != nil {
		return nil, fmt.Errorf("database: load migrations: %w", err)
	}
	return &Migrator{db: db, provider: provider}, nil
}

// LatestVersion is the newest migration version the binary knows about.
func (m *Migrator) LatestVersion() int64 {
	return LatestVersion(m.provider.ListSources())
}

// Up applies every pending migration. Each migration runs in its own
// transaction, so a failure leaves the database at the previous version.
func (m *Migrator) Up(ctx context.Context) ([]*goose.MigrationResult, error) {
	if err := m.checkOwnership(ctx); err != nil {
		return nil, err
	}
	return m.provider.Up(ctx)
}

// Down rolls back the most recent migration.
func (m *Migrator) Down(ctx context.Context) (*goose.MigrationResult, error) {
	if err := m.checkOwnership(ctx); err != nil {
		return nil, err
	}
	return m.provider.Down(ctx)
}

// Status lists every known migration and whether it is applied.
func (m *Migrator) Status(ctx context.Context) ([]*goose.MigrationStatus, error) {
	if err := m.checkOwnership(ctx); err != nil {
		return nil, err
	}
	return m.provider.Status(ctx)
}

// checkOwnership accepts an empty schema or one that already has Goose history.
func (m *Migrator) checkOwnership(ctx context.Context) error {
	var hasHistory bool
	if err := m.db.QueryRowContext(ctx,
		`SELECT to_regclass(quote_ident(current_schema()) || '.' || $1) IS NOT NULL`, VersionTable,
	).Scan(&hasHistory); err != nil {
		return fmt.Errorf("database: inspect migration history: %w", err)
	}
	if hasHistory {
		return nil
	}
	var relations int
	if err := m.db.QueryRowContext(ctx,
		`SELECT count(*) FROM pg_catalog.pg_class c
		   JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
		  WHERE n.nspname = current_schema()`,
	).Scan(&relations); err != nil {
		return fmt.Errorf("database: inspect schema: %w", err)
	}
	if relations > 0 {
		return ErrUnknownDatabase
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
