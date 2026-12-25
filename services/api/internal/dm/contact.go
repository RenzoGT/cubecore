package dm

import (
	"context"
	"errors"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/RenzoGT/cubecore/services/api/internal/dm/store"
	"github.com/RenzoGT/cubecore/services/api/internal/identity"
	"github.com/RenzoGT/cubecore/services/api/internal/platform/apperror"
)

const (
	statePending   = "PENDING"
	stateAccepted  = "ACCEPTED"
	stateDeclined  = "DECLINED"
	stateWithdrawn = "WITHDRAWN"
)

// Conversation is an opened contact as its reader may see it now.
type Conversation struct {
	ID              uuid.UUID
	MemberID        uuid.UUID
	CanSend         bool
	BlockedByViewer bool
}

// Contact returns the viewer's route to another member. Every lookup spends a
// check, and a spent budget answers before the contact is looked at.
func (s *Service) Contact(ctx context.Context, memberID string) (Contact, error) {
	peer, err := parseID(memberID)
	if err != nil {
		return Contact{}, err
	}
	var result Contact
	err = s.inTx(ctx, func(tx pgx.Tx, actor identity.Principal) error {
		if err := s.enter(ctx, tx, actor, actor.MemberID); err != nil {
			return err
		}
		if err := s.checkBudget(ctx, tx, actor.MemberID, budgetCheck); err != nil {
			return err
		}
		if err := s.debit(ctx, tx, actor.MemberID, budgetCheck); err != nil {
			return err
		}
		pairs, err := s.load(ctx, tx, actor.MemberID, peer)
		result = pairs[peer].contact()
		return err
	})
	if err != nil {
		return Contact{}, err
	}
	return result, nil
}

// RequestPolicy returns who may start contact with the viewer.
func (s *Service) RequestPolicy(ctx context.Context) (string, error) {
	var policy string
	err := s.inTx(ctx, func(tx pgx.Tx, actor identity.Principal) error {
		if err := s.enter(ctx, tx, actor, actor.MemberID); err != nil {
			return err
		}
		var err error
		policy, err = s.policy(ctx, tx, actor.MemberID)
		return err
	})
	return policy, err
}

func (s *Service) policy(ctx context.Context, tx pgx.Tx, member uuid.UUID) (string, error) {
	policy, err := s.q.GetPolicy(ctx, tx, member)
	if errors.Is(err, pgx.ErrNoRows) {
		return PolicyMembers, nil
	}
	return policy, err
}

// SetRequestPolicy sets the whole preference, so a repeat is harmless and has
// no receipt. It governs new contact only: a waiting request stays answerable
// and its sender sees no difference.
func (s *Service) SetRequestPolicy(ctx context.Context, policy string) error {
	switch policy {
	case PolicyMembers, PolicyFollowers, PolicyNobody:
	default:
		return invalid("INVALID_POLICY", "choose a supported preference")
	}
	return s.inTx(ctx, func(tx pgx.Tx, actor identity.Principal) error {
		if err := s.enter(ctx, tx, actor, actor.MemberID); err != nil {
			return err
		}
		current, err := s.policy(ctx, tx, actor.MemberID)
		if err != nil || current == policy {
			return err
		}
		return s.q.SetPolicy(ctx, tx, store.SetPolicyParams{MemberID: actor.MemberID, RequestPolicy: policy})
	})
}

// Start sends the first text. expected is the route shown to the member. If it
// changed, nothing is written and the text stays with the client.
func (s *Service) Start(ctx context.Context, memberID, text string, expected Route, key string) (Contact, error) {
	peer, err := parseID(memberID)
	if err != nil {
		return Contact{}, err
	}
	if actor, ok := identity.PrincipalFrom(ctx); ok && actor.MemberID == peer {
		return Contact{}, invalid("SELF_CONTACT", "select another member")
	}
	max := maxMessageText
	switch expected {
	case RouteRequest:
		max = maxRequestText
	case RouteDirect:
	default:
		return Contact{}, invalid("INVALID_ROUTE", "choose a supported route")
	}
	body, err := cleanText(text, max)
	if err != nil {
		return Contact{}, err
	}
	op, err := newOperation("dm-start", key, peer, body, expected)
	if err != nil {
		return Contact{}, err
	}
	var result Contact
	err = s.command(ctx, op,
		func(pgx.Tx, uuid.UUID) (uuid.UUID, error) { return peer, nil },
		func(c *call) error {
			result = c.pair.contact()
			if result.Route == RouteUnavailable {
				return errUnavailable
			}
			return nil
		},
		func(c *call) (uuid.UUID, error) {
			if err := c.start(ctx, body, expected); err != nil || c.refusal != nil {
				return uuid.Nil, err
			}
			err := c.reload(ctx)
			result = c.pair.contact()
			return peer, err
		})
	if err != nil {
		return Contact{}, err
	}
	return result, nil
}

