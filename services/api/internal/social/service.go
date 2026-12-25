package social

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"slices"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"github.com/RenzoGT/cubecore/services/api/internal/identity"
	"github.com/RenzoGT/cubecore/services/api/internal/platform/apperror"
	"github.com/RenzoGT/cubecore/services/api/internal/social/store"
)

const (
	previewLifetime = 10 * time.Minute
	cursorLifetime  = 24 * time.Hour
)

var (
	ErrClosed       = apperror.New("RETRY_LATER", "social service temporarily unavailable")
	errUnavailable  = apperror.New(apperror.Unavailable, "resource unavailable")
	errStale        = apperror.New("STALE_PREVIEW", "review the current state again")
	errSync         = apperror.New("SYNC_REQUIRED", "acknowledge the attempt before sharing")
	errMediaPending = apperror.New("MEDIA_NOT_READY", "media is not ready")
	errMediaFailed  = apperror.New("MEDIA_FAILED", "upload another video")
	errConflict     = apperror.New("IDEMPOTENCY_CONFLICT", "operation already committed with different arguments")
)

type DB interface {
	store.DBTX
	BeginTx(context.Context, pgx.TxOptions) (pgx.Tx, error)
}

type Service struct {
	db        DB
	q         *store.Queries
	clock     func() time.Time
	key       []byte
	processor MediaProcessor
	lessons   Lessons
	blockStep BlockStep
}

// BlockStep runs inside the block transaction, after both members are locked
// in ascending order. It must call apply once, which writes the block.
type BlockStep func(ctx context.Context, tx pgx.Tx, actor, target uuid.UUID, blocked bool, apply func() error) error

// Option configures an optional collaborator.
type Option func(*Service)

// WithBlockStep commits another owner's step together with each block.
func WithBlockStep(step BlockStep) Option {
	return func(s *Service) { s.blockStep = step }
}

func New(db DB, key []byte, clock func() time.Time, processor MediaProcessor, lessons Lessons, opts ...Option) *Service {
	s := &Service{db: db, q: store.New(), clock: clock, key: key, processor: processor, lessons: lessons}
	for _, opt := range opts {
		opt(s)
	}
	return s
}

func (s *Service) now() time.Time { return s.clock().UTC().Truncate(time.Microsecond) }

func invalid(reason, message string) error {
	return apperror.WithReason("INVALID_INPUT", reason, message)
}

func parseID(value string) (uuid.UUID, error) {
	id, err := uuid.Parse(value)
	if err != nil || id == uuid.Nil || id.String() != value {
		return uuid.Nil, invalid("INVALID_ID", "use a canonical UUID")
	}
	return id, nil
}

func optionalID(value *string) (uuid.NullUUID, error) {
	if value == nil {
		return uuid.NullUUID{}, nil
	}
	id, err := parseID(*value)
	return uuid.NullUUID{UUID: id, Valid: err == nil}, err
}

func cleanText(value string, max int, required bool) (string, error) {
	value = strings.TrimSpace(value)
	if (required && value == "") || !utf8.ValidString(value) || utf8.RuneCountInString(value) > max {
		return "", invalid("INVALID_TEXT", "text is empty or exceeds its limit")
	}
	for _, c := range value {
		if unicode.IsControl(c) && c != '\n' {
			return "", invalid("INVALID_TEXT", "text contains an unsupported control character")
		}
	}
	return value, nil
}

func digest(value any) []byte {
	data, err := json.Marshal(value)
	if err != nil {
		panic("social digest input cannot be encoded")
	}
	key := sha256.Sum256(data)
	return key[:]
}

func mapError(err error) error {
	if err == nil {
		return nil
	}
	if _, ok := apperror.As(err); ok {
		return err
	}
	if errors.Is(err, pgx.ErrNoRows) {
		return errUnavailable
	}
	// PostgreSQL diagnostic details can contain private column values.
	return ErrClosed
}

func (s *Service) actor(ctx context.Context) (identity.Principal, error) {
	if s == nil {
		return identity.Principal{}, ErrClosed
	}
	p, ok := identity.PrincipalFrom(ctx)
	if !ok || p.MemberID == uuid.Nil || p.FamilyID == uuid.Nil || p.AccessDigest == [sha256.Size]byte{} {
		return identity.Principal{}, identity.ErrUnauthenticated
	}
	if len(s.key) == 0 {
		return identity.Principal{}, ErrClosed
	}
	return p, nil
}

