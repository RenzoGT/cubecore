package database_test

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"io/fs"
	"slices"
	"strings"
	"testing"
	"testing/fstest"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	_ "github.com/jackc/pgx/v5/stdlib"

	"github.com/RenzoGT/cubecore/services/api/internal/dm"
	"github.com/RenzoGT/cubecore/services/api/internal/identity"
	"github.com/RenzoGT/cubecore/services/api/internal/learn"
	"github.com/RenzoGT/cubecore/services/api/internal/platform/database"
	"github.com/RenzoGT/cubecore/services/api/internal/relationships"
	"github.com/RenzoGT/cubecore/services/api/internal/social"
	"github.com/RenzoGT/cubecore/services/api/internal/testsupport/pgtest"
	"github.com/RenzoGT/cubecore/services/api/internal/training"
	"github.com/RenzoGT/cubecore/services/api/migrations"
)

func openSQL(t *testing.T, url string) *sql.DB {
	t.Helper()
	db, err := sql.Open("pgx", url)
	if err != nil {
		t.Fatalf("open: %v", err)
	}
	t.Cleanup(func() { _ = db.Close() })
	return db
}

func newMigrator(t *testing.T, url string, fsys fs.FS) *database.Migrator {
	t.Helper()
	m, err := database.OpenMigrator(context.Background(), url, fsys, nil)
	if err != nil {
		t.Fatalf("OpenMigrator: %v", err)
	}
	t.Cleanup(m.Close)
	return m
}

func checker(t *testing.T, url string, expected int64) database.SchemaChecker {
	t.Helper()
	pool, err := database.OpenPool(context.Background(), url, database.PoolOptions{MaxConns: 2})
	if err != nil {
		t.Fatalf("OpenPool: %v", err)
	}
	t.Cleanup(pool.Close)
	required := slices.Concat(identity.RequiredSchema, relationships.RequiredSchema, training.RequiredSchema)
	if expected >= 5 {
		required = append(required, social.RequiredSchema...)
	}
	if expected >= 6 {
		required = append(required, learn.CatalogSchema...)
	}
	if expected >= 7 {
		required = append(required, learn.ProgressSchema...)
	}
	if expected >= 8 {
		required = append(required, dm.RequiredSchema...)
	}
	return database.SchemaChecker{Pool: pool, ExpectedVersion: expected, Required: required}
}

func check(c database.SchemaChecker) database.Readiness {
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	return c.Check(ctx)
}

func tableExists(t *testing.T, db *sql.DB, name string) bool {
	t.Helper()
	var exists bool
	if err := db.QueryRow(`SELECT to_regclass($1) IS NOT NULL`, name).Scan(&exists); err != nil {
		t.Fatalf("to_regclass: %v", err)
	}
	return exists
}

func TestEmbeddedMigrationsLatestVersion(t *testing.T) {
	v, err := database.MigrationsLatestVersion(migrations.FS)
	if err != nil {
		t.Fatal(err)
	}
	if v != 8 {
		t.Fatalf("latest version = %d, want 8", v)
	}
}

// API-08 (database): clean install, repeated run and rollback round trip.
func TestMigrationsCleanRepeatedAndReversible(t *testing.T) {
	url := pgtest.NewDatabase(t)
	db := openSQL(t, url)
	m := newMigrator(t, url, migrations.FS)
	ctx := context.Background()

	applied, err := m.Up(ctx)
	if err != nil {
		t.Fatalf("first Up: %v", err)
	}
	if len(applied) != 8 {
		t.Fatalf("first Up applied %d migrations, want 8", len(applied))
	}
	if !tableExists(t, db, "members") {
		t.Fatal("members table missing after Up")
	}

	again, err := m.Up(ctx)
	if err != nil {
		t.Fatalf("repeated Up: %v", err)
	}
	if len(again) != 0 {
		t.Fatalf("repeated Up applied %d migrations, want 0", len(again))
	}
	if got := check(checker(t, url, m.LatestVersion())); !got.Ready() {
		t.Fatalf("readiness after migrations = %+v, want ready", got)
	}

	// Down rolls back one migration at a time: private contact, Learn progress,
	// Learn catalog, social, training, follows, then
	// the BE2 identity tables and columns, then members.
	for _, gone := range []string{"dm_requests", "learn_receipts", "learn_lessons", "social_posts", "training_changes", "follows", "session_families", "members"} {
		if _, err := m.Down(ctx); err != nil {
			t.Fatalf("Down: %v", err)
		}
		if tableExists(t, db, gone) {
			t.Fatalf("%s still present after Down", gone)
		}
	}
	if got := check(checker(t, url, m.LatestVersion())); got.Schema != database.StatusBehind {
		t.Fatalf("schema after Down = %q, want %q", got.Schema, database.StatusBehind)
	}
	if _, err := m.Up(ctx); err != nil {
		t.Fatalf("Up after Down: %v", err)
	}
	if !tableExists(t, db, "members") {
		t.Fatal("members table missing after re-applying")
	}
}

