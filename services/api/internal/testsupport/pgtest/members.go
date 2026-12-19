package pgtest

import (
	"context"
	"testing"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

// Member is a synthetic member row for tests.
type Member struct {
	ID          uuid.UUID
	Handle      string
	DisplayName string
	Status      string
}

// InsertMember writes m into a migrated test database at dbURL.
func InsertMember(t testing.TB, dbURL string, m Member) {
	t.Helper()
	ctx := context.Background()
	conn, err := pgx.Connect(ctx, dbURL)
	if err != nil {
		t.Fatalf("pgtest: connect: %v", err)
	}
	defer conn.Close(ctx)
	if m.Status == "" {
		m.Status = "active"
	}
	_, err = conn.Exec(ctx,
		`INSERT INTO members (id, handle, handle_normalized, display_name, status, created_at)
		 VALUES ($1, $2, lower($2), $3, $4, '2026-12-18T12:00:00Z')`,
		m.ID, m.Handle, m.DisplayName, m.Status)
	if err != nil {
		t.Fatalf("pgtest: insert member: %v", err)
	}
}