func (s *Service) checkSession(ctx context.Context, tx pgx.Tx, actor identity.Principal) error {
	_, err := s.q.LockSession(ctx, tx, store.LockSessionParams{
		ID: actor.FamilyID, MemberID: actor.MemberID, Now: s.now(), AccessDigest: actor.AccessDigest[:],
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return identity.ErrUnauthenticated
	}
	return err
}

func (s *Service) tx(ctx context.Context, opts pgx.TxOptions, run func(pgx.Tx) error) error {
	for range 3 {
		err := pgx.BeginTxFunc(ctx, s.db, opts, run)
		var pgErr *pgconn.PgError
		if !errors.As(err, &pgErr) || (pgErr.Code != "40001" && pgErr.Code != "40P01") {
			return mapError(err)
		}
	}
	return ErrClosed
}

func (s *Service) write(ctx context.Context, run func(pgx.Tx, identity.Principal, store.LockMemberRow) error) error {
	actor, err := s.actor(ctx)
	if err != nil {
		return err
	}
	return s.tx(ctx, pgx.TxOptions{}, func(tx pgx.Tx) error {
		member, err := s.q.LockMember(ctx, tx, actor.MemberID)
		if errors.Is(err, pgx.ErrNoRows) {
			return identity.ErrUnauthenticated
		}
		if err != nil {
			return err
		}
		if err := s.checkSession(ctx, tx, actor); err != nil {
			return err
		}
		return run(tx, actor, member)
	})
}

// writePair is write for a change between the actor and one other member. Both
// rows are locked in ascending order, so opposite changes cannot deadlock.
func (s *Service) writePair(ctx context.Context, target uuid.UUID, run func(pgx.Tx, identity.Principal) error) error {
	actor, err := s.actor(ctx)
	if err != nil {
		return err
	}
	return s.tx(ctx, pgx.TxOptions{}, func(tx pgx.Tx) error {
		active, err := s.q.LockPair(ctx, tx, []uuid.UUID{actor.MemberID, target})
		if err != nil {
			return err
		}
		if !slices.Contains(active, actor.MemberID) {
			return identity.ErrUnauthenticated
		}
		if err := s.checkSession(ctx, tx, actor); err != nil {
			return err
		}
		if target == actor.MemberID {
			return invalid("SELF_BLOCK", "select another member")
		}
		if !slices.Contains(active, target) {
			return errUnavailable
		}
		return run(tx, actor)
	})
}

type operation struct {
	name string
	id   uuid.UUID
	hash []byte
}

func newOperation(name, key string, args any) (operation, error) {
	id, err := parseID(key)
	return operation{name, id, digest(args)}, err
}

func (s *Service) replay(ctx context.Context, tx pgx.Tx, member uuid.UUID, op operation) (*store.GetReceiptRow, error) {
	old, err := s.q.GetReceipt(ctx, tx, store.GetReceiptParams{MemberID: member, Operation: op.name, OperationID: op.id})
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	if !bytes.Equal(old.Digest, op.hash) {
		return nil, errConflict
	}
	return &old, nil
}

func (s *Service) record(ctx context.Context, tx pgx.Tx, member uuid.UUID, op operation, id uuid.UUID, revision int32) error {
	return s.q.InsertReceipt(ctx, tx, store.InsertReceiptParams{
		MemberID: member, Operation: op.name, OperationID: op.id, Digest: op.hash,
		EntityID: id, Revision: revision, CreatedAt: s.now(),
	})
}

func (s *Service) limit(ctx context.Context, tx pgx.Tx, member uuid.UUID, action string, max int64) error {
	n, err := s.q.CountReceipts(ctx, tx, store.CountReceiptsParams{
		MemberID: member, Operation: action, CreatedAt: s.now().Add(-time.Minute),
	})
	if err == nil && n >= max {
		return apperror.Throttled(time.Minute)
	}
	return err
}

func (s *Service) emit(ctx context.Context, tx pgx.Tx, member, post uuid.UUID, kind string) error {
	return s.q.InsertOutbox(ctx, tx, store.InsertOutboxParams{
		ID: uuid.New(), PostID: post, ActorID: member, Kind: kind, CreatedAt: s.now(),
	})
}
