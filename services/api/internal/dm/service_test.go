package dm

import (
	"context"
	"errors"
	"math/rand/v2"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"github.com/RenzoGT/cubecore/services/api/internal/dm/store"
	"github.com/RenzoGT/cubecore/services/api/internal/platform/apperror"
	"github.com/RenzoGT/cubecore/services/api/internal/platform/database"
	"github.com/RenzoGT/cubecore/services/api/internal/social"
	"github.com/RenzoGT/cubecore/services/api/migrations"
)

// Members sort both ways, because locks and rows depend on ascending IDs.
var orders = [][]string{{"A", "B", "C", "D"}, {"D", "C", "B", "A"}}

func testNobodyMayContactWithoutPolicyOrLimits(t *testing.T, w *world) {
	w.follow("A", "B")
	w.follow("B", "A")
	closed := New(w.api, w.clock.now, nil, wide)
	for _, peer := range []string{w.id["B"].String(), w.id["U"].String(), w.id["A"].String(), uuid.NewString()} {
		c, err := closed.Contact(w.ctx["A"], peer)
		w.want("contact", err, "OK")
		equal(t, "contact without policy", c, Contact{Route: RouteUnavailable})
	}
	for _, route := range []Route{RouteRequest, RouteDirect} {
		_, err := w.start(closed, "A", "B", route, newKey())
		w.want("start without policy", err, "UNAVAILABLE")
	}
	equal(t, "stored contact", w.text("SELECT (SELECT count(*) FROM dm_requests) + (SELECT count(*) FROM dm_conversations) + (SELECT count(*) FROM dm_mailboxes)"), "0")

	for name, limits := range map[string]Limits{
		"none":     {},
		"contacts": {ContactWindow: time.Hour, SendsPerMinute: 1, ChecksPerMinute: 1},
		"window":   {Contacts: 1, SendsPerMinute: 1, ChecksPerMinute: 1},
		"sends":    {Contacts: 1, ContactWindow: time.Hour, ChecksPerMinute: 1},
		"checks":   {Contacts: 1, ContactWindow: time.Hour, SendsPerMinute: 1},
	} {
		s := New(w.api, w.clock.now, syntheticPolicy{}, limits)
		_, contact := s.Contact(w.ctx["A"], w.id["B"].String())
		_, start := w.start(s, "A", "B", RouteDirect, newKey())
		_, accept := s.Accept(w.ctx["A"], newKey(), newKey())
		_, policy := s.RequestPolicy(w.ctx["A"])
		for _, err := range []error{contact, start, accept, policy, s.Decline(w.ctx["A"], newKey(), newKey()), s.Withdraw(w.ctx["A"], newKey(), newKey()), s.SetRequestPolicy(w.ctx["A"], PolicyNobody)} {
			w.want("missing "+name, err, "RETRY_LATER")
		}
	}
}

func testEligibilityComesOnlyFromThePolicy(t *testing.T, w *world) {
	for _, peer := range []string{"P", "Q", "U"} {
		equal(t, "A to "+peer, w.route("A", peer), RouteUnavailable)
		equal(t, peer+" to A", w.route(peer, "A"), RouteUnavailable)
	}
	w.setRecord("P", "A", true)
	equal(t, "A to P", w.route("A", "P"), RouteRequest)
	equal(t, "B to P", w.route("B", "P"), RouteUnavailable)
	// Mutual follows never skip the request of a protected member.
	w.follow("A", "P")
	w.follow("P", "A")
	equal(t, "A to P with follows", w.route("A", "P"), RouteRequest)
	w.setRecord("P", "Q", true)
	equal(t, "one of two records", w.route("P", "Q"), RouteUnavailable)
	w.setRecord("Q", "P", true)
	equal(t, "both records", w.route("P", "Q"), RouteRequest)

	// Removing the record hides the request, moves both revisions and denies
	// the next command. Restoring it returns the same request.
	c, err := w.start(w.dm, "A", "P", RouteRequest, newKey())
	w.want("request", err, "OK")
	for _, on := range []bool{false, false, true, true} {
		was := w.pair("A", "P").open()
		before := w.revisions("A", "P", "B")
		w.setRecord("P", "A", on)
		moved := 0
		if was != on {
			moved = 1
		}
		equal(t, "revisions", minus(w.revisions("A", "P", "B"), before), []int{moved, moved, 0})
		if !on {
			_, err := w.dm.Accept(w.ctx["P"], c.RequestID.UUID.String(), newKey())
			w.want("accept without record", err, "UNAVAILABLE")
			w.want("withdraw without record", w.dm.Withdraw(w.ctx["A"], c.RequestID.UUID.String(), newKey()), "UNAVAILABLE")
		}
	}
	_, err = w.dm.Accept(w.ctx["P"], c.RequestID.UUID.String(), newKey())
	w.want("accept with record", err, "OK")
}