// start checks the check budget before it reads the pair or asks the policy, so
// a member without checks learns nothing and causes no policy work.
func (c *call) start(ctx context.Context, body string, expected Route) error {
	if err := c.checkBudget(ctx, c.tx, c.viewer, budgetCheck); err != nil {
		return err
	}
	if err := c.q.LockPairFollows(ctx, c.tx, store.LockPairFollowsParams{A: c.viewer, B: c.peer}); err != nil {
		return err
	}
	// Read after that lock, so a follow removed before it cannot decide the route.
	if err := c.reload(ctx); err != nil {
		return err
	}
	switch c.pair.contact().Route {
	case expected:
	case RouteUnavailable:
		return c.refuse(ctx, errUnavailable)
	default:
		return c.refuse(ctx, errRouteChanged)
	}
	// Writing after declining answers old contact and starts none.
	var budgets []string
	if !c.pair.declined() {
		budgets = append(budgets, budgetContact)
	}
	if expected == RouteDirect {
		budgets = append(budgets, budgetSend)
	}
	for _, budget := range budgets {
		if err := c.checkBudget(ctx, c.tx, c.viewer, budget); err != nil {
			if apperror.CodeOf(err) == apperror.RateLimited {
				return c.refuse(ctx, err)
			}
			return err
		}
	}
	for _, budget := range budgets {
		if err := c.debit(ctx, c.tx, c.viewer, budget); err != nil {
			return err
		}
	}
	id, now := uuid.New(), c.now()
	if expected == RouteRequest {
		ends := ascending(c.viewer, c.peer)
		if err := c.q.InsertRequest(ctx, c.tx, store.InsertRequestParams{
			ID: id, MemberLow: ends[0], MemberHigh: ends[1], SenderID: c.viewer, Body: body, SentAt: now,
		}); err != nil {
			return err
		}
	} else {
		var conversation uuid.UUID
		var err error
		if c.pair.declined() {
			var r store.DmRequest
			if r, err = c.q.GetRequest(ctx, c.tx, c.pair.RequestID.UUID); err != nil {
				return err
			}
			conversation, err = c.accept(ctx, r, r.SenderID)
		} else {
			conversation, err = c.openConversation(ctx)
		}
		if err != nil {
			return err
		}
		if err := c.appendMessage(ctx, conversation, message{id, c.viewer, body, now}, c.viewer); err != nil {
			return err
		}
	}
	return c.bump(ctx, c.tx, c.viewer, c.peer)
}

// openConversation opens or reopens the pair's only conversation. Both sides
// took part in it, so no earlier withdrawal remains.
func (c *call) openConversation(ctx context.Context) (uuid.UUID, error) {
	ends := ascending(c.viewer, c.peer)
	id, err := c.q.OpenConversation(ctx, c.tx, store.OpenConversationParams{ID: uuid.New(), MemberLow: ends[0], MemberHigh: ends[1]})
	if err != nil {
		return uuid.Nil, err
	}
	if err := c.q.AddParticipants(ctx, c.tx, store.AddParticipantsParams{Conversation: id, At: c.now()}); err != nil {
		return uuid.Nil, err
	}
	return id, c.q.DeletePauses(ctx, c.tx, store.DeletePausesParams{A: c.viewer, B: c.peer})
}

// accept opens the conversation with the request's own text and ID.
func (c *call) accept(ctx context.Context, r store.DmRequest, readers ...uuid.UUID) (uuid.UUID, error) {
	if err := c.q.SetRequestState(ctx, c.tx, store.SetRequestStateParams{ID: r.ID, State: stateAccepted}); err != nil {
		return uuid.Nil, err
	}
	id, err := c.openConversation(ctx)
	if err != nil {
		return uuid.Nil, err
	}
	return id, c.appendMessage(ctx, id, message{r.ID, r.SenderID, r.Body, r.SentAt}, readers...)
}

type message struct {
	id, sender uuid.UUID
	body       string
	sentAt     time.Time
}

func (c *call) appendMessage(ctx context.Context, conversation uuid.UUID, m message, readers ...uuid.UUID) error {
	position, err := c.q.NextPosition(ctx, c.tx, conversation)
	if err != nil {
		return err
	}
	if err := c.q.InsertMessage(ctx, c.tx, store.InsertMessageParams{
		ConversationID: conversation, Position: position, ID: m.id, SenderID: m.sender, Body: m.body, SentAt: m.sentAt,
	}); err != nil {
		return err
	}
	return c.q.TouchParticipants(ctx, c.tx, store.TouchParticipantsParams{
		Conversation: conversation, At: c.now(), Readers: readers, Position: position,
	})
}

