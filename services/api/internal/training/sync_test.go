package training

// PostgreSQL integration tests for the training service. They call the
// service directly with a member ID, the way the resolver does after the
// session gate. The HTTP suite in internal/app repeats the shared fixture
// through real BE2 cookie sessions.

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/RenzoGT/cubecore/services/api/internal/platform/apperror"
	"github.com/RenzoGT/cubecore/services/api/internal/platform/database"
	"github.com/RenzoGT/cubecore/services/api/internal/testsupport/pgtest"
	"github.com/RenzoGT/cubecore/services/api/migrations"
)

// fixture is docs/harness/training-v1/examples.json, read-only.
type fixture struct {
	Initial struct {
		Operations []json.RawMessage `json:"operations"`
	} `json:"initial"`
	Cases []struct {
		Step      string          `json:"step"`
		Operation json.RawMessage `json:"operation"`
	} `json:"cases"`
}

func loadFixture(t *testing.T) fixture {
	t.Helper()
	raw, err := os.ReadFile("../../../../docs/harness/training-v1/examples.json")
	if err != nil {
		t.Fatalf("read shared fixture: %v", err)
	}
	var f fixture
	if err := json.Unmarshal(raw, &f); err != nil {
		t.Fatal(err)
	}
	return f
}

func toOperation(t *testing.T, raw json.RawMessage) Operation {
	t.Helper()
	var w struct {
		OperationID      string          `json:"operationId"`
		Kind             string          `json:"kind"`
		EntityID         string          `json:"entityId"`
		Action           string          `json:"action"`
		ExpectedRevision int             `json:"expectedRevision"`
		Payload          json.RawMessage `json:"payload"`
	}
	if err := json.Unmarshal(raw, &w); err != nil {
		t.Fatal(err)
	}
	op := Operation{OperationID: w.OperationID, Kind: w.Kind, EntityID: w.EntityID, Action: w.Action, ExpectedRevision: w.ExpectedRevision}
	if string(w.Payload) != "null" {
		op.Payload = w.Payload
	}
	return op
}

func (f fixture) initial(t *testing.T) []Operation {
	ops := make([]Operation, len(f.Initial.Operations))
	for i, raw := range f.Initial.Operations {
		ops[i] = toOperation(t, raw)
	}
	return ops
}

func (f fixture) op(t *testing.T, step string) Operation {
	for _, c := range f.Cases {
		if c.Step == step {
			return toOperation(t, c.Operation)
		}
	}
	t.Fatalf("no fixture case %s", step)
	return Operation{}
}

type testClock struct {
	mu sync.Mutex
	t  time.Time
}

func (c *testClock) Now() time.Time {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.t
}

func (c *testClock) Advance(d time.Duration) {
	c.mu.Lock()
	c.t = c.t.Add(d)
	c.mu.Unlock()
}

type harness struct {
	t     *testing.T
	pool  *pgxpool.Pool
	svc   *Service
	clock *testClock
	a, b  uuid.UUID
}

func newHarness(t *testing.T) *harness {
	t.Helper()
	url := pgtest.NewDatabase(t)
	ctx := context.Background()
	m, err := database.OpenMigrator(ctx, url, migrations.FS, nil)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := m.Up(ctx); err != nil {
		t.Fatalf("migrate: %v", err)
	}
	m.Close()
	h := &harness{t: t, clock: &testClock{t: time.Date(2026, 12, 19, 12, 6, 0, 0, time.UTC)}, a: uuid.New(), b: uuid.New()}
	pgtest.InsertMember(t, url, pgtest.Member{ID: h.a, Handle: "ana", DisplayName: "Ana"})
	pgtest.InsertMember(t, url, pgtest.Member{ID: h.b, Handle: "bia", DisplayName: "Bia"})
	h.pool, err = database.OpenPool(ctx, url, database.PoolOptions{MaxConns: 8})
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(h.pool.Close)
	h.svc = NewService(h.pool, h.clock.Now)
	return h
}

