package dm

import (
	"testing"

	"github.com/google/uuid"
)

func TestContactRulesFailClosedAndKeepTheirOrder(t *testing.T) {
	id := uuid.NullUUID{UUID: uuid.New(), Valid: true}
	base := func(change func(*pair)) pair {
		var p pair
		p.ViewerActive, p.PeerActive, p.PeerPolicy, p.standing = true, true, PolicyMembers, MayWriteDirectly
		change(&p)
		return p
	}
	mutual := func(p *pair) { p.ViewerFollows, p.PeerFollows = true, true }
	cases := map[string]struct {
		change func(*pair)
		want   Route
	}{
		"adults":                    {func(*pair) {}, RouteRequest},
		"mutual follows":            {mutual, RouteDirect},
		"one follow":                {func(p *pair) { p.ViewerFollows = true }, RouteRequest},
		"mutual, request only":      {func(p *pair) { mutual(p); p.standing = RequestOnly }, RouteRequest},
		"zero standing":             {func(p *pair) { mutual(p); p.standing = Denied }, RouteUnavailable},
		"denied conversation":       {func(p *pair) { p.standing = Denied; p.ConversationID, p.ConversationActive = id, true }, RouteUnavailable},
		"viewer suspended":          {func(p *pair) { p.ViewerActive = false }, RouteUnavailable},
		"peer missing or suspended": {func(p *pair) { p.PeerActive = false }, RouteUnavailable},
		"viewer blocks":             {func(p *pair) { p.ViewerBlocks = true }, RouteUnavailable},
		"peer blocks":               {func(p *pair) { p.PeerBlocks = true }, RouteUnavailable},
		"nobody":                    {func(p *pair) { mutual(p); p.PeerPolicy = PolicyNobody }, RouteUnavailable},
		"followers, stranger":       {func(p *pair) { p.PeerPolicy = PolicyFollowers }, RouteUnavailable},
		"followers, follower":       {func(p *pair) { p.PeerPolicy = PolicyFollowers; p.ViewerFollows = true }, RouteRequest},
		"paused":                    {func(p *pair) { mutual(p); p.ViewerPaused = true }, RouteUnavailable},
		"conversation under nobody": {func(p *pair) { p.PeerPolicy = PolicyNobody; p.ConversationID, p.ConversationActive = id, true }, RouteConversation},
		"ended conversation":        {func(p *pair) { p.ConversationID = id }, RouteRequest},
		"received while paused":     {func(p *pair) { p.ViewerPaused = true; p.RequestID, p.RequestWaiting = id, true }, RouteRequestReceived},
		"declined while paused":     {func(p *pair) { p.ViewerPaused = true; p.RequestID = id }, RouteDirect},
		"sent under nobody": {func(p *pair) {
			p.PeerPolicy = PolicyNobody
			p.RequestID, p.ViewerSent, p.RequestWaiting = id, true, true
		}, RouteRequestSent},
		"sent, then declined": {func(p *pair) { p.RequestID, p.ViewerSent = id, true }, RouteRequestSent},
	}
	for name, c := range cases {
		if got := base(c.change).contact().Route; got != c.want {
			t.Errorf("%s: route %s, want %s", name, got, c.want)
		}
	}
	if (pair{}).contact().Route != RouteUnavailable {
		t.Error("an unknown pair must be unavailable")
	}
}
