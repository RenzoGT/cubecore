package social

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/RenzoGT/cubecore/services/api/internal/platform/database"
	"github.com/RenzoGT/cubecore/services/api/internal/social/store"
	"github.com/RenzoGT/cubecore/services/api/internal/testsupport/pgtest"
	"github.com/RenzoGT/cubecore/services/api/migrations"
)

type deterministicProcessor struct {
	err error
}

func (p deterministicProcessor) Process(context.Context, string, []byte) (MediaMetadata, error) {
	return MediaMetadata{DurationMs: 1000, Width: 64, Height: 64}, p.err
}

func (deterministicProcessor) Poster() []byte { return nil }

func TestProviderEventReplayAndExpiredLease(t *testing.T) {
	ctx := context.Background()
	url := pgtest.NewDatabase(t)
	m, err := database.OpenMigrator(ctx, url, migrations.FS, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer m.Close()
	if _, err := m.Up(ctx); err != nil {
		t.Fatal(err)
	}
	owner := uuid.New()
	pgtest.InsertMember(t, url, pgtest.Member{ID: owner, Handle: "synthetic", DisplayName: "Synthetic Cuber"})
	db, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()

	now := time.Date(2026, 12, 20, 12, 0, 0, 0, time.UTC)
	s := New(db, []byte("only used in this deterministic test"), func() time.Time { return now }, deterministicProcessor{}, nil)
	row, err := s.q.InsertMedia(ctx, db, store.InsertMediaParams{
		ID: uuid.New(), OwnerID: owner, MediaType: "MP4", BytesExpected: 4,
		UploadExpiresAt: now.Add(uploadLifetime), RetainUntil: now.Add(draftRetention),
	})
	if err != nil {
		t.Fatal(err)
	}
	token := mediaToken{ID: row.ID, Owner: owner, ContentType: "video/mp4"}
	if err := s.acceptUpload(ctx, token, []byte{1, 2, 3, 4}); err != nil {
		t.Fatal(err)
	}

	// The first worker accepts a lease then stops before reporting a result.
	lease := uuid.New()
	if _, err := s.q.ClaimMedia(ctx, db, store.ClaimMediaParams{
		LeaseID: uuid.NullUUID{UUID: lease, Valid: true}, LeaseUntil: timePointer(now.Add(mediaLease)), Now: &now,
	}); err != nil {
		t.Fatal(err)
	}
	event := providerEvent{uuid.New(), row.ID, lease, MediaMetadata{DurationMs: 1000, Width: 64, Height: 64}}
	proof := s.sign("be4-local-provider-event", event)
	if err := s.applyProviderEvent(ctx, "invalid"); !errors.Is(err, errUnavailable) {
		t.Fatalf("unverified event: %v", err)
	}
	now = now.Add(mediaLease)
	if err := s.applyProviderEvent(ctx, proof); err != nil {
		t.Fatal(err)
	}
	got, err := s.q.ReadOwnedMedia(ctx, db, store.ReadOwnedMediaParams{ID: row.ID, OwnerID: owner})
	if err != nil || got.State != "PROCESSING" {
		t.Fatalf("stale event changed pending job: %s %v", got.State, err)
	}
	if ran, err := s.ProcessOne(ctx); !ran || err != nil {
		t.Fatalf("recovery failed: %t %v", ran, err)
	}
	got, err = s.q.ReadOwnedMedia(ctx, db, store.ReadOwnedMediaParams{ID: row.ID, OwnerID: owner})
	if err != nil || got.State != "READY" || got.Attempts != 2 {
		t.Fatalf("recovered state: %s attempts=%d err=%v", got.State, got.Attempts, err)
	}
	if err := s.applyProviderEvent(ctx, proof); err != nil {
		t.Fatal(err)
	}
	// Verify exact duplicate and altered same-ID event after commit, even
	// when the old lease no longer exists.
	current := providerEvent{uuid.New(), row.ID, uuid.New(), MediaMetadata{DurationMs: 1000, Width: 64, Height: 64}}
	if _, err := s.q.InsertMediaEvent(ctx, db, store.InsertMediaEventParams{
		ID: current.ID, MediaID: row.ID, Digest: digest(current), CreatedAt: now,
	}); err != nil {
		t.Fatal(err)
	}
	if err := s.applyProviderEvent(ctx, s.sign("be4-local-provider-event", current)); err != nil {
		t.Fatalf("exact event replay failed: %v", err)
	}
	current.Metadata.Width++
	if err := s.applyProviderEvent(ctx, s.sign("be4-local-provider-event", current)); !errors.Is(err, errConflict) {
		t.Fatalf("changed event did not conflict: %v", err)
	}
}