func testReviewedAccessAndPauseSequences(t *testing.T, w *world) {
	v := loadVectors(t)
	situations := map[string][]step{
		"WAITING":          {"A requests B"},
		"DECLINED":         {"A requests B", "B declines"},
		"WITHDRAWN":        {"A requests B", "A withdraws"},
		"WITHDRAWN_UNSEEN": {"A requests B", "A withdraws"},
		"ACCEPTED":         {"A requests B", "B accepts"},
		"B_BLOCKED_A":      {"A requests B", "B accepts", "B blocks A"},
		"B_UNBLOCKED_A":    {"A requests B", "B accepts", "B blocks A", "B unblocks A"},
	}
	for _, order := range orders {
		for _, r := range v.Access {
			steps, ok := situations[r[0]]
			if !ok {
				t.Fatalf("unknown situation %s", r[0])
			}
			w.reset(order...)
			w.must(steps...)
			peer := map[string]string{"A": "B", "B": "A"}[r[1]]
			p := w.pair(r[1], peer)
			equal(t, strings.Join(r[:2], " ")+" route", string(p.contact().Route), r[2])
			seen := "NONE"
			if p.viewerView().request.Valid {
				seen = "RECEIVED"
				if p.ViewerSent {
					seen = "SENT"
				}
			}
			equal(t, strings.Join(r[:2], " ")+" request", seen, r[3])
			// A third member finds no trace of the pair.
			equal(t, "C", w.route("C", "A"), RouteRequest)
			equal(t, "C revision", w.revisions("C"), []int{0})
		}
		for _, r := range v.Pauses {
			var steps []step
			var a, b Route
			r.scan(t, &steps, &a, &b)
			w.reset(order...)
			w.must(steps...)
			equal(t, strings.Join(steps, ", "), []Route{w.route("A", "B"), w.route("B", "A")}, []Route{a, b})
		}
	}
}

func testBlockMovesOnlyTheViewsItChanges(t *testing.T, w *world) {
	for _, order := range orders {
		for _, r := range loadVectors(t).BlockRevisions {
			var steps []step
			var a, b int
			var state string
			r.scan(t, &steps, &a, &b, &state)
			label := strings.Join(steps, ", ")
			w.reset(order...)
			w.must(steps[:len(steps)-1]...)
			before := w.revisions("A", "B")
			w.must(steps[len(steps)-1])
			equal(t, label, minus(w.revisions("A", "B"), before), []int{a, b})
			equal(t, label+" state", w.text("SELECT state FROM dm_requests"), state)
		}
		// Members who share nothing learn nothing and get no mailbox.
		w.reset(order...)
		w.must("A blocks B", "A unblocks B")
		equal(t, "mailboxes", w.text("SELECT count(*) FROM dm_mailboxes"), "0")
	}
}

// R4: a counterpart is judged by its own view, so one that declined must not
// learn that the sender was suspended.
func testStatusMovesOnlyTheViewsItChanges(t *testing.T, w *world) {
	for _, order := range orders {
		for _, r := range loadVectors(t).StatusRevisions {
			var steps []step
			var who string
			var suspend, restore []int
			r.scan(t, &steps, &who, &suspend, &restore)
			label := strings.Join(steps, ", ") + ", then " + who
			w.reset(order...)
			w.must(steps...)
			open := []view{w.pair("A", "B").viewerView(), w.pair("A", "B").peerView()}
			for _, change := range []struct {
				status string
				moved  []int
				views  []view
			}{{"suspended", suspend, make([]view, 2)}, {"active", restore, open}} {
				before := w.revisions("A", "B")
				w.setStatus(who, change.status)
				after := w.revisions("A", "B")
				equal(t, label+" "+change.status, minus(after, before), change.moved)
				p := w.pair("A", "B")
				equal(t, label+" views", []view{p.viewerView(), p.peerView()}, change.views)
				w.setStatus(who, change.status)
				equal(t, label+" repeated", w.revisions("A", "B"), after)
			}
		}
		// One change, three counterparts: declined, waiting and accepted.
		w.reset(order...)
		w.must("A requests B", "B declines", "A requests C", "A requests D")
		_, err := w.dm.Accept(w.ctx["D"], w.request["A"].String(), newKey())
		w.want("D accepts", err, "OK")
		for _, status := range []string{"suspended", "active"} {
			before := w.revisions("A", "B", "C", "D")
			w.setStatus("A", status)
			equal(t, "mixed "+status, minus(w.revisions("A", "B", "C", "D"), before), []int{1, 0, 1, 1})
		}
	}
}