func (h *harness) sync(member uuid.UUID, ops []Operation, after *string) SyncResult {
	h.t.Helper()
	res, err := h.svc.Sync(context.Background(), member, ops, after)
	if err != nil {
		h.t.Fatalf("sync: %v", err)
	}
	return res
}

func (h *harness) counts(member uuid.UUID) Counts {
	h.t.Helper()
	c, err := h.svc.Count(context.Background(), member)
	if err != nil {
		h.t.Fatal(err)
	}
	return c
}

// ao5 recomputes the session's Ao5 from the server's nondeleted attempts in
// training-v1 order.
func (h *harness) ao5(member uuid.UUID, session string) (Score, bool) {
	h.t.Helper()
	rows, err := h.pool.Query(context.Background(), `
		SELECT payload FROM training_changes c
		 WHERE member_id = $1 AND kind = 'ATTEMPT'
		   AND sequence = (SELECT max(sequence) FROM training_changes d
		                    WHERE d.member_id = c.member_id AND d.kind = c.kind AND d.entity_id = c.entity_id)
		   AND payload IS NOT NULL AND payload->>'sessionId' = $2
		 ORDER BY (payload->>'occurredAt'), (payload->>'sourceOrder')::bigint, entity_id`, member, session)
	if err != nil {
		h.t.Fatal(err)
	}
	attempts, err := pgx.CollectRows(rows, func(r pgx.CollectableRow) (AttemptPayload, error) {
		var raw []byte
		var p AttemptPayload
		if err := r.Scan(&raw); err != nil {
			return p, err
		}
		return p, json.Unmarshal(raw, &p)
	})
	if err != nil {
		h.t.Fatal(err)
	}
	return Ao5(attempts)
}

func receipts(t *testing.T, res SyncResult) []string {
	t.Helper()
	var out []string
	for _, r := range res.Results {
		if !r.Applied {
			out = append(out, fmt.Sprintf("%s REJECTED %s/%s", r.OperationID, r.Code, r.Reason))
			continue
		}
		out = append(out, fmt.Sprintf("%s %s r%d s%d", r.OperationID, r.EntityID, r.Revision, r.Sequence))
	}
	return out
}

func expectReject(t *testing.T, r Result, code, reason string) {
	t.Helper()
	if r.Applied || r.Code != code || r.Reason != reason {
		t.Fatalf("result = %+v, want %s/%s", r, code, reason)
	}
}

func expectAppErr(t *testing.T, err error, code apperror.Code, reason string) {
	t.Helper()
	e, ok := apperror.As(err)
	if !ok || e.Code != code || e.Reason != reason {
		t.Fatalf("error = %v, want %s/%s", err, code, reason)
	}
}

// TIMER-05 and API-05: an interrupted batch keeps what committed, and the
// full replay completes it with stable receipts.
func TestInterruptedBatchReplays(t *testing.T) {
	h := newHarness(t)
	f := loadFixture(t)
	ops := f.initial(t)

	ctx, cancel := context.WithCancel(context.Background())
	h.svc.afterCommit = func(_ context.Context, i int) {
		if i == 2 {
			cancel()
		}
	}
	_, err := h.svc.Sync(ctx, h.a, ops, nil)
	expectAppErr(t, err, apperror.Unavailable, "")
	h.svc.afterCommit = nil
	if c := h.counts(h.a); c.Head != 3 || c.Receipts != 3 || c.Attempts != 2 {
		t.Fatalf("after interruption: %+v", c)
	}

	first := h.sync(h.a, ops, nil)
	second := h.sync(h.a, ops, nil)
	want := []string{}
	for i, op := range ops {
		want = append(want, fmt.Sprintf("%s %s r1 s%d", op.OperationID, op.EntityID, i+1))
	}
	if got := receipts(t, first); strings.Join(got, "\n") != strings.Join(want, "\n") {
		t.Fatalf("receipts after replay:\n%s\nwant\n%s", strings.Join(got, "\n"), strings.Join(want, "\n"))
	}
	if strings.Join(receipts(t, second), "\n") != strings.Join(want, "\n") {
		t.Fatal("second replay changed the receipts")
	}
	if c := h.counts(h.a); c.Sessions != 1 || c.Attempts != 5 || c.Receipts != 6 || c.Head != 6 || c.Changes != 6 {
		t.Fatalf("counts = %+v", c)
	}
	if s, ok := h.ao5(h.a, ops[0].EntityID); !ok || s.DNF || s.Ms != 10_000 {
		t.Fatalf("Ao5 = %+v %v, want 10.00", s, ok)
	}
}

