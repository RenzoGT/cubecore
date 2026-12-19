// Package database owns the PostgreSQL pool, migrations and schema checks.
package database

import (
	"context"
	"errors"
	"fmt"
	"net"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

// PoolOptions bounds the connection pool.
type PoolOptions struct {
	MaxConns int32
}

// OpenPool parses url and creates a lazy pool. It does not connect, so the
// service can start and report not ready while PostgreSQL is down.
//
// Every connection is pinned to a single schema: the one PostgreSQL resolves
// as current_schema() under the role's default search path. Unqualified names
// in queries and migrations can then never resolve to a table in another
// schema, such as public, when the owned table is missing.
func OpenPool(ctx context.Context, url string, opts PoolOptions) (*pgxpool.Pool, error) {
	cfg, err := pgxpool.ParseConfig(url)
	if err != nil {
		// The parse error can echo the URL, including its password.
		return nil, errors.New("database: invalid connection URL")
	}
	if opts.MaxConns > 0 {
		cfg.MaxConns = opts.MaxConns
	}
	if _, ok := cfg.ConnConfig.RuntimeParams["application_name"]; !ok {
		cfg.ConnConfig.RuntimeParams["application_name"] = "cubecore-api"
	}
	cfg.AfterConnect = PinSchema
	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		return nil, fmt.Errorf("database: create pool: %w", err)
	}
	return pool, nil
}

// ErrNoSchema means the role's search path names no existing schema.
var ErrNoSchema = errors.New("database: search_path resolves to no existing schema")

// PinSchema restricts conn's search path to its current schema. It runs on
// the connection itself, so the DDL and queries issued later on that same
// connection are scoped to the owned schema.
func PinSchema(ctx context.Context, conn *pgx.Conn) error {
	var schema *string
	if err := conn.QueryRow(ctx, `SELECT current_schema()`).Scan(&schema); err != nil {
		return fmt.Errorf("database: resolve schema: %w", err)
	}
	if schema == nil {
		return ErrNoSchema
	}
	if _, err := conn.Exec(ctx, `SELECT set_config('search_path', $1, false)`, pgx.Identifier{*schema}.Sanitize()); err != nil {
		return fmt.Errorf("database: pin search_path: %w", err)
	}
	return nil
}

// IsUnavailable reports whether err comes from a transient connectivity
// problem rather than from the query itself.
func IsUnavailable(err error) bool {
	if err == nil {
		return false
	}
	if errors.Is(err, context.DeadlineExceeded) || pgconn.Timeout(err) {
		return true
	}
	var connectErr *pgconn.ConnectError
	if errors.As(err, &connectErr) {
		return true
	}
	var netErr net.Error
	if errors.As(err, &netErr) {
		return true
	}
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) {
		switch {
		case len(pgErr.Code) == 5 && pgErr.Code[:2] == "08": // connection exception
			return true
		case pgErr.Code == "57P01", pgErr.Code == "57P02", pgErr.Code == "57P03", pgErr.Code == "53300":
			return true // shutdown, crash recovery, cannot connect now, too many connections
		}
	}
	return false
}