// Over a long mixed history, a revision moves exactly when that member's own
// lists change, and by one.
func testRevisionMovesExactlyWithTheOwnView(t *testing.T, w *world) {
	names := []string{"A", "B", "C"}
	w.reset(names...)
	rng := rand.New(rand.NewPCG(20261225, 4))
	done := map[string]int{}
	state := func() ([]bool, []map[string]view) {
		active, lists := make([]bool, len(names)), make([]map[string]view, len(names))
		for i, viewer := range names {
			lists[i] = map[string]view{}
			for _, peer := range names {
				if peer == viewer {
					continue
				}
				p := w.pair(viewer, peer)
				active[i] = p.ViewerActive
				if v := p.viewerView(); v != (view{}) {
					lists[i][peer] = v
				}
			}
		}
		return active, lists
	}
	wasActive, was := state()
	weighted := strings.Fields("start start start start start accept accept decline decline decline withdraw withdraw block unblock unblock status restore restore restore restore")
	for range 400 {
		i := rng.IntN(len(names))
		who, peer := names[i], names[(i+1+rng.IntN(len(names)-1))%len(names)]
		before := w.revisions(names...)
		var err error
		action := weighted[rng.IntN(len(weighted))]
		request := w.text(`SELECT id FROM dm_requests WHERE $1 IN (member_low, member_high) AND $2 IN (member_low, member_high)
			ORDER BY (state IN ('PENDING', 'DECLINED')) DESC, id LIMIT 1`, w.id[who], w.id[peer])
		if request == "" {
			request = newKey()
		}
		switch action {
		case "start":
			route := w.route(who, peer)
			if route != RouteDirect {
				route = RouteRequest
			}
			_, err = w.start(w.dm, who, peer, route, newKey())
		case "accept":
			_, err = w.dm.Accept(w.ctx[who], request, newKey())
		case "decline":
			err = w.dm.Decline(w.ctx[who], request, newKey())
		case "withdraw":
			err = w.dm.Withdraw(w.ctx[who], request, newKey())
		case "block", "unblock":
			_, err = w.social.Block(w.ctx[who], w.id[peer].String(), action == "block", newKey())
		case "status":
			w.setStatus(who, "suspended")
		case "restore":
			w.setStatus(who, "active")
		}
		if err == nil {
			done[action]++
		} else if code := apperror.CodeOf(err); code == "RETRY_LATER" || code == apperror.Internal {
			t.Fatalf("%s: %v", action, err)
		}
		// The clock moves so that Block's own limit does not end the history.
		w.clock.advance(5 * time.Second)
		isActive, is := state()
		moved := minus(w.revisions(names...), before)
		for j, name := range names {
			changed := wasActive[j] != isActive[j] || len(was[j]) != len(is[j])
			for p, v := range is[j] {
				changed = changed || was[j][p] != v
			}
			// A member who never shared anything has no mailbox to move.
			shared := w.text("SELECT count(*) FROM dm_mailboxes WHERE member_id = $1", w.id[name]) == "1"
			want := 0
			if changed && shared {
				want = 1
			}
			if moved[j] != want {
				t.Fatalf("%s %s %s (%s): revision of %s moved %d, want %d", who, action, peer, codeOf(err), name, moved[j], want)
			}
		}
		wasActive, was = isActive, is
	}
	for _, action := range []string{"start", "accept", "decline", "withdraw", "block", "unblock", "status", "restore"} {
		if done[action] == 0 {
			t.Fatalf("the history never completed %s: %v", action, done)
		}
	}
}

// A refusal must look like silence to the sender in every answer.
func testDeclineStaysPrivate(t *testing.T, w *world) {
	observe := func(decline bool) []string {
		w.reset()
		key := newKey()
		first, err := w.start(w.dm, "A", "B", RouteRequest, key)
		w.want("request", err, "OK")
		id := first.RequestID.UUID.String()
		if decline {
			w.want("decline", w.dm.Decline(w.ctx["B"], id, newKey()), "OK")
		}
		var seen []string
		note := func(route Contact, err error) {
			seen = append(seen, codeOf(err)+" "+string(route.Route)+" "+map[bool]string{true: "same request"}[route.RequestID == first.RequestID])
		}
		note(w.dm.Contact(w.ctx["A"], w.id["B"].String()))
		note(w.start(w.dm, "A", "B", RouteRequest, key))
		note(w.start(w.dm, "A", "B", RouteRequest, newKey()))
		_, err = w.dm.Accept(w.ctx["A"], id, newKey())
		note(Contact{}, err)
		note(Contact{}, w.dm.Decline(w.ctx["A"], id, newKey()))
		seen = append(seen, w.text("SELECT revision FROM dm_mailboxes WHERE member_id = $1", w.id["A"]))
		note(Contact{}, w.dm.Withdraw(w.ctx["A"], id, newKey()))
		note(w.dm.Contact(w.ctx["A"], w.id["B"].String()))
		seen = append(seen, w.text("SELECT revision FROM dm_mailboxes WHERE member_id = $1", w.id["A"]))
		return seen
	}
	equal(t, "what the sender observes", observe(true), observe(false))
}