// A request that times out before its first operation writes nothing.
func TestCancelledRequestWritesNothing(t *testing.T) {
	h := newHarness(t)
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	_, err := h.svc.Sync(ctx, h.a, loadFixture(t).initial(t), nil)
	if apperror.CodeOf(err) != apperror.Unavailable {
		t.Fatalf("err = %v", err)
	}
	if c := h.counts(h.a); c.Head != 0 || c.Receipts != 0 {
		t.Fatalf("counts = %+v", c)
	}
}

// Two devices of one member write concurrently: sequences stay gapless and
// unique, identical retries collapse to one receipt and only one of two
// competing edits wins.
func TestConcurrentWriters(t *testing.T) {
	h := newHarness(t)
	f := loadFixture(t)
	initial := f.initial(t)
	h.sync(h.a, initial[:1], nil)

	// Twenty attempts from two devices, racing.
	session := initial[0].EntityID
	mk := func(device, i int) Operation {
		payload := fmt.Sprintf(`{"sessionId":%q,"event":"333","mode":"REGULAR","occurredAt":"2026-12-19T12:10:00.000Z","sourceOrder":%d,"source":"TIMER","rawMs":9000,"inspectionMs":null,"incidents":[],"override":null,"interrupted":false,"setup":{"presentationId":%q,"source":"GENERATED","notation":"R U","generator":"fixture","version":"1"}}`,
			session, i+1, uuid.NewString())
		return Operation{OperationID: uuid.NewString(), Kind: KindAttempt, EntityID: uuid.NewString(), Action: ActionCreate, Payload: json.RawMessage(payload)}
	}
	var wg sync.WaitGroup
	errs := make(chan error, 40)
	for device := range 2 {
		for i := range 10 {
			op := mk(device, i)
			wg.Add(2)
			for range 2 { // each operation is also retried concurrently
				go func() {
					defer wg.Done()
					res, err := h.svc.Sync(context.Background(), h.a, []Operation{op}, nil)
					if err != nil {
						errs <- err
					} else if !res.Results[0].Applied {
						errs <- fmt.Errorf("rejected %+v", res.Results[0])
					}
				}()
			}
		}
	}
	wg.Wait()
	close(errs)
	for err := range errs {
		t.Fatal(err)
	}
	c := h.counts(h.a)
	if c.Attempts != 20 || c.Receipts != 21 || c.Head != 21 || c.Changes != 21 {
		t.Fatalf("counts = %+v", c)
	}
	var gaps int
	if err := h.pool.QueryRow(context.Background(),
		`SELECT count(*) FROM generate_series(1, 21) s WHERE NOT EXISTS (SELECT 1 FROM training_changes WHERE member_id = $1 AND sequence = s)`,
		h.a).Scan(&gaps); err != nil || gaps != 0 {
		t.Fatalf("gaps = %d, %v", gaps, err)
	}

	// Equal occurredAt and sourceOrder from two devices are distinct attempts.
	var equal int
	if err := h.pool.QueryRow(context.Background(),
		`SELECT count(DISTINCT id) FROM training_attempts WHERE member_id = $1 AND source_order = 1`, h.a).Scan(&equal); err != nil || equal != 2 {
		t.Fatalf("equal-time attempts = %d, %v", equal, err)
	}

	// Two devices edit the same attempt from revision 1.
	target := mk(0, 99)
	h.sync(h.a, []Operation{target}, nil)
	edits := make([]Result, 2)
	for i := range 2 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			res, err := h.svc.Sync(context.Background(), h.a, []Operation{{
				OperationID: uuid.NewString(), Kind: KindAttempt, EntityID: target.EntityID, Action: ActionUpdate,
				ExpectedRevision: 1, Payload: json.RawMessage(`{"incidents":[],"override":"PLUS_TWO"}`),
			}}, nil)
			if err != nil {
				t.Error(err)
				return
			}
			edits[i] = res.Results[0]
		}()
	}
	wg.Wait()
	applied := 0
	for _, r := range edits {
		if r.Applied {
			applied++
		} else {
			expectReject(t, r, CodeConflict, ReasonStaleRevision)
			if r.CurrentRevision == nil || *r.CurrentRevision != 2 || r.Current == nil || r.Current.Revision != 2 {
				t.Fatalf("stale result = %+v", r)
			}
		}
	}
	if applied != 1 {
		t.Fatalf("%d concurrent edits applied, want 1", applied)
	}
}