// answer runs a command on one request. A request that is missing, foreign,
// on the wrong side or closed to the viewer gives the same UNAVAILABLE.
func (s *Service) answer(ctx context.Context, name, requestID, key string, sent bool, replayed func(*call) error, run func(*call, store.DmRequest) (uuid.UUID, error)) error {
	id, err := parseID(requestID)
	if err != nil {
		return err
	}
	op, err := newOperation(name, key, id)
	if err != nil {
		return err
	}
	return s.command(ctx, op,
		func(tx pgx.Tx, viewer uuid.UUID) (uuid.UUID, error) {
			r, err := s.q.GetRequest(ctx, tx, id)
			if errors.Is(err, pgx.ErrNoRows) {
				return uuid.Nil, nil
			}
			if err != nil {
				return uuid.Nil, err
			}
			party := viewer == r.MemberLow || viewer == r.MemberHigh
			if !party || (viewer == r.SenderID) != sent {
				return uuid.Nil, nil
			}
			if viewer == r.MemberLow {
				return r.MemberHigh, nil
			}
			return r.MemberLow, nil
		},
		replayed,
		func(c *call) (uuid.UUID, error) {
			if err := c.reload(ctx); err != nil {
				return uuid.Nil, err
			}
			if !c.pair.open() {
				return uuid.Nil, errUnavailable
			}
			r, err := s.q.GetRequest(ctx, c.tx, id)
			if err != nil {
				return uuid.Nil, err
			}
			return run(c, r)
		})
}

func replayedAnswer(c *call) error {
	if !c.pair.open() {
		return errUnavailable
	}
	return nil
}

// Accept opens the conversation. Recipient only.
func (s *Service) Accept(ctx context.Context, requestID, key string) (Conversation, error) {
	var result Conversation
	project := func(c *call) error {
		v := c.pair.viewerView()
		if !v.conversation.Valid {
			return errUnavailable
		}
		result = Conversation{ID: v.conversation.UUID, MemberID: c.peer, CanSend: v.active && c.pair.open(), BlockedByViewer: v.blocked}
		return nil
	}
	err := s.answer(ctx, "dm-accept", requestID, key, false, project,
		func(c *call, r store.DmRequest) (uuid.UUID, error) {
			switch r.State {
			case stateWithdrawn:
				return uuid.Nil, errUnavailable
			case stateDeclined:
				return uuid.Nil, errAnswered
			case statePending:
				if _, err := c.accept(ctx, r, c.viewer, c.peer); err != nil {
					return uuid.Nil, err
				}
				if err := c.bump(ctx, c.tx, c.viewer, c.peer); err != nil {
					return uuid.Nil, err
				}
				if err := c.reload(ctx); err != nil {
					return uuid.Nil, err
				}
			}
			err := project(c)
			return result.ID, err
		})
	if err != nil {
		return Conversation{}, err
	}
	return result, nil
}

// Decline refuses a request. Recipient only. The sender's view and revision
// stay as they were.
func (s *Service) Decline(ctx context.Context, requestID, key string) error {
	return s.answer(ctx, "dm-decline", requestID, key, false, replayedAnswer,
		func(c *call, r store.DmRequest) (uuid.UUID, error) {
			switch r.State {
			case stateWithdrawn:
				return uuid.Nil, errUnavailable
			case stateAccepted:
				return uuid.Nil, errAnswered
			case statePending:
				if err := c.q.SetRequestState(ctx, c.tx, store.SetRequestStateParams{ID: r.ID, State: stateDeclined}); err != nil {
					return uuid.Nil, err
				}
				return r.ID, c.bump(ctx, c.tx, c.viewer)
			}
			return r.ID, nil
		})
}

// Withdraw takes back a request and pauses the sender's own direction. Sender
// only. It behaves the same whether the request waits or was declined.
func (s *Service) Withdraw(ctx context.Context, requestID, key string) error {
	return s.answer(ctx, "dm-withdraw", requestID, key, true, replayedAnswer,
		func(c *call, r store.DmRequest) (uuid.UUID, error) {
			changed := []uuid.UUID{c.viewer}
			switch r.State {
			case stateAccepted:
				return uuid.Nil, errAnswered
			case stateWithdrawn:
				return r.ID, nil
			case statePending:
				// A declined request already left the recipient's list.
				changed = append(changed, c.peer)
			}
			if err := c.withdraw(ctx, c.tx, r.ID, c.viewer, c.peer); err != nil {
				return uuid.Nil, err
			}
			return r.ID, c.bump(ctx, c.tx, changed...)
		})
}

func (s *Service) withdraw(ctx context.Context, tx pgx.Tx, request, sender, recipient uuid.UUID) error {
	if err := s.q.SetRequestState(ctx, tx, store.SetRequestStateParams{ID: request, State: stateWithdrawn}); err != nil {
		return err
	}
	return s.q.InsertPause(ctx, tx, store.InsertPauseParams{MemberID: sender, PausedForID: recipient, PausedAt: s.now()})
}