func testRequestsBelongToTheirTwoMembers(t *testing.T, w *world) {
	w.must("A requests B")
	id := w.request["A"].String()
	for _, request := range []string{id, uuid.NewString()} {
		_, err := w.dm.Accept(w.ctx["C"], request, newKey())
		w.want("foreign accept", err, "UNAVAILABLE")
		w.want("foreign decline", w.dm.Decline(w.ctx["C"], request, newKey()), "UNAVAILABLE")
		w.want("foreign withdraw", w.dm.Withdraw(w.ctx["C"], request, newKey()), "UNAVAILABLE")
	}
	_, err := w.dm.Accept(w.ctx["A"], id, newKey())
	w.want("own accept", err, "UNAVAILABLE")
	w.want("own decline", w.dm.Decline(w.ctx["A"], id, newKey()), "UNAVAILABLE")
	w.want("recipient withdraw", w.dm.Withdraw(w.ctx["B"], id, newKey()), "UNAVAILABLE")
	equal(t, "state", w.text("SELECT state FROM dm_requests"), "PENDING")

	for name, end := range map[string]string{
		"revoked session": "UPDATE session_families SET revoked_at = now() WHERE member_id = $1",
		"suspended":       "UPDATE members SET status = 'suspended' WHERE id = $1",
	} {
		w.reset()
		w.must("A requests B")
		id := w.request["A"].String()
		w.exec(end, w.id["B"])
		_, accept := w.dm.Accept(w.ctx["B"], id, newKey())
		_, contact := w.dm.Contact(w.ctx["B"], w.id["A"].String())
		for _, err := range []error{accept, contact, w.dm.Decline(w.ctx["B"], uuid.NewString(), newKey()), w.dm.SetRequestPolicy(w.ctx["B"], PolicyNobody)} {
			w.want(name, err, "UNAUTHENTICATED")
		}
	}
	_, err = w.dm.Contact(context.Background(), w.id["A"].String())
	w.want("no principal", err, "UNAUTHENTICATED")
}

func testInputIsRejectedBeforeAnyWrite(t *testing.T, w *world) {
	b := w.id["B"].String()
	for reason, call := range map[string]func() error{
		"INVALID_ID": func() error {
			_, err := w.dm.Start(w.ctx["A"], strings.ToUpper("abcdef00-0000-4000-8000-000000000001"), "x", RouteRequest, newKey())
			return err
		},
		"INVALID_ROUTE":  func() error { _, err := w.start(w.dm, "A", "B", RouteConversation, newKey()); return err },
		"SELF_CONTACT":   func() error { _, err := w.start(w.dm, "A", "A", RouteRequest, newKey()); return err },
		"INVALID_POLICY": func() error { return w.dm.SetRequestPolicy(w.ctx["A"], "EVERYONE") },
	} {
		w.want(reason, call(), "INVALID_INPUT / "+reason)
	}
	for _, text := range []string{"", " \n ", strings.Repeat("ã", 301), "a\x00b", "a\tb", "\xff"} {
		_, err := w.dm.Start(w.ctx["A"], b, text, RouteRequest, newKey())
		w.want("text", err, "INVALID_INPUT / INVALID_TEXT")
	}
	equal(t, "writes", w.text("SELECT (SELECT count(*) FROM dm_budget_events) + (SELECT count(*) FROM social_receipts)"), "0")
	_, err := w.dm.Start(w.ctx["A"], b, "  "+strings.Repeat("ã", 299)+"\n\n", RouteRequest, newKey())
	w.want("trimmed text", err, "OK")
	equal(t, "length", w.text("SELECT char_length(body) FROM dm_requests"), "299")
}