// Rules that need the database: tombstones, missing entities, presentation
// reuse, parent mismatch, interrupted attempts and session commands.
func TestServerRules(t *testing.T) {
	h := newHarness(t)
	f := loadFixture(t)
	initial := f.initial(t)
	res := h.sync(h.a, initial, nil)
	if len(res.Page.Changes) != 6 || res.Page.HasMore || res.Page.NextCursor == nil {
		t.Fatalf("page = %+v", res.Page)
	}
	session := initial[0].EntityID
	attempt := func(mutate func(p map[string]any)) Operation {
		var p map[string]any
		_ = json.Unmarshal(initial[1].Payload, &p)
		p["setup"].(map[string]any)["presentationId"] = uuid.NewString()
		mutate(p)
		raw, _ := json.Marshal(p)
		return Operation{OperationID: uuid.NewString(), Kind: KindAttempt, EntityID: uuid.NewString(), Action: ActionCreate, Payload: raw}
	}
	one := func(op Operation) Result {
		t.Helper()
		return h.sync(h.a, []Operation{op}, nil).Results[0]
	}

	t.Run("CREATE of an existing attempt is stale", func(t *testing.T) {
		op := initial[2]
		op.OperationID = uuid.NewString()
		r := one(op)
		expectReject(t, r, CodeConflict, ReasonStaleRevision)
		if *r.CurrentRevision != 1 || r.Current.Sequence != 3 {
			t.Fatalf("%+v", r)
		}
	})
	t.Run("UPDATE of an unknown attempt reports revision 0", func(t *testing.T) {
		r := one(Operation{OperationID: uuid.NewString(), Kind: KindAttempt, EntityID: uuid.NewString(), Action: ActionUpdate, ExpectedRevision: 1, Payload: json.RawMessage(`{"incidents":[],"override":null}`)})
		expectReject(t, r, CodeConflict, ReasonStaleRevision)
		if *r.CurrentRevision != 0 || r.Current != nil {
			t.Fatalf("%+v", r)
		}
	})
	t.Run("a presentation is consumed once", func(t *testing.T) {
		r := one(attempt(func(p map[string]any) {
			p["setup"].(map[string]any)["presentationId"] = "40000000-0000-4000-8000-000000000002"
		}))
		expectReject(t, r, CodeBadUserInput, ReasonInvalidInput)
	})
	t.Run("event and mode must match the session", func(t *testing.T) {
		expectReject(t, one(attempt(func(p map[string]any) { p["mode"] = "REPEAT" })), CodeBadUserInput, ReasonInvalidInput)
	})
	t.Run("sessions cannot change in v1", func(t *testing.T) {
		r := one(Operation{OperationID: uuid.NewString(), Kind: KindSession, EntityID: session, Action: ActionDelete, ExpectedRevision: 1})
		expectReject(t, r, CodeBadUserInput, ReasonInvalidInput)
	})
	t.Run("interrupted DNF without raw time is kept and stays DNF", func(t *testing.T) {
		op := attempt(func(p map[string]any) {
			p["rawMs"], p["interrupted"], p["override"] = nil, true, "DNF"
		})
		r := one(op)
		if !r.Applied {
			t.Fatalf("%+v", r)
		}
		up := Operation{OperationID: uuid.NewString(), Kind: KindAttempt, EntityID: op.EntityID, Action: ActionUpdate, ExpectedRevision: 1, Payload: json.RawMessage(`{"incidents":[],"override":"OK"}`)}
		expectReject(t, one(up), CodeBadUserInput, ReasonInvalidInput)
	})
	t.Run("a tombstone is never recreated or edited", func(t *testing.T) {
		del := Operation{OperationID: uuid.NewString(), Kind: KindAttempt, EntityID: initial[3].EntityID, Action: ActionDelete, ExpectedRevision: 1}
		if r := one(del); !r.Applied || r.Revision != 2 {
			t.Fatalf("%+v", r)
		}
		again := initial[3]
		again.OperationID = uuid.NewString()
		r := one(again)
		expectReject(t, r, CodeConflict, ReasonDeleted)
		if r.Current == nil || r.Current.Payload != nil || r.Current.DeletedAt == nil {
			t.Fatalf("%+v", r)
		}
		del2 := del
		del2.OperationID, del2.ExpectedRevision = uuid.NewString(), 2
		expectReject(t, one(del2), CodeConflict, ReasonDeleted)
		// The identical delete still replays its receipt.
		if r := one(del); !r.Applied || r.Revision != 2 {
			t.Fatalf("replayed delete: %+v", r)
		}
	})
	t.Run("rejections leave no trace", func(t *testing.T) {
		before := h.counts(h.a)
		one(attempt(func(p map[string]any) { p["rawMs"] = 0 }))
		if after := h.counts(h.a); after != before {
			t.Fatalf("counts %+v -> %+v", before, after)
		}
	})
}

