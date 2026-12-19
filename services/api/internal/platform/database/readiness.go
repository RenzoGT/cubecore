package database

import (
	"context"
	"fmt"

	"github.com/jackc/pgx/v5/pgxpool"
)

// Check results. They are safe to return from an unauthenticated probe.
const (
	StatusOK           = "ok"
	StatusUnreachable  = "unreachable"
	StatusMissing      = "missing"      // no CubeCore migration history
	StatusBehind       = "behind"       // pending migrations
	StatusAhead        = "ahead"        // database migrated by a newer release
	StatusIncompatible = "incompatible" // version matches but required tables, columns, types or NOT NULL differ
	StatusUnknown      = "unknown"      // not evaluated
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

// TableRequirement is a table the binary reads and the columns it needs.
type TableRequirement struct {
	Name    string
	Columns map[string]Column
}

// Column is a required column. Type is printed by PostgreSQL's format_type.
// NotNull columns must carry a NOT NULL constraint in the catalog, because
// the code scans them into non-pointer values.
type Column struct {
	Type    string
	NotNull bool
}

// SchemaChecker verifies connectivity, CubeCore ownership, the exact
// migration version and the shape of every table the binary reads. A version
// number alone is not trusted: the tables must exist as the code expects.
type SchemaChecker struct {
	Pool            *pgxpool.Pool
	ExpectedVersion int64
	Required        []TableRequirement
}

// Check runs a few short catalog queries. Callers bound ctx with a deadline.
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
	if err := c.Pool.QueryRow(ctx, `SELECT max(version_id) FROM `+VersionTable).Scan(&version); err != nil {
		return Readiness{Database: StatusUnreachable, Schema: StatusUnknown}
	}
	if status := compareVersion(version, c.ExpectedVersion); status != StatusOK {
		return Readiness{Database: StatusOK, Schema: status}
	}
	for _, table := range c.Required {
		ok, err := c.tableMatches(ctx, table)
		if err != nil {
			return Readiness{Database: StatusUnreachable, Schema: StatusUnknown}
		}
		if !ok {
			return Readiness{Database: StatusOK, Schema: StatusIncompatible}
		}
	}
	return Readiness{Database: StatusOK, Schema: StatusOK}
}

func (c SchemaChecker) tableMatches(ctx context.Context, want TableRequirement) (bool, error) {
	rows, err := c.Pool.Query(ctx, `
		SELECT a.attname, format_type(a.atttypid, a.atttypmod), a.attnotnull
		  FROM pg_catalog.pg_attribute a
		  JOIN pg_catalog.pg_class c ON c.oid = a.attrelid
		  JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
		 WHERE n.nspname = current_schema()
		   AND c.relname = $1
		   AND c.relkind IN ('r', 'p')
		   AND a.attnum > 0
		   AND NOT a.attisdropped`, want.Name)
	if err != nil {
		return false, fmt.Errorf("inspect %s: %w", want.Name, err)
	}
	defer rows.Close()
	actual := make(map[string]Column)
	for rows.Next() {
		var name string
		var col Column
		if err := rows.Scan(&name, &col.Type, &col.NotNull); err != nil {
			return false, err
		}
		actual[name] = col
	}
	if err := rows.Err(); err != nil {
		return false, err
	}
	// The catalog decides; readiness never scans member rows.
	for name, col := range want.Columns {
		got, ok := actual[name]
		if !ok || got.Type != col.Type || (col.NotNull && !got.NotNull) {
			return false, nil
		}
	}
	return true, nil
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
