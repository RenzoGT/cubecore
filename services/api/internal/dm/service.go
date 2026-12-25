// Package dm owns private contact between two members: requests, pauses, the
// request preference and the access step that other owners run in their own
// transactions. It is internal and inactive. No transport calls its commands,
// and without an eligibility policy and complete limits they stay closed.
package dm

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

	"github.com/RenzoGT/cubecore/services/api/internal/dm/store"
	"github.com/RenzoGT/cubecore/services/api/internal/identity"
	"github.com/RenzoGT/cubecore/services/api/internal/platform/apperror"
)

const (
	maxRequestText = 300
	maxMessageText = 1000
	budgetContact  = "CONTACT"
	budgetSend     = "SEND"
	budgetCheck    = "CHECK"
)

var (
	// ErrClosed answers while messaging is not configured or not reachable.
	ErrClosed       = apperror.New("RETRY_LATER", "messaging temporarily unavailable")
	errUnavailable  = apperror.New(apperror.Unavailable, "resource unavailable")
	errRouteChanged = apperror.WithReason(apperror.Conflict, "ROUTE_CHANGED", "review the current state again")
	errAnswered     = apperror.WithReason(apperror.Conflict, "REQUEST_ANSWERED", "the request already has an answer")
	errIdempotency  = apperror.New("IDEMPOTENCY_CONFLICT", "operation already committed with different arguments")
)

// Limits are the three separate budgets of a member. The product values are
// undecided, so there is no default and a missing one keeps the service closed.
type Limits struct {
	Contacts        int
	ContactWindow   time.Duration
	SendsPerMinute  int
	ChecksPerMinute int
}

func (l Limits) complete() bool {
	return l.Contacts > 0 && l.ContactWindow > 0 && l.SendsPerMinute > 0 && l.ChecksPerMinute > 0
}

func (l Limits) of(budget string) (int, time.Duration) {
	switch budget {
	case budgetContact:
		return l.Contacts, l.ContactWindow
	case budgetSend:
		return l.SendsPerMinute, time.Minute
	}
	return l.ChecksPerMinute, time.Minute
}

// DB is the transaction-capable handle, normally *pgxpool.Pool.
type DB interface {
	BeginTx(context.Context, pgx.TxOptions) (pgx.Tx, error)
}

// Service implements contact commands and the access step.
type Service struct {
	db          DB
	q           *store.Queries
	clock       func() time.Time
	eligibility Eligibility
	limits      Limits
}