func testPreferenceGovernsNewContactOnly(t *testing.T, w *world) {
	policy, err := w.dm.RequestPolicy(w.ctx["B"])
	w.want("read", err, "OK")
	equal(t, "default", policy, PolicyMembers)
	w.must("B sets MEMBERS")
	equal(t, "no change, no mailbox", w.text("SELECT count(*) FROM dm_mailboxes"), "0")

	w.must("A requests B")
	for _, stricter := range []string{PolicyFollowers, PolicyNobody} {
		before := w.revisions("A", "B")
		w.must("B sets "+stricter, "B sets "+stricter)
		equal(t, "revisions", minus(w.revisions("A", "B"), before), []int{0, 1})
		equal(t, "sender", w.route("A", "B"), RouteRequestSent)
		equal(t, "recipient", w.route("B", "A"), RouteRequestReceived)
		equal(t, "someone new", w.route("C", "B"), RouteUnavailable)
	}
	policy, _ = w.dm.RequestPolicy(w.ctx["B"])
	equal(t, "stored", policy, PolicyNobody)
	w.must("B accepts")
	equal(t, "open conversation", w.route("A", "B"), RouteConversation)
	w.must("B sets FOLLOWERS")
	w.follow("C", "B")
	equal(t, "follower", w.route("C", "B"), RouteRequest)
}

func testRepeatedOperationsAnswerFromCurrentAccess(t *testing.T, w *world) {
	counts := func() string {
		return w.text(`SELECT concat_ws(' ', (SELECT count(*) FROM dm_requests), (SELECT count(*) FROM dm_messages),
			(SELECT count(*) FROM dm_budget_events), (SELECT count(*) FROM social_receipts), (SELECT sum(revision) FROM dm_mailboxes))`)
	}
	key := newKey()
	c, err := w.start(w.dm, "A", "B", RouteRequest, key)
	w.want("start", err, "OK")
	id, before := c.RequestID.UUID.String(), counts()
	again, err := w.start(w.dm, "A", "B", RouteRequest, key)
	w.want("repeat", err, "OK")
	equal(t, "same contact", again, c)
	_, err = w.dm.Start(w.ctx["A"], w.id["B"].String(), "Another text", RouteRequest, key)
	w.want("other text", err, "IDEMPOTENCY_CONFLICT")
	_, err = w.start(w.dm, "A", "C", RouteRequest, key)
	w.want("other member", err, "IDEMPOTENCY_CONFLICT")
	equal(t, "writes", counts(), before)

	accept := newKey()
	opened, err := w.dm.Accept(w.ctx["B"], id, accept)
	w.want("accept", err, "OK")
	if !opened.CanSend || opened.BlockedByViewer || opened.MemberID != w.id["A"] {
		t.Fatalf("opened %+v", opened)
	}
	equal(t, "text keeps its ID and position", w.text("SELECT id || ' ' || position FROM dm_messages"), id+" 1")
	equal(t, "both sides read it", w.text("SELECT string_agg(last_read_position::text, ',') FROM dm_participants"), "1,1")
	before = counts()
	again, err = w.start(w.dm, "A", "B", RouteRequest, key)
	w.want("start after acceptance", err, "OK")
	equal(t, "route after acceptance", again.Route, RouteConversation)
	replayed, err := w.dm.Accept(w.ctx["B"], id, accept)
	w.want("accept repeat", err, "OK")
	equal(t, "conversation", replayed, opened)
	equal(t, "writes", counts(), before)

	// The member's own block keeps closed history. The other side loses it.
	w.must("B blocks A")
	closed, err := w.dm.Accept(w.ctx["B"], id, accept)
	w.want("accept repeat after own block", err, "OK")
	equal(t, "closed history", closed, Conversation{ID: opened.ID, MemberID: w.id["A"], BlockedByViewer: true})
	_, err = w.start(w.dm, "A", "B", RouteRequest, key)
	w.want("start repeat after a block", err, "UNAVAILABLE")

	w.reset()
	w.must("A requests B")
	id = w.request["A"].String()
	decline, withdraw := newKey(), newKey()
	for range 2 {
		w.want("decline", w.dm.Decline(w.ctx["B"], id, decline), "OK")
	}
	for range 2 {
		w.want("withdraw", w.dm.Withdraw(w.ctx["A"], id, withdraw), "OK")
	}
	w.want("decline repeat after withdrawal", w.dm.Decline(w.ctx["B"], id, decline), "OK")
	w.want("new decline after withdrawal", w.dm.Decline(w.ctx["B"], id, newKey()), "UNAVAILABLE")
	w.must("B blocks A")
	w.want("decline repeat after a block", w.dm.Decline(w.ctx["B"], id, decline), "UNAVAILABLE")
	w.want("withdraw repeat after a block", w.dm.Withdraw(w.ctx["A"], id, withdraw), "UNAVAILABLE")

	// A failed operation stores no receipt, so its ID may be tried again.
	w.reset()
	key = newKey()
	_, err = w.start(w.dm, "A", "B", RouteDirect, key)
	w.want("changed route", err, "CONFLICT / ROUTE_CHANGED")
	_, err = w.start(w.dm, "A", "B", RouteRequest, key)
	w.want("same ID again", err, "OK")
}