// The service must never migrate an unknown database such as the Prisma one.
func TestMigrateRefusesDatabaseWithForeignTables(t *testing.T) {
	url := pgtest.NewDatabase(t)
	db := openSQL(t, url)
	if _, err := db.Exec(`CREATE TABLE "_prisma_migrations" (id text PRIMARY KEY)`); err != nil {
		t.Fatal(err)
	}
	m := newMigrator(t, url, migrations.FS)

	if _, err := m.Up(context.Background()); !errors.Is(err, database.ErrUnknownDatabase) {
		t.Fatalf("Up error = %v, want ErrUnknownDatabase", err)
	}
	if tableExists(t, db, database.VersionTable) || tableExists(t, db, "members") {
		t.Fatal("migrator wrote to a database it does not own")
	}
}

// API-08 (database): a failed migration rolls back and readiness fails.
func TestFailedMigrationLeavesPreviousVersionAndFailsReadiness(t *testing.T) {
	url := pgtest.NewDatabase(t)
	db := openSQL(t, url)

	first, err := fs.ReadFile(migrations.FS, "00001_create_members.sql")
	if err != nil {
		t.Fatal(err)
	}
	broken := fstest.MapFS{
		"00001_create_members.sql": {Data: first},
		"00002_broken.sql": {Data: []byte(`-- +goose Up
CREATE TABLE half_applied (id int);
SELECT 1 / 0;
-- +goose Down
DROP TABLE half_applied;
`)},
	}
	m := newMigrator(t, url, broken)
	if _, err := m.Up(context.Background()); err == nil {
		t.Fatal("Up succeeded with a failing migration")
	}
	if tableExists(t, db, "half_applied") {
		t.Fatal("failed migration was not rolled back")
	}
	if !tableExists(t, db, "members") {
		t.Fatal("successful earlier migration was lost")
	}
	got := check(checker(t, url, m.LatestVersion()))
	if got.Ready() || got.Schema != database.StatusBehind {
		t.Fatalf("readiness = %+v, want not ready with schema behind", got)
	}
}

func TestReadinessReportsMissingAndAheadSchemas(t *testing.T) {
	url := pgtest.NewDatabase(t)
	if got := check(checker(t, url, 1)); got.Database != database.StatusOK || got.Schema != database.StatusMissing {
		t.Fatalf("unmigrated readiness = %+v, want database ok, schema missing", got)
	}
	if _, err := newMigrator(t, url, migrations.FS).Up(context.Background()); err != nil {
		t.Fatal(err)
	}
	// A binary built for an older schema must not report ready.
	if got := check(checker(t, url, 0)); got.Ready() || got.Schema != database.StatusAhead {
		t.Fatalf("older binary readiness = %+v, want schema ahead", got)
	}
}

// API-08 (database): an outage while running turns readiness off.
func TestReadinessFailsDuringDatabaseOutage(t *testing.T) {
	url := pgtest.NewDatabase(t)
	if _, err := newMigrator(t, url, migrations.FS).Up(context.Background()); err != nil {
		t.Fatal(err)
	}
	c := checker(t, url, 8)
	if got := check(c); !got.Ready() {
		t.Fatalf("readiness before outage = %+v", got)
	}
	// Dropping the database terminates the pool's connections; reconnecting fails.
	pgtest.DropNow(t, url)
	if got := check(c); got.Ready() || got.Database != database.StatusUnreachable {
		t.Fatalf("readiness during outage = %+v, want database unreachable", got)
	}
}