// New returns a service. A nil eligibility port denies everyone and
// incomplete limits close every command. The access step works regardless.
func New(db DB, clock func() time.Time, eligibility Eligibility, limits Limits) *Service {
	return &Service{db: db, q: store.New(), clock: clock, eligibility: eligibility, limits: limits}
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

func cleanText(value string, max int) (string, error) {
	value = strings.TrimSpace(value)
	unsupported := func(c rune) bool { return unicode.IsControl(c) && c != '\n' }
	if value == "" || !utf8.ValidString(value) || utf8.RuneCountInString(value) > max || strings.ContainsFunc(value, unsupported) {
		return "", invalid("INVALID_TEXT", "text is empty, too long or has unsupported characters")
	}
	return value, nil
}

func mapError(err error) error {
	if err == nil {
		return nil
	}
	if _, ok := apperror.As(err); ok {
		return err
	}
	// PostgreSQL diagnostic details can contain private column values.
	return ErrClosed
}

// inTx runs one command for the session's member. PostgreSQL may still pick a
// victim among transactions of other packages, so those are repeated whole.
func (s *Service) inTx(ctx context.Context, run func(pgx.Tx, identity.Principal) error) error {
	if s == nil || !s.limits.complete() {
		return ErrClosed
	}
	actor, ok := identity.PrincipalFrom(ctx)
	if !ok || actor.MemberID == uuid.Nil || actor.FamilyID == uuid.Nil || actor.AccessDigest == [sha256.Size]byte{} {
		return identity.ErrUnauthenticated
	}
	for range 3 {
		err := pgx.BeginTxFunc(ctx, s.db, pgx.TxOptions{}, func(tx pgx.Tx) error { return run(tx, actor) })
		var pgErr *pgconn.PgError
		if !errors.As(err, &pgErr) || (pgErr.Code != "40001" && pgErr.Code != "40P01") {
			return mapError(err)
		}
	}
	return ErrClosed
}

// enter locks the actor and the peer in ascending order and then rechecks the
// session. An unknown peer locks nothing and is judged by the pair state.
func (s *Service) enter(ctx context.Context, tx pgx.Tx, actor identity.Principal, peer uuid.UUID) error {
	locked, err := s.q.LockMembers(ctx, tx, []uuid.UUID{actor.MemberID, peer})
	if err != nil {
		return err
	}
	if !slices.Contains(locked, store.LockMembersRow{ID: actor.MemberID, Active: true}) {
		return identity.ErrUnauthenticated
	}
	_, err = s.q.LockSession(ctx, tx, store.LockSessionParams{
		ID: actor.FamilyID, MemberID: actor.MemberID, Now: s.now(), AccessDigest: actor.AccessDigest[:],
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return identity.ErrUnauthenticated
	}
	return err
}

// load reads the current pairs of one member. Without a policy all are denied.
func (s *Service) load(ctx context.Context, tx pgx.Tx, viewer uuid.UUID, peers ...uuid.UUID) (map[uuid.UUID]pair, error) {
	rows, err := s.q.ReadPairs(ctx, tx, store.ReadPairsParams{Viewer: viewer, Peers: peers})
	if err != nil {
		return nil, err
	}
	var standings map[uuid.UUID]Standing
	if s.eligibility != nil {
		if standings, err = s.eligibility.Standings(ctx, tx, viewer, peers); err != nil {
			return nil, err
		}
	}
	pairs := make(map[uuid.UUID]pair, len(rows))
	for _, row := range rows {
		p := pair{ReadPairsRow: row}
		if row.PeerID != viewer {
			p.standing = standings[row.PeerID]
		}
		pairs[row.PeerID] = p
	}
	return pairs, nil
}

// checkBudget reads one budget under the member's own row lock, so that two
// devices share it.
func (s *Service) checkBudget(ctx context.Context, tx pgx.Tx, member uuid.UUID, budget string) error {
	max, window := s.limits.of(budget)
	now := s.now()
	row, err := s.q.SpentBudget(ctx, tx, store.SpentBudgetParams{MemberID: member, Budget: budget, Since: now.Add(-window)})
	if err == nil && int(row.Spent) >= max {
		return apperror.Throttled(row.Oldest.Add(window).Sub(now))
	}
	return err
}

func (s *Service) debit(ctx context.Context, tx pgx.Tx, member uuid.UUID, budget string) error {
	_, window := s.limits.of(budget)
	now := s.now()
	if err := s.q.DeleteSpentBudget(ctx, tx, store.DeleteSpentBudgetParams{MemberID: member, Budget: budget, Until: now.Add(-window)}); err != nil {
		return err
	}
	return s.q.InsertBudget(ctx, tx, store.InsertBudgetParams{MemberID: member, Budget: budget, OccurredAt: now})
}

// bump moves the revisions of members whose rows this transaction holds.
func (s *Service) bump(ctx context.Context, tx pgx.Tx, members ...uuid.UUID) error {
	for _, member := range ascending(members...) {
		if err := s.q.BumpMailbox(ctx, tx, member); err != nil {
			return err
		}
	}
	return nil
}

func ascending(ids ...uuid.UUID) []uuid.UUID {
	ids = slices.Clone(ids)
	slices.SortFunc(ids, func(a, b uuid.UUID) int { return bytes.Compare(a[:], b[:]) })
	return slices.Compact(ids)
}

// operation identifies one repeatable command of a member. Its receipt keeps
// the digest and the affected entity, never a result or text.
type operation struct {
	name string
	id   uuid.UUID
	hash []byte
}

func newOperation(name, key string, args ...any) (operation, error) {
	id, err := parseID(key)
	if err != nil {
		return operation{}, err
	}
	data, err := json.Marshal(args)
	if err != nil {
		return operation{}, err
	}
	hash := sha256.Sum256(data)
	return operation{name, id, hash[:]}, nil
}

// call is one command after its members are locked and its session checked.
type call struct {
	*Service
	tx           pgx.Tx
	viewer, peer uuid.UUID
	pair         pair
	refusal      error
}

// refuse ends a start without contact. It costs one check, like asking for
// the route, and that debit is all the transaction commits.
func (c *call) refuse(ctx context.Context, reason error) error {
	c.refusal = reason
	return c.debit(ctx, c.tx, c.viewer, budgetCheck)
}

func (c *call) reload(ctx context.Context) error {
	pairs, err := c.load(ctx, c.tx, c.viewer, c.peer)
	c.pair = pairs[c.peer]
	return err
}

// command runs one receipted operation. replayed answers a repeat from the
// current access and writes nothing. run handles a new operation. It loads the
// pair itself, because a start must check its budget before that. It returns
// the affected entity, and evaluates all its rules before its first write.
func (s *Service) command(
	ctx context.Context, op operation,
	peerOf func(pgx.Tx, uuid.UUID) (uuid.UUID, error),
	replayed func(*call) error,
	run func(*call) (uuid.UUID, error),
) error {
	var refusal error
	err := s.inTx(ctx, func(tx pgx.Tx, actor identity.Principal) error {
		refusal = nil
		peer, err := peerOf(tx, actor.MemberID)
		if err != nil {
			return err
		}
		if err := s.enter(ctx, tx, actor, peer); err != nil {
			return err
		}
		c := &call{Service: s, tx: tx, viewer: actor.MemberID, peer: peer}
		old, err := s.q.GetReceipt(ctx, tx, store.GetReceiptParams{MemberID: c.viewer, Operation: op.name, OperationID: op.id})
		if err != nil && !errors.Is(err, pgx.ErrNoRows) {
			return err
		}
		found := err == nil
		if found && !bytes.Equal(old.Digest, op.hash) {
			return errIdempotency
		}
		if found {
			if err := c.reload(ctx); err != nil {
				return err
			}
			return replayed(c)
		}
		entity, err := run(c)
		if err != nil || c.refusal != nil {
			refusal = c.refusal
			return err
		}
		return s.q.InsertReceipt(ctx, tx, store.InsertReceiptParams{
			MemberID: c.viewer, Operation: op.name, OperationID: op.id,
			Digest: op.hash, EntityID: entity, CreatedAt: s.now(),
		})
	})
	if err != nil {
		return err
	}
	return refusal
}