func testDirectStartAndReopening(t *testing.T, w *world) {
	w.follow("A", "B")
	w.follow("B", "A")
	w.must("A writes to B")
	conversation := w.text("SELECT id FROM dm_conversations")
	equal(t, "unread for B", w.text("SELECT last_read_position FROM dm_participants WHERE member_id = $1", w.id["B"]), "0")
	w.must("B blocks A", "B unblocks A")
	equal(t, "follows are gone", w.route("A", "B"), RouteRequest)
	w.must("A requests B", "B declines", "B writes to A")
	equal(t, "one conversation, reopened", w.text("SELECT string_agg(id || state || last_position, ',') FROM dm_conversations"), conversation+"ACTIVE3")
	equal(t, "senders in order", w.text("SELECT string_agg(CASE sender_id WHEN $1 THEN 'A' ELSE 'B' END, '' ORDER BY position) FROM dm_messages", w.id["A"]), "AAB")
	equal(t, "request", w.text("SELECT state FROM dm_requests"), "ACCEPTED")
}

func testLimitsAreSeparateAndRefusalsCostOneCheck(t *testing.T, w *world) {
	spent := func(who string) string {
		return w.text(`SELECT concat_ws(' ', count(*) FILTER (WHERE budget = 'CONTACT'), count(*) FILTER (WHERE budget = 'SEND'),
			count(*) FILTER (WHERE budget = 'CHECK')) FROM dm_budget_events WHERE member_id = $1`, w.id[who])
	}
	w.must("A requests B", "A requests C")
	equal(t, "requests", spent("A"), "2 0 0")
	_, err := w.start(w.dm, "A", "D", RouteRequest, newKey())
	w.want("third request", err, "RATE_LIMITED")
	if e, _ := apperror.As(err); e.RetryAfter != 24*time.Hour {
		t.Fatalf("retry after %s", e.RetryAfter)
	}
	equal(t, "refusal", spent("A"), "2 0 1")
	equal(t, "nothing for D", w.text("SELECT count(*) FROM dm_mailboxes WHERE member_id = $1", w.id["D"]), "0")
	_, err = w.start(w.dm, "A", "U", RouteRequest, newKey())
	w.want("ineligible", err, "UNAVAILABLE")
	_, err = w.start(w.dm, "A", "B", RouteRequest, newKey())
	w.want("changed route", err, "CONFLICT / ROUTE_CHANGED")
	equal(t, "three refusals", spent("A"), "2 0 3")

	// Without checks every member gives the same answer, and it costs nothing.
	for _, peer := range []string{w.id["B"].String(), w.id["U"].String(), w.id["D"].String(), uuid.NewString()} {
		_, err := w.dm.Contact(w.ctx["A"], peer)
		w.want("contact without checks", err, "RATE_LIMITED")
		_, err = w.dm.Start(w.ctx["A"], peer, "x", RouteRequest, newKey())
		w.want("start without checks", err, "RATE_LIMITED")
	}
	equal(t, "still three", spent("A"), "2 0 3")

	// Answers are free, and declining opens a direct text without a contact.
	w.request["A"] = uuid.MustParse(w.text("SELECT id FROM dm_requests WHERE $1 IN (member_low, member_high)", w.id["B"]))
	w.must("B declines", "B writes to A")
	equal(t, "writing after declining", spent("B"), "0 1 0")
	w.reset()
	w.must("A requests B", "A withdraws")
	equal(t, "withdrawal returns nothing", spent("A"), "1 0 0")

	// Direct first texts are contacts too. A spent send budget refuses them.
	for _, peer := range []string{"B", "C", "D"} {
		w.follow("A", peer)
		w.follow(peer, "A")
	}
	w.must("A writes to C")
	equal(t, "direct", spent("A"), "2 1 0")
	w.clock.advance(24 * time.Hour)
	w.must("A writes to D")
	equal(t, "expired events are removed", spent("A"), "1 1 0")
	_, err = w.dm.Contact(w.ctx["A"], w.id["B"].String())
	w.want("lookup", err, "OK")
	equal(t, "lookup costs a check", spent("A"), "1 1 1")

	w.reset()
	for _, from := range []string{"B", "C", "D"} {
		w.must(from + " requests A")
		w.want("decline", w.dm.Decline(w.ctx["A"], w.request[from].String(), newKey()), "OK")
	}
	w.must("A writes to B", "A writes to C")
	_, err = w.start(w.dm, "A", "D", RouteDirect, newKey())
	w.want("third send", err, "RATE_LIMITED")
	equal(t, "sends", spent("A"), "0 2 1")
}

