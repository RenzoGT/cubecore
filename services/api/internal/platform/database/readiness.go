package database

import (
	"context"

	"github.com/jackc/pgx/v5/pgxpool"
)

// Check results. They are safe to return from an unauthenticated probe.
const (
	StatusOK          = "ok"
	StatusUnreachable = "unreachable"
	StatusMissing     = "missing" // no Goose history: migrations never ran
	StatusBehind      = "behind"  // pending migrations
	StatusAhead       = "ahead"   // database migrated by a newer release
	StatusUnknown     = "unknown" // not evaluated
)

// Readiness is the outcome of one readiness check.
type Readiness struct {
	Database string `json:"database"`
	Schema   string `json:"schema"`
}

// Ready reports whether the service can serve product traffic.
func (r Readiness) Ready() bool {
	return r.Database == StatusOK && r.Schema == StatusOK
}

// SchemaChecker verifies connectivity and that the database schema version
// matches exactly what this binary was built for.
type SchemaChecker struct {
	Pool            *pgxpool.Pool
	ExpectedVersion int64
}

// Check runs two short queries. Callers bound ctx with a deadline.
func (c SchemaChecker) Check(ctx context.Context) Readiness {
	var hasHistory bool
	if err := c.Pool.QueryRow(ctx,
		`SELECT to_regclass(quote_ident(current_schema()) || '.' || $1) IS NOT NULL`, VersionTable,
	).Scan(&hasHistory); err != nil {
		return Readiness{Database: StatusUnreachable, Schema: StatusUnknown}
	}
	if !hasHistory {
		return Readiness{Database: StatusOK, Schema: StatusMissing}
	}
	var version *int64
	if err := c.Pool.QueryRow(ctx, `SELECT max(version_id) FROM goose_db_version`).Scan(&version); err != nil {
		return Readiness{Database: StatusUnreachable, Schema: StatusUnknown}
	}
	return Readiness{Database: StatusOK, Schema: compareVersion(version, c.ExpectedVersion)}
}

func compareVersion(current *int64, expected int64) string {
	switch {
	case current == nil:
		return StatusMissing
	case *current < expected:
		return StatusBehind
	case *current > expected:
		return StatusAhead
	default:
		return StatusOK
	}
}