// The change log and receipts are append-only in the database itself.
func TestChangesAreImmutable(t *testing.T) {
	h := newHarness(t)
	h.sync(h.a, loadFixture(t).initial(t)[:1], nil)
	for _, stmt := range []string{
		`UPDATE training_changes SET revision = 9`,
		`DELETE FROM training_changes`,
		`UPDATE training_receipts SET revision = 9`,
		`DELETE FROM training_receipts`,
	} {
		if _, err := h.pool.Exec(context.Background(), stmt); err == nil || !strings.Contains(err.Error(), "append-only") {
			t.Errorf("%s: err = %v", stmt, err)
		}
	}
	// Removing the member still cascades.
	if _, err := h.pool.Exec(context.Background(), `DELETE FROM members WHERE id = $1`, h.a); err != nil {
		t.Fatalf("member cascade: %v", err)
	}
	if c := h.counts(h.a); c != (Counts{}) {
		t.Fatalf("counts after member removal = %+v", c)
	}
}

// Envelope and cursor failures are rejected before any write.
func TestEnvelopeAndCursors(t *testing.T) {
	h := newHarness(t)
	ops := loadFixture(t).initial(t)
	ctx := context.Background()

	_, err := h.svc.Sync(ctx, h.a, nil, nil)
	expectAppErr(t, err, apperror.BadUserInput, "INVALID_BATCH")
	many := make([]Operation, MaxBatch+1)
	for i := range many {
		many[i] = ops[0]
	}
	_, err = h.svc.Sync(ctx, h.a, many, nil)
	expectAppErr(t, err, apperror.BadUserInput, "INVALID_BATCH")
	bad := append([]Operation{}, ops...)
	bad[5].EntityID = strings.ReplaceAll(bad[5].EntityID, "-", "")
	_, err = h.svc.Sync(ctx, h.a, bad, nil)
	expectAppErr(t, err, apperror.BadUserInput, "INVALID_OPERATION")
	if c := h.counts(h.a); c.Head != 0 {
		t.Fatalf("envelope failure wrote: %+v", c)
	}

	res := h.sync(h.a, ops, nil)
	cursor := *res.Page.NextCursor
	// B cannot use A's cursor, before or after B has a head.
	_, err = h.svc.Sync(ctx, h.b, ops[:1], &cursor)
	expectAppErr(t, err, apperror.BadUserInput, "INVALID_CURSOR")
	if c := h.counts(h.b); c.Head != 0 {
		t.Fatalf("foreign cursor wrote: %+v", c)
	}
	h.sync(h.b, ops[:1], nil)
	_, err = h.svc.Changes(ctx, h.b, &cursor, nil)
	expectAppErr(t, err, apperror.BadUserInput, "INVALID_CURSOR")

	// Tampering, the wrong kind and garbage are all INVALID_CURSOR.
	tampered := cursor[:len(cursor)-2] + "AA"
	for _, c := range []string{tampered, "a3", "", strings.Repeat("x", 200)} {
		_, err = h.svc.Changes(ctx, h.a, &c, nil)
		expectAppErr(t, err, apperror.BadUserInput, "INVALID_CURSOR")
	}
	_, err = h.svc.Snapshot(ctx, h.a, &cursor, nil)
	expectAppErr(t, err, apperror.BadUserInput, "INVALID_CURSOR")

	for _, n := range []int{0, 51, -1} {
		_, err = h.svc.Changes(ctx, h.a, nil, &n)
		expectAppErr(t, err, apperror.BadUserInput, "INVALID_PAGE")
	}

	// Expiry at exactly 30 days, also for a sync, which then writes nothing.
	h.clock.Advance(CursorLifetime - time.Millisecond)
	if _, err := h.svc.Changes(ctx, h.a, &cursor, nil); err != nil {
		t.Fatalf("cursor rejected before expiry: %v", err)
	}
	h.clock.Advance(time.Millisecond)
	_, err = h.svc.Changes(ctx, h.a, &cursor, nil)
	expectAppErr(t, err, apperror.Conflict, "CURSOR_EXPIRED")
	extra := Operation{OperationID: uuid.NewString(), Kind: KindAttempt, EntityID: ops[1].EntityID, Action: ActionDelete, ExpectedRevision: 1}
	_, err = h.svc.Sync(ctx, h.a, []Operation{extra}, &cursor)
	expectAppErr(t, err, apperror.Conflict, "CURSOR_EXPIRED")
	if c := h.counts(h.a); c.Head != 6 {
		t.Fatalf("expired cursor wrote: %+v", c)
	}

	// A cursor beyond the head (a restored database) is expired too.
	fresh := encodeCursor(mustKey(t, h, h.a), h.a, position{kind: cursorChanges, sequence: 99, issued: h.clock.Now()})
	_, err = h.svc.Changes(ctx, h.a, &fresh, nil)
	expectAppErr(t, err, apperror.Conflict, "CURSOR_EXPIRED")
}

