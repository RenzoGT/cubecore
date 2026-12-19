package pgtest

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"net/url"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
)

// NewRoleWithSchema creates a login role inside the test database at dbURL,
// plus a schema with the role's name owned by it. With PostgreSQL's default
// search_path ("$user", public) that schema becomes the role's current
// schema while public stays visible behind it. The role can also create
// tables in public. It returns a URL that connects as the role.
func NewRoleWithSchema(t testing.TB, dbURL string) (roleURL, schema string) {
	t.Helper()
	var suffix [4]byte
	_, _ = rand.Read(suffix[:])
	role := "cubecheck_" + hex.EncodeToString(suffix[:])
	ident := pgx.Identifier{role}.Sanitize()

	u, err := url.Parse(dbURL)
	if err != nil || !strings.HasPrefix(strings.TrimPrefix(u.Path, "/"), testPrefix) {
		t.Fatalf("pgtest: %q is not a test database", dbURL)
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	conn, err := pgx.Connect(ctx, dbURL)
	if err != nil {
		t.Fatalf("pgtest: connect: %v", err)
	}
	defer conn.Close(ctx)
	if _, err := conn.Exec(ctx, "CREATE ROLE "+ident+" LOGIN PASSWORD '"+role+"'"); err != nil {
		t.Fatalf("pgtest: create role: %v", err)
	}
	t.Cleanup(func() { dropRole(t, dbURL, ident) })
	for _, stmt := range []string{
		"GRANT USAGE, CREATE ON SCHEMA public TO " + ident,
		"CREATE SCHEMA " + ident + " AUTHORIZATION " + ident,
	} {
		if _, err := conn.Exec(ctx, stmt); err != nil {
			t.Fatalf("pgtest: %s: %v", stmt, err)
		}
	}
	ru := *u
	ru.User = url.UserPassword(role, role)
	return ru.String(), role
}

func dropRole(t testing.TB, dbURL, ident string) {
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	if conn, err := pgx.Connect(ctx, dbURL); err == nil {
		_, _ = conn.Exec(ctx, "DROP OWNED BY "+ident+" CASCADE")
		_ = conn.Close(ctx)
	}
	conn, err := pgx.Connect(ctx, os.Getenv(EnvAdminURL))
	if err != nil {
		t.Errorf("pgtest: connect for role cleanup: %v", err)
		return
	}
	defer conn.Close(ctx)
	if _, err := conn.Exec(ctx, "DROP ROLE IF EXISTS "+ident); err != nil {
		t.Errorf("pgtest: drop role: %v", err)
	}
}
