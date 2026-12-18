package pgtest

import (
	"context"
	"database/sql"
	"testing"
	"testing/fstest"

	_ "github.com/jackc/pgx/v5/stdlib" // registers the pgx database/sql driver
	"github.com/pressly/goose/v3"
)

// ApplyForeignGoose migrates dbURL as an unrelated Goose project would: the
// default goose_db_version table and one version 1 migration with upSQL.
// seedSQL then writes rows that must survive any CubeCore command.
func ApplyForeignGoose(t testing.TB, dbURL, upSQL, seedSQL string) {
	t.Helper()
	db, err := sql.Open("pgx", dbURL)
	if err != nil {
		t.Fatalf("pgtest: open: %v", err)
	}
	defer db.Close()
	fsys := fstest.MapFS{"00001_foreign.sql": {Data: []byte("-- +goose Up\n" + upSQL + "\n")}}
	provider, err := goose.NewProvider(goose.DialectPostgres, db, fsys)
	if err != nil {
		t.Fatalf("pgtest: foreign provider: %v", err)
	}
	if _, err := provider.Up(context.Background()); err != nil {
		t.Fatalf("pgtest: foreign up: %v", err)
	}
	if seedSQL != "" {
		if _, err := db.Exec(seedSQL); err != nil {
			t.Fatalf("pgtest: foreign seed: %v", err)
		}
	}
}

// Exec runs statements against dbURL, for shaping schema fixtures.
func Exec(t testing.TB, dbURL, statements string) {
	t.Helper()
	db, err := sql.Open("pgx", dbURL)
	if err != nil {
		t.Fatalf("pgtest: open: %v", err)
	}
	defer db.Close()
	if _, err := db.Exec(statements); err != nil {
		t.Fatalf("pgtest: exec: %v", err)
	}
}
