// Package training owns private 3×3 training synchronization (training-v1,
// BE3): owner-scoped sessions and attempts, immutable revisions, receipts,
// tombstones, change pages and consistent snapshots in PostgreSQL.
//
// The member always comes from the authenticated session. Nothing here
// publishes, ranks or derives official results.
package training

import (
	"bytes"
	"context"
	"crypto/rand"
	"encoding/json"
	"errors"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/RenzoGT/cubecore/services/api/internal/platform/apperror"
	"github.com/RenzoGT/cubecore/services/api/internal/platform/database"
	"github.com/RenzoGT/cubecore/services/api/internal/training/store"
)

// Page sizes.
const (
	DefaultPage = 20
	MaxPage     = 50
)

// Rejection codes and reasons, as in the SDL.
const (
	CodeConflict     = "CONFLICT"
	CodeBadUserInput = "BAD_USER_INPUT"

	ReasonIDReused      = "ID_REUSED"
	ReasonStaleRevision = "STALE_REVISION"
	ReasonDeleted       = "DELETED"
	ReasonInvalidInput  = "INVALID_INPUT"
	ReasonParentMissing = "PARENT_MISSING"
)

var (
	errBadCursor    = apperror.WithReason(apperror.BadUserInput, "INVALID_CURSOR", "invalid cursor")
	errExpired      = apperror.WithReason(apperror.Conflict, "CURSOR_EXPIRED", "cursor expired, recover with trainingSnapshot")
	errBadPage      = apperror.WithReason(apperror.BadUserInput, "INVALID_PAGE", "first must be between 1 and 50")
	errBadBatch     = apperror.WithReason(apperror.BadUserInput, "INVALID_BATCH", "send 1 to 50 operations")
	errBadOperation = apperror.WithReason(apperror.BadUserInput, "INVALID_OPERATION", "operation and entity IDs must be lowercase UUIDs and expected revisions nonnegative")
)

// DB is the transaction-capable handle, normally *pgxpool.Pool.
type DB interface {
	store.DBTX
	Begin(ctx context.Context) (pgx.Tx, error)
}

// Service implements syncTraining, trainingChanges and trainingSnapshot.
type Service struct {
	db  DB
	q   *store.Queries
	now func() time.Time
	// afterCommit runs after each committed or rejected operation. Tests
	// use it to interrupt a batch; it is nil in production.
	afterCommit func(ctx context.Context, index int)
}

// NewService returns a service using now as its clock.
func NewService(db DB, now func() time.Time) *Service {
	if now == nil {
		now = time.Now
	}
	return &Service{db: db, q: store.New(), now: now}
}

func (s *Service) clock() time.Time { return s.now().UTC().Truncate(time.Millisecond) }

// Change is one committed state of an entity.
type Change struct {
	Sequence    int64
	Kind        string
	EntityID    uuid.UUID
	Revision    int
	DeletedAt   *time.Time
	Payload     json.RawMessage
	CommittedAt time.Time
}

// Page is a change page.
type Page struct {
	Changes    []Change
	NextCursor *string
	HasMore    bool
}

// SnapshotPage is a page of a snapshot at Watermark.
type SnapshotPage struct {
	Watermark int64
	Page
}

// Result is the outcome of one operation: a receipt when Applied, else a
// rejection.
type Result struct {
	OperationID string
	Applied     bool
	EntityID    uuid.UUID
	Revision    int
	Sequence    int64

	Code            string
	Reason          string
	CurrentRevision *int
	Current         *Change
	// detail explains an INVALID_INPUT rejection to tests and logs only.
	detail string
}

// SyncResult is the answer to syncTraining.
type SyncResult struct {
	Results []Result
	Page    Page
}

func mapErr(err error) error {
	if err == nil {
		return nil
	}
	if _, ok := apperror.As(err); ok {
		return err
	}
	if database.IsUnavailable(err) || errors.Is(err, context.Canceled) {
		return apperror.Wrap(apperror.Unavailable, "service temporarily unavailable", err)
	}
	return apperror.Wrap(apperror.Internal, "internal error", err)
}

func pageSize(first *int) (int, error) {
	if first == nil {
		return DefaultPage, nil
	}
	if *first < 1 || *first > MaxPage {
		return 0, errBadPage
	}
	return *first, nil
}

// head is the member's sync head, or exists=false before the first write.
type head struct {
	exists   bool
	sequence int64
	key      []byte
}