func TestReadinessFailsWhenServerUnreachable(t *testing.T) {
	c := checker(t, "postgres://nobody:nothing@127.0.0.1:1/none?sslmode=disable&connect_timeout=1", 1)
	if got := check(c); got.Ready() || got.Database != database.StatusUnreachable {
		t.Fatalf("readiness = %+v, want database unreachable", got)
	}
}

func TestIsUnavailable(t *testing.T) {
	cases := []struct {
		err  error
		want bool
	}{
		{nil, false},
		{errors.New("syntax"), false},
		{context.DeadlineExceeded, true},
		{fmt.Errorf("wrapped: %w", &pgconn.PgError{Code: "08006"}), true},
		{&pgconn.PgError{Code: "57P01"}, true},
		{&pgconn.PgError{Code: "23505"}, false},
	}
	for _, c := range cases {
		if got := database.IsUnavailable(c.err); got != c.want {
			t.Errorf("IsUnavailable(%v) = %v, want %v", c.err, got, c.want)
		}
	}
}

func TestOpenPoolHidesURLOnParseError(t *testing.T) {
	_, err := database.OpenPool(context.Background(), "postgres://user:s3cret@host:notaport/db", database.PoolOptions{})
	if err == nil {
		t.Fatal("OpenPool accepted an invalid URL")
	}
	if got := err.Error(); strings.Contains(got, "s3cret") {
		t.Fatalf("error leaks the password: %q", got)
	}
}

// Review P1: another Goose project's history never proves ownership. Every
// command is refused before Goose runs, and the foreign rows survive.
func TestForeignGooseProjectIsRefusedByEveryCommand(t *testing.T) {
	url := pgtest.NewDatabase(t)
	pgtest.ApplyForeignGoose(t, url,
		`CREATE TABLE members (other_id int PRIMARY KEY);`,
		`INSERT INTO members (other_id) VALUES (7), (8);`)
	db := openSQL(t, url)
	m := newMigrator(t, url, migrations.FS)
	ctx := context.Background()

	if _, err := m.Down(ctx); !errors.Is(err, database.ErrUnknownDatabase) {
		t.Fatalf("Down error = %v, want ErrUnknownDatabase", err)
	}
	if _, err := m.Status(ctx); !errors.Is(err, database.ErrUnknownDatabase) {
		t.Fatalf("Status error = %v, want ErrUnknownDatabase", err)
	}
	if _, err := m.Up(ctx); !errors.Is(err, database.ErrUnknownDatabase) {
		t.Fatalf("Up error = %v, want ErrUnknownDatabase", err)
	}

	var rows int
	if err := db.QueryRow(`SELECT count(*) FROM members WHERE other_id IN (7, 8)`).Scan(&rows); err != nil {
		t.Fatalf("foreign members table damaged: %v", err)
	}
	if rows != 2 {
		t.Fatalf("foreign rows = %d, want 2", rows)
	}
	var foreignVersion int64
	if err := db.QueryRow(`SELECT max(version_id) FROM goose_db_version`).Scan(&foreignVersion); err != nil || foreignVersion != 1 {
		t.Fatalf("foreign history changed: version %d, err %v", foreignVersion, err)
	}
	if tableExists(t, db, database.VersionTable) {
		t.Fatal("CubeCore history was created inside a foreign schema")
	}
	if got := check(checker(t, url, m.LatestVersion())); got.Ready() || got.Schema != database.StatusMissing {
		t.Fatalf("readiness = %+v, want schema missing", got)
	}
}

// Review P2: a foreign version 1 is not CubeCore version 1.
func TestForeignVersionOneDoesNotSatisfyUpOrReadiness(t *testing.T) {
	url := pgtest.NewDatabase(t)
	pgtest.ApplyForeignGoose(t, url, `CREATE TABLE other_project (id int);`, `INSERT INTO other_project VALUES (1);`)
	db := openSQL(t, url)
	m := newMigrator(t, url, migrations.FS)

	if _, err := m.Up(context.Background()); !errors.Is(err, database.ErrUnknownDatabase) {
		t.Fatalf("Up error = %v, want ErrUnknownDatabase", err)
	}
	if tableExists(t, db, "members") {
		t.Fatal("Up wrote into a foreign schema")
	}
	if got := check(checker(t, url, m.LatestVersion())); got.Ready() {
		t.Fatalf("readiness = %+v, want not ready", got)
	}
}

