package app_test

import (
	"context"
	"os"
	"strings"
	"testing"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/RenzoGT/cubecore/services/api/internal/platform/database"
	"github.com/RenzoGT/cubecore/services/api/migrations"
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

// Learn progress and private contact share members, sessions and the API role.
// Neither may wait for, reuse or remove what belongs to the other.
func TestLearnProgressAndPrivateContactStayApart(t *testing.T) {
	e, _, paths, api := progressEnv(t)
	ctx := context.Background()
	grants, err := os.ReadFile("../../docs/dm-contact-grants.sql")
	if err != nil {
		t.Fatal(err)
	}
	e.exec(strings.NewReplacer(`:"schema"`, "public", `\set ON_ERROR_STOP on`, "",
		`:"api"`, pgx.Identifier{api.Config().ConnConfig.User}.Sanitize()).Replace(string(grants)))
	a, b := e.signup(adaUser, "Ana_Cubes"), e.signup(graceUser, "Bia_Cubes")
	low, high := a.memberID(t), b.memberID(t)
	if low > high {
		low, high = high, low
	}

	// The pair lock of a block or request is held while a first progress row
	// checks its key to the same member.
	blocker := withProgressBlocker(t, e)
	if _, err := blocker.Exec(ctx, "SELECT FROM members WHERE id IN ($1, $2) ORDER BY id FOR NO KEY UPDATE", low, high); err != nil {
		t.Fatal(err)
	}
	if _, err := blocker.Exec(ctx, "SET LOCAL idle_in_transaction_session_timeout = '15s'"); err != nil {
		t.Fatal(err)
	}
	operation := uuid.NewString()
	done := doneInput(operation, paths[0], 0, 0, true)
	wantJSON(t, a.gql(doneWrite, done), `"appliedRevision":1`)
	if err := blocker.Commit(ctx); err != nil {
		t.Fatal(err)
	}

	// The same UUID is a separate operation for each owner.
	e.exec("INSERT INTO dm_mailboxes (member_id) VALUES ($1), ($2)", low, high)
	e.exec("INSERT INTO dm_conversations VALUES (gen_random_uuid(), $1, $2, 'ACTIVE', 0)", low, high)
	block := map[string]any{"id": b.memberID(t), "op": operation, "blocked": true}
	expect(t, a.gql(blockMember, block), 200, "")
	expect(t, a.gql(blockMember, block), 200, "")
	wantJSON(t, a.gql(doneWrite, done), `"appliedRevision":1`, `"revision":1`)
	kept := func(when string) {
		t.Helper()
		for query, want := range map[string]int{
			"SELECT count(*) FROM learn_receipts": 1, "SELECT revision FROM learn_path_progress": 1,
			"SELECT count(*) FROM learn_steps_done": 1, "SELECT count(*) FROM social_blocks": 1,
			"SELECT count(*) FROM social_receipts WHERE operation = 'block'": 1,
		} {
			if got := e.count(query); got != want {
				t.Fatalf("%s: %s = %d, want %d", when, query, got, want)
			}
		}
	}
	kept("after the block")
	if e.count("SELECT count(*) FROM dm_conversations WHERE state = 'ENDED'") != 1 {
		t.Fatal("the block did not end the conversation")
	}

	m, err := database.OpenMigrator(ctx, e.dbURL, migrations.FS, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer m.Close()
	if _, err := m.Down(ctx); err != nil {
		t.Fatal(err)
	}
	kept("after Down")
	if applied, err := m.Up(ctx); err != nil || len(applied) != 1 {
		t.Fatalf("Up again: %v, %v", applied, err)
	}
	kept("after Up")
}