func mustKey(t *testing.T, h *harness, member uuid.UUID) []byte {
	t.Helper()
	head, err := h.svc.readHead(context.Background(), h.pool, member)
	if err != nil || !head.exists {
		t.Fatalf("head: %v", err)
	}
	return head.key
}

// A snapshot stays at its watermark while writes continue, and its last
// cursor resumes exactly after the watermark.
func TestSnapshotIsConsistent(t *testing.T) {
	h := newHarness(t)
	f := loadFixture(t)
	ctx := context.Background()
	empty, err := h.svc.Snapshot(ctx, h.a, nil, nil)
	if err != nil || empty.Watermark != 0 || len(empty.Changes) != 0 || empty.HasMore || empty.NextCursor != nil {
		t.Fatalf("empty snapshot = %+v, %v", empty, err)
	}
	h.sync(h.a, f.initial(t), nil)
	h.sync(h.a, []Operation{f.op(t, "EDIT"), f.op(t, "DELETE")}, nil)

	two := 2
	p1, err := h.svc.Snapshot(ctx, h.a, nil, &two)
	if err != nil || p1.Watermark != 8 || !p1.HasMore || len(p1.Changes) != 2 {
		t.Fatalf("first page = %+v, %v", p1, err)
	}
	// A write between pages does not leak into the snapshot.
	late := Operation{OperationID: uuid.NewString(), Kind: KindAttempt, EntityID: f.initial(t)[2].EntityID, Action: ActionDelete, ExpectedRevision: 1}
	h.sync(h.a, []Operation{late}, nil)

	var seqs []int64
	for _, c := range p1.Changes {
		seqs = append(seqs, c.Sequence)
	}
	next := p1.NextCursor
	for {
		p, err := h.svc.Snapshot(ctx, h.a, next, &two)
		if err != nil {
			t.Fatal(err)
		}
		if p.Watermark != 8 {
			t.Fatalf("watermark moved to %d", p.Watermark)
		}
		for _, c := range p.Changes {
			seqs = append(seqs, c.Sequence)
		}
		next = p.NextCursor
		if !p.HasMore {
			break
		}
	}
	if fmt.Sprint(seqs) != "[1 3 4 5 7 8]" {
		t.Fatalf("snapshot sequences = %v", seqs)
	}
	rest, err := h.svc.Changes(ctx, h.a, next, nil)
	if err != nil || len(rest.Changes) != 1 || rest.Changes[0].Sequence != 9 {
		t.Fatalf("resume = %+v, %v", rest, err)
	}
	// An empty page reissues a cursor at the same position.
	again, err := h.svc.Changes(ctx, h.a, rest.NextCursor, nil)
	if err != nil || len(again.Changes) != 0 || again.NextCursor == nil {
		t.Fatalf("empty page = %+v, %v", again, err)
	}
	h.clock.Advance(CursorLifetime - time.Second)
	if _, err := h.svc.Changes(ctx, h.a, again.NextCursor, nil); err != nil {
		t.Fatalf("reissued cursor: %v", err)
	}
}