func (s *Service) readHead(ctx context.Context, q store.DBTX, member uuid.UUID) (head, error) {
	row, err := s.q.GetHead(ctx, q, member)
	if errors.Is(err, pgx.ErrNoRows) {
		return head{}, nil
	}
	if err != nil {
		return head{}, err
	}
	return head{exists: true, sequence: row.HeadSequence, key: row.CursorKey}, nil
}

// changePosition validates a change cursor. A nil cursor is position 0.
func (s *Service) changePosition(h head, member uuid.UUID, after *string) (int64, error) {
	if after == nil {
		return 0, nil
	}
	if !h.exists {
		return 0, errBadCursor
	}
	p, err := decodeCursor(h.key, member, *after, cursorChanges)
	if err != nil {
		return 0, err
	}
	if p.expired(s.clock(), h.sequence) {
		return 0, errExpired
	}
	return p.sequence, nil
}

// Changes returns the member's changes strictly after the cursor.
func (s *Service) Changes(ctx context.Context, member uuid.UUID, after *string, first *int) (Page, error) {
	n, err := pageSize(first)
	if err != nil {
		return Page{}, err
	}
	h, err := s.readHead(ctx, s.db, member)
	if err != nil {
		return Page{}, mapErr(err)
	}
	pos, err := s.changePosition(h, member, after)
	if err != nil {
		return Page{}, err
	}
	p, err := s.changesAfter(ctx, member, h, pos, n)
	return p, mapErr(err)
}

func (s *Service) changesAfter(ctx context.Context, member uuid.UUID, h head, pos int64, n int) (Page, error) {
	page := Page{Changes: []Change{}}
	if !h.exists {
		return page, nil
	}
	rows, err := s.q.ListChanges(ctx, s.db, store.ListChangesParams{MemberID: member, Sequence: pos, Limit: int32(n + 1)})
	if err != nil {
		return Page{}, err
	}
	if len(rows) > n {
		page.HasMore = true
		rows = rows[:n]
	}
	for _, r := range rows {
		page.Changes = append(page.Changes, toChange(r))
		pos = r.Sequence
	}
	if pos > 0 {
		c := encodeCursor(h.key, member, position{kind: cursorChanges, sequence: pos, issued: s.clock()})
		page.NextCursor = &c
	}
	return page, nil
}

// Snapshot returns one page of a consistent snapshot. A nil cursor starts a
// new snapshot at the member's current head.
func (s *Service) Snapshot(ctx context.Context, member uuid.UUID, after *string, first *int) (SnapshotPage, error) {
	n, err := pageSize(first)
	if err != nil {
		return SnapshotPage{}, err
	}
	h, err := s.readHead(ctx, s.db, member)
	if err != nil {
		return SnapshotPage{}, mapErr(err)
	}
	var watermark, pos int64
	if after == nil {
		watermark = h.sequence
	} else {
		if !h.exists {
			return SnapshotPage{}, errBadCursor
		}
		p, err := decodeCursor(h.key, member, *after, cursorSnapshot)
		if err != nil {
			return SnapshotPage{}, err
		}
		if p.expired(s.clock(), h.sequence) {
			return SnapshotPage{}, errExpired
		}
		watermark, pos = p.watermark, p.sequence
	}
	out := SnapshotPage{Watermark: watermark, Page: Page{Changes: []Change{}}}
	if !h.exists {
		return out, nil
	}
	rows, err := s.q.ListSnapshot(ctx, s.db, store.ListSnapshotParams{
		MemberID: member, Watermark: watermark, AfterSequence: pos, PageLimit: int32(n + 1),
	})
	if err != nil {
		return SnapshotPage{}, mapErr(err)
	}
	if len(rows) > n {
		out.HasMore = true
		rows = rows[:n]
	}
	for _, r := range rows {
		out.Changes = append(out.Changes, toChange(store.ListChangesRow(r)))
		pos = r.Sequence
	}
	var next string
	switch {
	case out.HasMore:
		next = encodeCursor(h.key, member, position{kind: cursorSnapshot, sequence: pos, watermark: watermark, issued: s.clock()})
	case watermark > 0:
		next = encodeCursor(h.key, member, position{kind: cursorChanges, sequence: watermark, issued: s.clock()})
	default:
		return out, nil
	}
	out.NextCursor = &next
	return out, nil
}