func TestStatusAndDownNeverBootstrapAnEmptySchema(t *testing.T) {
	url := pgtest.NewDatabase(t)
	db := openSQL(t, url)
	m := newMigrator(t, url, migrations.FS)
	ctx := context.Background()

	if _, err := m.Status(ctx); !errors.Is(err, database.ErrNoHistory) {
		t.Fatalf("Status error = %v, want ErrNoHistory", err)
	}
	if _, err := m.Down(ctx); !errors.Is(err, database.ErrNoHistory) {
		t.Fatalf("Down error = %v, want ErrNoHistory", err)
	}
	if tableExists(t, db, database.VersionTable) {
		t.Fatal("status or rollback created a history table")
	}
	if _, err := m.Up(ctx); err != nil {
		t.Fatalf("Up on empty schema: %v", err)
	}
	statuses, err := m.Status(ctx)
	if err != nil || len(statuses) != 8 || statuses[0].AppliedAt.IsZero() {
		t.Fatalf("Status after Up = %v, %v", statuses, err)
	}
}

func TestMigrateRefusesSchemaWithOnlyTypesOrFunctions(t *testing.T) {
	for name, ddl := range map[string]string{
		"type":     `CREATE TYPE mood AS ENUM ('ok')`,
		"function": `CREATE FUNCTION answer() RETURNS int LANGUAGE sql AS 'SELECT 42'`,
	} {
		t.Run(name, func(t *testing.T) {
			url := pgtest.NewDatabase(t)
			pgtest.Exec(t, url, ddl)
			m := newMigrator(t, url, migrations.FS)
			if _, err := m.Up(context.Background()); !errors.Is(err, database.ErrUnknownDatabase) {
				t.Fatalf("Up error = %v, want ErrUnknownDatabase", err)
			}
		})
	}
}

// Review P2: the version can match while the tables do not.
func TestReadinessRejectsIncompatibleViewerSchema(t *testing.T) {
	cases := map[string]string{
		"members dropped":       `DROP TABLE members CASCADE`,
		"column dropped":        `ALTER TABLE members DROP COLUMN display_name`,
		"column type changed":   `ALTER TABLE members ALTER COLUMN created_at TYPE text`,
		"replaced by a view":    `ALTER TABLE members RENAME TO members_old; CREATE VIEW members AS SELECT * FROM members_old`,
		"foreign members table": `DROP TABLE members CASCADE; CREATE TABLE members (other_id int)`,
		"BE2 table dropped":     `DROP TABLE session_access_secrets`,
		"BE2 column nullable":   `ALTER TABLE auth_challenges ALTER COLUMN mac DROP NOT NULL`,
		"follows dropped":       `DROP TABLE follows`,
		"display_name nullable": `ALTER TABLE members ALTER COLUMN display_name DROP NOT NULL`,
		"created_at nullable":   `ALTER TABLE members ALTER COLUMN created_at DROP NOT NULL`,
	}
	for name, ddl := range cases {
		t.Run(name, func(t *testing.T) {
			url := pgtest.NewDatabase(t)
			m := newMigrator(t, url, migrations.FS)
			if _, err := m.Up(context.Background()); err != nil {
				t.Fatal(err)
			}
			if got := check(checker(t, url, m.LatestVersion())); !got.Ready() {
				t.Fatalf("healthy readiness = %+v", got)
			}
			pgtest.Exec(t, url, ddl)
			if got := check(checker(t, url, m.LatestVersion())); got.Ready() || got.Schema != database.StatusIncompatible {
				t.Fatalf("readiness = %+v, want schema incompatible", got)
			}
		})
	}
}

func queryInt(t *testing.T, url, query string) int64 {
	t.Helper()
	var v *int64
	if err := openSQL(t, url).QueryRow(query).Scan(&v); err != nil {
		t.Fatalf("%s: %v", query, err)
	}
	if v == nil {
		return -1
	}
	return *v
}