// failingPolicy records each question and never answers one.
type failingPolicy struct{ calls int }

func (p *failingPolicy) Standings(context.Context, store.DBTX, uuid.UUID, []uuid.UUID) (map[uuid.UUID]Standing, error) {
	p.calls++
	return nil, errors.New("synthetic policy failure")
}

// A spent check budget answers a new start before the contact is looked at,
// so the policy is never asked. A repeat is recognized before any budget.
func testSpentChecksAnswerBeforeThePolicy(t *testing.T, w *world) {
	policy := &failingPolicy{}
	failing := New(w.api, w.clock.now, policy, few)
	stored := func() string {
		return w.text(`SELECT concat_ws(' ', (SELECT count(*) FROM dm_requests), (SELECT count(*) FROM dm_budget_events),
			(SELECT count(*) FROM social_receipts), (SELECT sum(revision) FROM dm_mailboxes))`)
	}
	key := newKey()
	first, err := w.start(w.dm, "A", "B", RouteRequest, key)
	w.want("start", err, "OK")

	// With checks left the policy is asked once, and its failure closes contact.
	before := stored()
	_, err = w.start(failing, "A", "C", RouteRequest, newKey())
	w.want("start without an answer", err, "RETRY_LATER")
	equal(t, "questions", policy.calls, 1)
	equal(t, "stored after a failure", stored(), before)

	for range few.ChecksPerMinute {
		_, err := w.dm.Contact(w.ctx["A"], w.id["C"].String())
		w.want("lookup", err, "OK")
	}
	before, policy.calls = stored(), 0
	_, err = failing.Contact(w.ctx["A"], w.id["C"].String())
	w.want("lookup without checks", err, "RATE_LIMITED")
	for _, peer := range []string{"B", "C", "U"} {
		for _, route := range []Route{RouteRequest, RouteDirect} {
			_, err := w.start(failing, "A", peer, route, newKey())
			w.want("start without checks", err, "RATE_LIMITED")
		}
	}
	_, err = w.start(failing, "A", "C", RouteRequest, key)
	w.want("reused ID", err, "IDEMPOTENCY_CONFLICT")
	equal(t, "questions without checks", policy.calls, 0)

	// The repeat still answers from current access and costs nothing.
	again, err := w.start(w.dm, "A", "B", RouteRequest, key)
	w.want("repeat without checks", err, "OK")
	equal(t, "repeat", again, first)
	w.must("B blocks A")
	_, err = w.start(w.dm, "A", "B", RouteRequest, key)
	w.want("repeat after a block", err, "UNAVAILABLE")
	equal(t, "checks", w.text("SELECT count(*) FROM dm_budget_events WHERE budget = 'CHECK'"), "3")
	equal(t, "stored without checks", strings.Fields(stored())[:2], strings.Fields(before)[:2])

	// The next window opens again.
	w.clock.advance(time.Minute)
	_, err = w.start(w.dm, "A", "C", RouteRequest, newKey())
	w.want("start in the next window", err, "OK")
}

func testBlockAndItsStepCommitTogether(t *testing.T, w *world) {
	w.must("A requests B")
	failing := social.New(w.api, []byte("synthetic"), w.clock.now, nil, nil, social.WithBlockStep(
		func(ctx context.Context, tx pgx.Tx, actor, target uuid.UUID, blocked bool, apply func() error) error {
			if err := w.dm.BlockStep(ctx, tx, actor, target, blocked, apply); err != nil {
				return err
			}
			return errors.New("synthetic failure")
		}))
	before := w.revisions("A", "B")
	_, err := failing.Block(w.ctx["B"], w.id["A"].String(), true, newKey())
	w.want("failed block", err, "RETRY_LATER")
	equal(t, "block", w.text("SELECT count(*) FROM social_blocks"), "0")
	equal(t, "request", w.text("SELECT state FROM dm_requests"), "PENDING")
	equal(t, "revisions", w.revisions("A", "B"), before)

	// The production wiring denies everyone, and its block still closes state.
	inactive := New(w.api, w.clock.now, nil, Limits{})
	posts := social.New(w.api, []byte("synthetic"), w.clock.now, nil, nil, social.WithBlockStep(inactive.BlockStep))
	key := newKey()
	for range 2 {
		_, err = posts.Block(w.ctx["A"], w.id["B"].String(), true, key)
		w.want("inactive block", err, "OK")
	}
	equal(t, "withdrawn", w.text("SELECT state FROM dm_requests"), "WITHDRAWN")
	equal(t, "pause", w.text("SELECT string_agg(member_id::text, ',') FROM dm_contact_pauses"), w.id["A"].String())

	_, err = w.social.Block(w.ctx["A"], w.id["A"].String(), true, newKey())
	w.want("self", err, "INVALID_INPUT / SELF_BLOCK")
	_, err = w.social.Block(w.ctx["A"], uuid.NewString(), true, newKey())
	w.want("unknown", err, "UNAVAILABLE")
}

