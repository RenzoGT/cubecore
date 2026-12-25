package dm

import (
	"context"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/RenzoGT/cubecore/services/api/internal/dm/store"
)

// Changes made outside messaging run through this file, in the transaction of
// their owner. Each step reads what a side sees before and after apply and
// moves only the revisions whose own view changed. Looking only afterwards
// would miss a request that the change itself closed. Reads check access on
// their own and deny at once, even if an owner forgets the step.
//
// The owner's transaction must be READ COMMITTED, the default, so that reads
// after a lock see what the previous holder committed. Errors are returned as
// they are, so that the owner can repeat a deadlock.

// PairChanged wraps a change of access between two members, such as a granted
// or removed contact authorization. It locks both members in ascending order.
// An owner that locks members earlier must use the same order.
func (s *Service) PairChanged(ctx context.Context, tx pgx.Tx, a, b uuid.UUID, apply func() error) error {
	if _, err := s.q.LockMembers(ctx, tx, []uuid.UUID{a, b}); err != nil {
		return err
	}
	before, err := s.load(ctx, tx, a, b)
	if err != nil {
		return err
	}
	if err := apply(); err != nil {
		return err
	}
	after, err := s.load(ctx, tx, a, b)
	if err != nil {
		return err
	}
	var changed []uuid.UUID
	if before[b].viewerView() != after[b].viewerView() {
		changed = append(changed, a)
	}
	if before[b].peerView() != after[b].peerView() {
		changed = append(changed, b)
	}
	return s.bump(ctx, tx, changed...)
}

// BlockStep is the messaging part of blocking or unblocking. apply writes the
// block itself. A block ends the conversation, withdraws the actor's own
// request and declines one from the target. An unblock restores none of it.
func (s *Service) BlockStep(ctx context.Context, tx pgx.Tx, actor, target uuid.UUID, blocked bool, apply func() error) error {
	return s.PairChanged(ctx, tx, actor, target, func() error {
		if err := apply(); err != nil || !blocked {
			return err
		}
		pairs, err := s.load(ctx, tx, actor, target)
		if err != nil {
			return err
		}
		p := pairs[target]
		if p.ConversationActive {
			if err := s.q.EndConversation(ctx, tx, p.ConversationID.UUID); err != nil {
				return err
			}
		}
		switch {
		case !p.RequestID.Valid:
			return nil
		case p.ViewerSent:
			return s.withdraw(ctx, tx, p.RequestID.UUID, actor, target)
		}
		return s.q.SetRequestState(ctx, tx, store.SetRequestStateParams{ID: p.RequestID.UUID, State: stateDeclined})
	})
}

// MemberChanged wraps a change of one member's status or eligibility, which
// reaches every counterpart at once. It locks only that member and then the
// mailboxes involved. The mailboxes serialize two members who change at the
// same time: without them each would judge the other by a stale status and a
// restored list could return without a new revision.
func (s *Service) MemberChanged(ctx context.Context, tx pgx.Tx, member uuid.UUID, apply func() error) error {
	was, err := s.q.LockMembers(ctx, tx, []uuid.UUID{member})
	if err != nil {
		return err
	}
	peers, err := s.q.ListPeers(ctx, tx, member)
	if err != nil {
		return err
	}
	if err := s.q.LockMailboxes(ctx, tx, append([]uuid.UUID{member}, peers...)); err != nil {
		return err
	}
	before, err := s.load(ctx, tx, member, peers...)
	if err != nil {
		return err
	}
	if err := apply(); err != nil {
		return err
	}
	after, err := s.load(ctx, tx, member, peers...)
	if err != nil {
		return err
	}
	is, err := s.q.LockMembers(ctx, tx, []uuid.UUID{member})
	if err != nil {
		return err
	}
	// Losing or regaining the account changes access to every list.
	own := len(was) != len(is) || (len(is) == 1 && was[0].Active != is[0].Active)
	var changed []uuid.UUID
	for _, peer := range peers {
		own = own || before[peer].viewerView() != after[peer].viewerView()
		if before[peer].peerView() != after[peer].peerView() {
			changed = append(changed, peer)
		}
	}
	if own {
		changed = append(changed, member)
	}
	return s.q.BumpLockedMailboxes(ctx, tx, changed)
}
