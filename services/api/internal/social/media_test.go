package social

import (
	"context"
	"errors"
	"sync/atomic"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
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

func newProcessingMedia(t *testing.T, processor MediaProcessor) (*Service, store.SocialMedium, *time.Time) {
	t.Helper()
	ctx := context.Background()
	url := pgtest.NewDatabase(t)
	m, err := database.OpenMigrator(ctx, url, migrations.FS, nil)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(m.Close)
	if _, err := m.Up(ctx); err != nil {
		t.Fatal(err)
	}
	owner := uuid.New()
	pgtest.InsertMember(t, url, pgtest.Member{ID: owner, Handle: "synthetic", DisplayName: "Synthetic Cuber"})
	db, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(db.Close)

	now := time.Date(2026, 12, 20, 12, 0, 0, 0, time.UTC)
	s := New(db, []byte("only used in this deterministic test"), func() time.Time { return now }, processor, nil)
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

	return s, row, &now
}

func TestProviderEventReplayAndExpiredLease(t *testing.T) {
	ctx := context.Background()
	s, row, clock := newProcessingMedia(t, deterministicProcessor{})
	db, owner, now := s.db, row.OwnerID, *clock

	// The first worker accepts a lease then stops before reporting a result.
	lease := uuid.New()
	if _, err := s.q.ClaimMedia(ctx, db, store.ClaimMediaParams{
		LeaseID: lease, LeaseUntil: now.Add(mediaLease), Now: &now, AttemptLimit: maxMediaAttempts,
	}); err != nil {
		t.Fatal(err)
	}
	event := providerEvent{uuid.New(), row.ID, lease, MediaMetadata{DurationMs: 1000, Width: 64, Height: 64}}
	proof := s.sign("be4-local-provider-event", event)
	if err := s.applyProviderEvent(ctx, "invalid"); !errors.Is(err, errUnavailable) {
		t.Fatalf("unverified event: %v", err)
	}
	*clock = now.Add(mediaLease)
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
		ID: current.ID, MediaID: row.ID, Digest: digest(current), CreatedAt: *clock,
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

type recordingProcessor struct {
	deterministicProcessor
	calls atomic.Int32
}

func (p *recordingProcessor) Process(ctx context.Context, mediaType string, video []byte) (MediaMetadata, error) {
	p.calls.Add(1)
	return p.deterministicProcessor.Process(ctx, mediaType, video)
}

// claimWithoutCompletion commits a lease as a worker would before crashing.
func claimWithoutCompletion(t *testing.T, s *Service, mediaID uuid.UUID, attempt int32) uuid.UUID {
	t.Helper()
	now := s.now()
	lease := uuid.New()
	row, err := s.q.ClaimMedia(context.Background(), s.db, store.ClaimMediaParams{
		LeaseID: lease, LeaseUntil: now.Add(mediaLease), Now: &now, AttemptLimit: maxMediaAttempts,
	})
	if err != nil || row.ID != mediaID || row.Attempts != attempt || row.State != "PROCESSING" {
		t.Fatalf("claim %d: state=%s attempts=%d error=%v", attempt, row.State, row.Attempts, err)
	}
	return lease
}

func readTestMedia(t *testing.T, s *Service, row store.SocialMedium) store.SocialMedium {
	t.Helper()
	got, err := s.q.ReadOwnedMedia(context.Background(), s.db, store.ReadOwnedMediaParams{ID: row.ID, OwnerID: row.OwnerID})
	if err != nil {
		t.Fatal(err)
	}
	return got
}

// API-06 and BE4-R1: a live third lease is still eligible to complete.
func TestMediaThirdLeaseCanComplete(t *testing.T) {
	ctx := context.Background()
	processor := &recordingProcessor{}
	s, media, clock := newProcessingMedia(t, processor)
	*clock = media.RetainUntil.Add(-2*mediaLease - time.Microsecond)
	for attempt := int32(1); attempt <= 2; attempt++ {
		claimWithoutCompletion(t, s, media.ID, attempt)
		*clock = clock.Add(mediaLease)
	}
	lease := claimWithoutCompletion(t, s, media.ID, 3)
	*clock = clock.Add(mediaLease - time.Microsecond)
	if err := s.Cleanup(ctx); err != nil {
		t.Fatal(err)
	}
	if ran, err := s.ProcessOne(ctx); ran || err != nil {
		t.Fatalf("live third lease was reclaimed: processed=%t error=%v", ran, err)
	}
	event := providerEvent{uuid.New(), media.ID, lease, MediaMetadata{DurationMs: 1000, Width: 64, Height: 64}}
	if err := s.applyProviderEvent(ctx, s.sign("be4-local-provider-event", event)); err != nil {
		t.Fatal(err)
	}
	got := readTestMedia(t, s, media)
	if got.State != "READY" || got.Attempts != 3 || got.LeaseID.Valid || got.LeaseUntil != nil || processor.calls.Load() != 0 {
		t.Fatalf("third attempt did not complete: state=%s attempts=%d processor calls=%d", got.State, got.Attempts, processor.calls.Load())
	}
}

// API-06 and BE4-R1: three leases can be lost after claim and before any
// completion. Concurrent workers and a late completion all see the same cap.
func TestMediaExpiredThirdLeaseFailsWithoutResubmission(t *testing.T) {
	ctx := context.Background()
	processor := &recordingProcessor{}
	s, media, clock := newProcessingMedia(t, processor)
	var lease uuid.UUID
	for attempt := int32(1); attempt <= 3; attempt++ {
		lease = claimWithoutCompletion(t, s, media.ID, attempt)
		*clock = clock.Add(mediaLease)
	}
	event := providerEvent{uuid.New(), media.ID, lease, MediaMetadata{DurationMs: 1000, Width: 64, Height: 64}}
	proof := s.sign("be4-local-provider-event", event)
	type outcome struct {
		worked bool
		err    error
	}
	results := make(chan outcome, 5)
	start := make(chan struct{})
	for range 4 {
		go func() {
			<-start
			worked, err := s.ProcessOne(ctx)
			results <- outcome{worked, err}
		}()
	}
	go func() {
		<-start
		results <- outcome{err: s.applyProviderEvent(ctx, proof)}
	}()
	close(start)
	transitions := 0
	for range 5 {
		got := <-results
		if got.err != nil {
			t.Errorf("concurrent reconciliation error: %v", got.err)
		}
		if got.worked {
			transitions++
		}
	}

	assertFailed := func() {
		t.Helper()
		got := readTestMedia(t, s, media)
		status := s.status(got)
		if status.State != "FAILED" || status.Failure == nil || *status.Failure != "PROCESSING_FAILED" ||
			got.Attempts != 3 || got.LeaseID.Valid || got.LeaseUntil != nil || processor.calls.Load() != 0 {
			t.Fatalf("want FAILED / PROCESSING_FAILED at 3 with no fourth submission: state=%s attempts=%d processor calls=%d",
				status.State, got.Attempts, processor.calls.Load())
		}
	}
	assertFailed()
	if transitions != 1 {
		t.Fatalf("terminal transitions=%d, want 1", transitions)
	}
	if _, err := s.q.ReadLocalObject(ctx, s.db, media.ID); !errors.Is(err, pgx.ErrNoRows) {
		t.Fatalf("failed object retained: %v", err)
	}
	if err := s.applyProviderEvent(ctx, proof); err != nil {
		t.Fatal(err)
	}
	*clock = media.RetainUntil.Add(time.Second)
	if err := s.Cleanup(ctx); err != nil {
		t.Fatal(err)
	}
	if ran, err := s.ProcessOne(ctx); ran || err != nil {
		t.Fatalf("failed job reclaimed: processed=%t error=%v", ran, err)
	}
	assertFailed()
	var posts, notifications, providerEvents int
	if err := s.db.QueryRow(ctx, `SELECT
		(SELECT count(*) FROM social_posts),
		(SELECT count(*) FROM social_outbox),
		(SELECT count(*) FROM social_media_events)`).Scan(&posts, &notifications, &providerEvents); err != nil {
		t.Fatal(err)
	}
	if posts != 0 || notifications != 0 || providerEvents != 0 {
		t.Fatalf("exhaustion produced posts=%d notifications=%d provider events=%d", posts, notifications, providerEvents)
	}
}
