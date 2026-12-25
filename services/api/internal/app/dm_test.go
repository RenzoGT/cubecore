package app_test

import (
	"strings"
	"testing"

	"github.com/google/uuid"
)

// The production wiring offers no way to write a message, and the existing
// block operation still closes stored contact in its own transaction.
func TestPrivateContactIsInactiveAndBlockClosesIt(t *testing.T) {
	tr := newTrio(t)
	e := tr.e
	for _, field := range []string{"messageContact", "startConversation", "messageRequests", "messageSettings", "conversations", "sendMessage"} {
		for _, kind := range []string{"query", "mutation"} {
			if r := tr.owner.gql(kind+" { "+field+" }", nil); !strings.Contains(r.Raw, "Cannot query field") {
				t.Fatalf("%s %s is served: %s", kind, field, r.Raw)
			}
		}
	}
	low, high := tr.ownerID, tr.fanID
	if low > high {
		low, high = high, low
	}
	e.exec("INSERT INTO dm_mailboxes (member_id) VALUES ($1), ($2)", low, high)
	e.exec("INSERT INTO dm_conversations VALUES (gen_random_uuid(), $1, $2, 'ACTIVE', 0)", low, high)
	e.exec("INSERT INTO dm_requests VALUES (gen_random_uuid(), $1, $2, $3, 'Synthetic', 'PENDING', now())", low, high, tr.ownerID)
	op := map[string]any{"id": tr.fanID, "op": uuid.NewString(), "blocked": true}
	expect(t, tr.owner.gql(blockMember, op), 200, "")
	expect(t, tr.owner.gql(blockMember, op), 200, "")
	if e.count("SELECT count(*) FROM dm_conversations WHERE state = 'ENDED'") != 1 ||
		e.count("SELECT count(*) FROM dm_requests WHERE state = 'WITHDRAWN'") != 1 ||
		e.count("SELECT count(*) FROM dm_contact_pauses WHERE member_id = $1 AND paused_for_id = $2", tr.ownerID, tr.fanID) != 1 {
		t.Fatal("the block did not close stored contact")
	}
	// Nobody is eligible, so nobody had a view that could change.
	if n := e.count("SELECT sum(revision)::int FROM dm_mailboxes"); n != 0 {
		t.Fatalf("revisions moved %d", n)
	}
	expect(t, tr.owner.gql(blockMember, map[string]any{"id": tr.fanID, "op": uuid.NewString(), "blocked": false}), 200, "")
	if e.count("SELECT count(*) FROM dm_conversations WHERE state = 'ENDED'") != 1 {
		t.Fatal("an unblock reopened the conversation")
	}
}
