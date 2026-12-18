// Package pgtest creates throwaway PostgreSQL databases for integration tests.
//
// Set CUBECORE_API_TEST_DATABASE_URL to an administrative URL on a disposable
// PostgreSQL 17 server, such as the one in services/api/compose.yaml. Each
// test gets a freshly created, randomly named database that is dropped on
// cleanup. Other databases on the server are never touched.
//
// Without the variable the tests are skipped, unless
// CUBECORE_API_REQUIRE_DB_TESTS=1, which turns the skip into a failure (CI).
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

// Environment variables read by this package.
const (
	EnvAdminURL = "CUBECORE_API_TEST_DATABASE_URL"
	EnvRequire  = "CUBECORE_API_REQUIRE_DB_TESTS"
)

const testPrefix = "cubecore_api_test_"

// NewDatabase creates an empty database and returns its connection URL.
func NewDatabase(t testing.TB) string {
	t.Helper()
	admin := os.Getenv(EnvAdminURL)
	if admin == "" {
		if os.Getenv(EnvRequire) == "1" {
			t.Fatalf("%s is required when %s=1", EnvAdminURL, EnvRequire)
		}
		t.Skipf("set %s to run PostgreSQL integration tests", EnvAdminURL)
	}
	cfg, err := pgx.ParseConfig(admin)
	if err != nil {
		t.Fatalf("pgtest: invalid %s", EnvAdminURL)
	}

	var suffix [6]byte
	_, _ = rand.Read(suffix[:])
	name := testPrefix + hex.EncodeToString(suffix[:])

	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	conn, err := pgx.ConnectConfig(ctx, cfg)
	if err != nil {
		t.Fatalf("pgtest: connect to admin database: %v", err)
	}
	defer conn.Close(ctx)
	var major int
	if err := conn.QueryRow(ctx, "SELECT current_setting('server_version_num')::int / 10000").Scan(&major); err != nil {
		t.Fatalf("pgtest: read server version: %v", err)
	}
	if major != 17 {
		t.Fatalf("pgtest: PostgreSQL 17 required, server is %d", major)
	}
	if _, err := conn.Exec(ctx, "CREATE DATABASE "+pgx.Identifier{name}.Sanitize()); err != nil {
		t.Fatalf("pgtest: create database: %v", err)
	}
	t.Cleanup(func() {
		ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
		defer cancel()
		conn, err := pgx.ConnectConfig(ctx, cfg)
		if err != nil {
			t.Errorf("pgtest: reconnect for cleanup: %v", err)
			return
		}
		defer conn.Close(ctx)
		if _, err := conn.Exec(ctx, "DROP DATABASE IF EXISTS "+pgx.Identifier{name}.Sanitize()+" WITH (FORCE)"); err != nil {
			t.Errorf("pgtest: drop database %s: %v", name, err)
		}
	})

	u, err := url.Parse(admin)
	if err != nil {
		t.Fatalf("pgtest: %s must be a postgres:// URL", EnvAdminURL)
	}
	u.Path = "/" + name
	return u.String()
}

// DropNow drops the database behind url immediately, terminating its
// connections, to simulate an outage. It only accepts databases created by
// NewDatabase.
func DropNow(t testing.TB, dbURL string) {
	t.Helper()
	u, err := url.Parse(dbURL)
	if err != nil {
		t.Fatalf("pgtest: parse url: %v", err)
	}
	name := strings.TrimPrefix(u.Path, "/")
	if !strings.HasPrefix(name, testPrefix) {
		t.Fatalf("pgtest: refusing to drop %q, not a test database", name)
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	conn, err := pgx.Connect(ctx, os.Getenv(EnvAdminURL))
	if err != nil {
		t.Fatalf("pgtest: connect to admin database: %v", err)
	}
	defer conn.Close(ctx)
	if _, err := conn.Exec(ctx, "DROP DATABASE "+pgx.Identifier{name}.Sanitize()+" WITH (FORCE)"); err != nil {
		t.Fatalf("pgtest: drop database: %v", err)
	}
}