// Retest P1: with the default search path ("$user", public), rollback must
// act only in the schema that owns the CubeCore history, never on a same-named
// table in public.
func TestRollbackIsConfinedToTheOwnedSchema(t *testing.T) {
	for _, drifted := range []bool{true, false} {
		name := "owned table present"
		if drifted {
			name = "owned table missing"
		}
		t.Run(name, func(t *testing.T) {
			url, schema := pgtest.NewRoleWithSchema(t, pgtest.NewDatabase(t))
			pgtest.Exec(t, url, `CREATE TABLE public.members (other_id int PRIMARY KEY); INSERT INTO public.members VALUES (87);
				CREATE TABLE public.training_changes (other_id int PRIMARY KEY); INSERT INTO public.training_changes VALUES (88);
				CREATE TABLE public.social_posts (other_id int PRIMARY KEY); INSERT INTO public.social_posts VALUES (89)`)

			var current, path string
			if err := openSQL(t, url).QueryRow(`SELECT current_schema(), current_setting('search_path')`).Scan(&current, &path); err != nil {
				t.Fatal(err)
			}
			if current != schema || path != `"$user", public` {
				t.Fatalf("current_schema = %q, search_path = %q; want %q with the default path", current, path, schema)
			}

			m := newMigrator(t, url, migrations.FS)
			ctx := context.Background()
			if _, err := m.Up(ctx); err != nil {
				t.Fatalf("Up: %v", err)
			}
			owned := pgx.Identifier{schema}.Sanitize()
			history := `SELECT max(version_id) FROM ` + owned + `.` + database.VersionTable
			foreignRow := `SELECT other_id::bigint FROM public.members WHERE other_id = 87`
			if v := queryInt(t, url, history); v != 8 {
				t.Fatalf("history after Up = %d, want 8", v)
			}
			db := openSQL(t, url)
			if !tableExists(t, db, schema+".members") || !tableExists(t, db, "public.members") {
				t.Fatal("expected members in both schemas after Up")
			}

			if drifted {
				pgtest.Exec(t, url, `ALTER TABLE `+owned+`.members RENAME TO previous_members`)
				if got := check(checker(t, url, m.LatestVersion())); got.Schema != database.StatusIncompatible {
					t.Fatalf("readiness with owned table missing = %+v, want incompatible", got)
				}
				// 00008 through 00003 do not touch members; 00002 alters it and
				// must fail inside its transaction without reaching
				// public.members.
				for _, v := range []string{"00008", "00007", "00006", "00005", "00004", "00003"} {
					if _, err := m.Down(ctx); err != nil {
						t.Fatalf("Down of %s: %v", v, err)
					}
				}
				if _, err := m.Down(ctx); err == nil {
					t.Fatal("Down succeeded although the owned members table is missing")
				}
				if v := queryInt(t, url, history); v != 2 {
					t.Fatalf("history after failed Down = %d, want 2", v)
				}
				if !tableExists(t, db, schema+".previous_members") {
					t.Fatal("renamed owned table changed")
				}
			} else {
				for range 8 {
					if _, err := m.Down(ctx); err != nil {
						t.Fatalf("Down: %v", err)
					}
				}
				if v := queryInt(t, url, history); v != 0 {
					t.Fatalf("history after Down = %d, want 0", v)
				}
				if tableExists(t, db, schema+".members") {
					t.Fatal("owned members table survived Down")
				}
				if _, err := m.Up(ctx); err != nil {
					t.Fatalf("Up after Down: %v", err)
				}
				if !tableExists(t, db, schema+".members") {
					t.Fatal("owned members table missing after reapply")
				}
			}
			if v := queryInt(t, url, foreignRow); v != 87 {
				t.Fatalf("public.members row = %d, want 87", v)
			}
			if v := queryInt(t, url, `SELECT other_id::bigint FROM public.training_changes WHERE other_id = 88`); v != 88 {
				t.Fatalf("public.training_changes row = %d, want 88", v)
			}
			if v := queryInt(t, url, `SELECT other_id::bigint FROM public.social_posts WHERE other_id = 89`); v != 89 {
				t.Fatalf("public.social_posts row = %d, want 89", v)
			}
		})
	}
}