// Sync applies the operations in order, each in its own transaction, then
// returns their results and the change page after the cursor. The envelope
// and the cursor are checked before the first write.
func (s *Service) Sync(ctx context.Context, member uuid.UUID, ops []Operation, after *string) (SyncResult, error) {
	if len(ops) == 0 || len(ops) > MaxBatch {
		return SyncResult{}, errBadBatch
	}
	for _, op := range ops {
		if !IsCanonicalID(op.OperationID) || !IsCanonicalID(op.EntityID) || op.ExpectedRevision < 0 {
			return SyncResult{}, errBadOperation
		}
	}
	h, err := s.readHead(ctx, s.db, member)
	if err != nil {
		return SyncResult{}, mapErr(err)
	}
	pos, err := s.changePosition(h, member, after)
	if err != nil {
		return SyncResult{}, err
	}

	out := SyncResult{Results: make([]Result, 0, len(ops))}
	for i, op := range ops {
		if err := ctx.Err(); err != nil {
			return SyncResult{}, mapErr(err)
		}
		r, err := s.apply(ctx, member, op)
		if err != nil {
			return SyncResult{}, mapErr(err)
		}
		out.Results = append(out.Results, r)
		if s.afterCommit != nil {
			s.afterCommit(ctx, i)
		}
	}
	if h, err = s.readHead(ctx, s.db, member); err != nil {
		return SyncResult{}, mapErr(err)
	}
	if out.Page, err = s.changesAfter(ctx, member, h, pos, DefaultPage); err != nil {
		return SyncResult{}, mapErr(err)
	}
	return out, nil
}

// apply runs one operation in its own transaction. A rejection rolls back,
// so it leaves no receipt, sequence or head change.
func (s *Service) apply(ctx context.Context, member uuid.UUID, op Operation) (Result, error) {
	cmd, parseErr := parse(op)
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return Result{}, err
	}
	defer func() { _ = tx.Rollback(context.WithoutCancel(ctx)) }()

	now := s.clock()
	key := make([]byte, 32)
	if _, err := rand.Read(key); err != nil {
		return Result{}, err
	}
	if err := s.q.EnsureHead(ctx, tx, store.EnsureHeadParams{MemberID: member, CursorKey: key, CreatedAt: now}); err != nil {
		return Result{}, err
	}
	locked, err := s.q.LockHead(ctx, tx, member)
	if err != nil {
		return Result{}, err
	}
	opID := uuid.MustParse(op.OperationID)

	// Replay comes before every other check.
	receipt, err := s.q.GetReceipt(ctx, tx, store.GetReceiptParams{MemberID: member, OperationID: opID})
	switch {
	case err == nil:
		if parseErr == nil && bytes.Equal(receipt.Command, cmd.canonical()) {
			return Result{
				OperationID: op.OperationID, Applied: true, EntityID: receipt.EntityID,
				Revision: int(receipt.Revision), Sequence: receipt.Sequence,
			}, nil
		}
		return reject(op, CodeConflict, ReasonIDReused), nil
	case !errors.Is(err, pgx.ErrNoRows):
		return Result{}, err
	}

	if parseErr != nil {
		r := reject(op, CodeBadUserInput, ReasonInvalidInput)
		r.detail = parseErr.Error()
		return r, nil
	}
	if err := cmd.validate(); err != nil {
		r := reject(op, CodeBadUserInput, ReasonInvalidInput)
		r.detail = err.Error()
		return r, nil
	}

	w := writer{s: s, tx: tx, member: member, op: op, cmd: cmd, now: now, seq: locked.HeadSequence + 1}
	r, err := w.run(ctx)
	if err != nil || !r.Applied {
		return r, err
	}
	if err := s.q.InsertReceipt(ctx, tx, store.InsertReceiptParams{
		MemberID: member, OperationID: opID, Command: cmd.canonical(), Kind: op.Kind,
		EntityID: r.EntityID, Revision: int32(r.Revision), Sequence: r.Sequence, CommittedAt: now,
	}); err != nil {
		return Result{}, err
	}
	if err := s.q.AdvanceHead(ctx, tx, store.AdvanceHeadParams{MemberID: member, HeadSequence: r.Sequence, UpdatedAt: now}); err != nil {
		return Result{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return Result{}, err
	}
	return r, nil
}

func reject(op Operation, code, reason string) Result {
	return Result{OperationID: op.OperationID, Code: code, Reason: reason}
}

// Counts are owner-scoped totals, for G1 evidence and support.
type Counts = store.CountMemberTrainingRow

// Count returns the member's totals.
func (s *Service) Count(ctx context.Context, member uuid.UUID) (Counts, error) {
	c, err := s.q.CountMemberTraining(ctx, s.db, member)
	return c, mapErr(err)
}
