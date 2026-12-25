package dm

import (
	"context"

	"github.com/google/uuid"

	"github.com/RenzoGT/cubecore/services/api/internal/dm/store"
)

// Standing is what an approved policy says about contact between two members.
type Standing uint8

// Standings. The zero value denies, so a missing answer closes contact.
const (
	Denied Standing = iota
	// RequestOnly admits contact, and the first text always goes as a request.
	RequestOnly
	// MayWriteDirectly also lets members who follow each other skip the request.
	MayWriteDirectly
)

// Eligibility is the port to a policy that nobody has approved yet. No
// production adapter exists and a nil port denies everyone. An adapter must
// give a pair the same answer from both sides, and must read through db so
// that a change made earlier in the same transaction is visible. A peer
// missing from the result is denied.
type Eligibility interface {
	Standings(ctx context.Context, db store.DBTX, member uuid.UUID, peers []uuid.UUID) (map[uuid.UUID]Standing, error)
}

// Route tells a member where a text for another member would go now.
type Route string

// Routes.
const (
	RouteUnavailable     Route = "UNAVAILABLE"
	RouteRequest         Route = "REQUEST"
	RouteDirect          Route = "DIRECT"
	RouteRequestSent     Route = "REQUEST_SENT"
	RouteRequestReceived Route = "REQUEST_RECEIVED"
	RouteConversation    Route = "CONVERSATION"
)

// Who may start contact with a member. MEMBERS is the default.
const (
	PolicyMembers   = "MEMBERS"
	PolicyFollowers = "FOLLOWERS"
	PolicyNobody    = "NOBODY"
)

// Contact is the viewer's current route to another member.
type Contact struct {
	Route          Route
	ConversationID uuid.NullUUID
	RequestID      uuid.NullUUID
}

// pair is one member, the viewer, and one counterpart at one moment.
type pair struct {
	store.ReadPairsRow
	standing Standing
}

func (p pair) eligible() bool {
	return p.ViewerActive && p.PeerActive && p.standing != Denied
}

// open reports whether contact is possible at all. It is the same from both sides.
func (p pair) open() bool { return p.eligible() && !p.ViewerBlocks && !p.PeerBlocks }

// declined reports that the viewer refused the peer's request, which stands.
func (p pair) declined() bool {
	return p.RequestID.Valid && !p.ViewerSent && !p.RequestWaiting
}

// contact applies the contact rules in their documented order.
func (p pair) contact() Contact {
	switch {
	case !p.open():
		return Contact{Route: RouteUnavailable}
	case p.ConversationActive:
		return Contact{Route: RouteConversation, ConversationID: p.ConversationID}
	case p.RequestID.Valid && p.ViewerSent:
		// One answer, whether the request waits or was declined.
		return Contact{Route: RouteRequestSent, RequestID: p.RequestID}
	case p.RequestID.Valid && p.RequestWaiting:
		return Contact{Route: RouteRequestReceived, RequestID: p.RequestID}
	case p.declined():
		// The member who declined may write, because the other side asked.
		return Contact{Route: RouteDirect}
	case p.ViewerPaused,
		p.PeerPolicy == PolicyNobody,
		p.PeerPolicy == PolicyFollowers && !p.ViewerFollows:
		return Contact{Route: RouteUnavailable}
	case p.standing == MayWriteDirectly && p.ViewerFollows && p.PeerFollows:
		return Contact{Route: RouteDirect}
	}
	return Contact{Route: RouteRequest}
}

// view is what one side finds of the pair in its own lists. A mailbox
// revision moves only when that member's view changes, so a hidden action
// such as a refusal never reaches the other side.
type view struct {
	request         uuid.NullUUID
	conversation    uuid.NullUUID
	active, blocked bool
}

func (p pair) viewerView() view {
	return p.view(p.ViewerSent, p.ViewerBlocks, p.PeerBlocks)
}

func (p pair) peerView() view {
	return p.view(!p.ViewerSent, p.PeerBlocks, p.ViewerBlocks)
}

// view takes the side's own facts: whether it sent the request, blocked the
// other member or was blocked. A member's own block keeps the history.
func (p pair) view(sent, blocks, blocked bool) view {
	var v view
	if !p.eligible() || blocked {
		return v
	}
	if !blocks && p.RequestID.Valid && (sent || p.RequestWaiting) {
		v.request = p.RequestID
	}
	if p.ConversationID.Valid {
		v.conversation, v.active, v.blocked = p.ConversationID, p.ConversationActive, blocks
	}
	return v
}