func TestErrorsAreClassified(t *testing.T) {
	if !errors.Is(mapErr(context.Canceled), context.Canceled) || apperror.CodeOf(mapErr(context.Canceled)) != apperror.Unavailable {
		t.Fatal("cancellation must map to UNAVAILABLE")
	}
}

// A correction with many incidents syncs, keeps their order and replays.
func TestManyIncidentsSync(t *testing.T) {
	h := newHarness(t)
	f := loadFixture(t)
	initial := f.initial(t)
	h.sync(h.a, initial[:2], nil)
	target := initial[1].EntityID
	revision := 1
	for _, n := range []int{21, 200} {
		incidents := incidentList(n)
		raw, _ := json.Marshal(Correction{Incidents: incidents})
		op := Operation{OperationID: uuid.NewString(), Kind: KindAttempt, EntityID: target, Action: ActionUpdate, ExpectedRevision: revision, Payload: raw}
		first := h.sync(h.a, []Operation{op}, nil).Results[0]
		if !first.Applied || first.Revision != revision+1 {
			t.Fatalf("%d incidents: %+v (%s)", n, first, first.detail)
		}
		replay := h.sync(h.a, []Operation{op}, nil).Results[0]
		if replay != first {
			t.Fatalf("%d incidents: replay %+v != %+v", n, replay, first)
		}
		var stored []byte
		if err := h.pool.QueryRow(context.Background(),
			`SELECT payload FROM training_changes WHERE member_id = $1 AND sequence = $2`, h.a, first.Sequence).Scan(&stored); err != nil {
			t.Fatal(err)
		}
		var p AttemptPayload
		if err := json.Unmarshal(stored, &p); err != nil {
			t.Fatal(err)
		}
		if fmt.Sprint(p.Incidents) != fmt.Sprint(incidents) {
			t.Fatalf("%d incidents: order or content changed", n)
		}
		revision++
	}
	// CREATE with 21 incidents.
	var m map[string]any
	_ = json.Unmarshal(initial[2].Payload, &m)
	var list []any
	_ = json.Unmarshal(mustJSON(incidentList(21)), &list)
	m["incidents"] = list
	op := initial[2]
	op.Payload = mustJSON(m)
	if r := h.sync(h.a, []Operation{op}, nil).Results[0]; !r.Applied {
		t.Fatalf("CREATE with 21 incidents: %+v (%s)", r, r.detail)
	}
}