func testStorageRefusesWhatNoCommandMayWrite(t *testing.T, w *world) {
	w.must("A requests B", "B accepts", "A blocks B", "A unblocks B", "A requests B")
	conversation := w.text("SELECT id FROM dm_conversations")
	request := "INSERT INTO dm_requests (id, member_low, member_high, sender_id, body, state, sent_at) VALUES (gen_random_uuid(), $1, $2, $3, 'x', 'PENDING', now())"
	a, b, c := w.id["A"], w.id["B"], w.id["C"]
	for name, refused := range map[string]struct {
		code, sql string
		args      []any
	}{
		"second outstanding request": {"23505", request, []any{a, b, b}},
		"unordered pair":             {"23514", request, []any{b, a, a}},
		"foreign sender":             {"23514", request, []any{a, b, c}},
		"second conversation":        {"23505", "INSERT INTO dm_conversations VALUES (gen_random_uuid(), $1, $2, 'ACTIVE', 0)", []any{a, b}},
		"third participant":          {"23514", "INSERT INTO dm_participants VALUES ($1, $2, $3, $4, 0, now())", []any{conversation, a, b, c}},
		"third sender":               {"23503", "INSERT INTO dm_messages VALUES ($1, 9, gen_random_uuid(), $2, 'x', now())", []any{conversation, c}},
		"reused position":            {"23505", "INSERT INTO dm_messages VALUES ($1, 1, gen_random_uuid(), $2, 'x', now())", []any{conversation, a}},
		"pause for oneself":          {"23514", "INSERT INTO dm_contact_pauses VALUES ($1, $1, now())", []any{a}},
		// Deletion has no approved rule, so it fails instead of erasing the
		// other member's history.
		"member deletion": {"23503", "DELETE FROM members WHERE id = $1", []any{a}},
	} {
		_, err := w.admin.Exec(context.Background(), refused.sql, refused.args...)
		var pgErr *pgconn.PgError
		if !errors.As(err, &pgErr) || pgErr.Code != refused.code {
			t.Errorf("%s: %v, want SQLSTATE %s", name, err, refused.code)
		}
	}
	for _, sql := range []string{
		"SELECT body FROM dm_messages", "UPDATE dm_messages SET body = 'x'", "DELETE FROM dm_requests",
		"UPDATE dm_requests SET body = 'x'", "DELETE FROM dm_conversations", "TRUNCATE dm_mailboxes",
	} {
		var pgErr *pgconn.PgError
		if _, err := w.api.Exec(context.Background(), sql); !errors.As(err, &pgErr) || pgErr.Code != "42501" {
			t.Errorf("API role: %s: %v, want permission denied", sql, err)
		}
	}
}

// The rollback removes this slice's rows and nothing else.
func testRollbackDropsOnlyPrivateContact(t *testing.T, w *world) {
	w.must("A requests B", "B accepts", "A requests C", "D blocks A")
	kept := func() string {
		return w.text(`SELECT concat_ws(' ', (SELECT count(*) FROM members), (SELECT count(*) FROM social_blocks),
			(SELECT string_agg(operation, ',') FROM social_receipts))`)
	}
	ctx := context.Background()
	m, err := database.OpenMigrator(ctx, w.url, migrations.FS, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer m.Close()
	if _, err := m.Down(ctx); err != nil {
		t.Fatal(err)
	}
	equal(t, "kept", kept(), "7 1 block")
	equal(t, "tables left", w.text("SELECT count(*) FROM pg_class WHERE relname LIKE 'dm\\_%'"), "0")
	if _, err := m.Up(ctx); err != nil {
		t.Fatal(err)
	}
	equal(t, "kept after Up", kept(), "7 1 block")
	equal(t, "rows after Up", w.text("SELECT (SELECT count(*) FROM dm_requests) + (SELECT count(*) FROM dm_messages) + (SELECT count(*) FROM dm_mailboxes)"), "0")
}
