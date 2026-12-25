package dm

import (
	"context"
	"math/rand/v2"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/RenzoGT/cubecore/services/api/internal/relationships"
)

// heldDB stops each transaction right before its commit, with every lock held.
type heldDB struct {
	*pgxpool.Pool
	ready, release chan struct{}
}

type heldTx struct {
	pgx.Tx
	db heldDB
}

func (d heldDB) BeginTx(ctx context.Context, opts pgx.TxOptions) (pgx.Tx, error) {
	tx, err := d.Pool.BeginTx(ctx, opts)
	return heldTx{tx, d}, err
}

func (t heldTx) Commit(ctx context.Context) error {
	t.db.ready <- struct{}{}
	<-t.db.release
	return t.Tx.Commit(ctx)
}

// race holds first before its commit until PostgreSQL reports that second
// waits for a lock. Without an observed wait the case fails.
func (w *world) race(first func(heldDB) error, second func() error) (error, error) {
	w.Helper()
	held := heldDB{w.api, make(chan struct{}, 1), make(chan struct{})}
	one, two := make(chan error, 1), make(chan error, 1)
	go func() { one <- first(held) }()
	select {
	case <-held.ready:
	case err := <-one:
		w.Fatalf("the first transaction ended before its commit: %v", err)
	}
	go func() { two <- second() }()
	waiting := false
	for deadline := time.Now().Add(10 * time.Second); !waiting && time.Now().Before(deadline); time.Sleep(2 * time.Millisecond) {
		waiting = w.text("SELECT count(*) FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock'") != "0"
	}
	close(held.release)
	errOne, errTwo := <-one, <-two
	if !waiting {
		w.Fatal("the second transaction never waited")
	}
	return errOne, errTwo
}

func (w *world) raceSteps(first, second step) (error, error) {
	w.Helper()
	return w.race(
		func(db heldDB) error {
			contacts, posts := w.services(db, wide)
			return w.run(contacts, posts, first)
		},
		func() error { return w.run(w.dm, w.social, second) })
}

func testReviewedRacesFollowCommitOrder(t *testing.T, w *world) {
	for _, order := range orders {
		for _, r := range loadVectors(t).Races {
			label := r[0] + " | " + r[1]
			w.reset(order...)
			if !strings.Contains(label, "requests") {
				w.must("A requests B")
			}
			first, second := w.raceSteps(r[0], r[1])
			w.want(label+", first", first, "OK")
			w.want(label+", second", second, r[2])
			equal(t, label+", route for A", string(w.route("A", "B")), r[3])
		}
	}
}

func testMutualBlocksSerialize(t *testing.T, w *world) {
	for _, order := range orders {
		w.reset(order...)
		w.must("A requests B", "B accepts")
		first, second := w.raceSteps("A blocks B", "B blocks A")
		w.want("first", first, "OK")
		w.want("second", second, "OK")
		equal(t, "blocks", w.text("SELECT count(*) FROM social_blocks"), "2")
		equal(t, "conversation", w.text("SELECT state FROM dm_conversations"), "ENDED")
		equal(t, "views", []view{w.pair("A", "B").viewerView(), w.pair("A", "B").peerView()}, make([]view, 2))
	}
}

// Two members return at the same time. Each change alone still sees the other
// suspended, so without a shared lock the later commit would restore a list
// whose revision had already been read.
func testConcurrentStatusChangesLeaveNoStaleRevision(t *testing.T, w *world) {
	for _, order := range orders {
		w.reset(order...)
		w.must("A requests B")
		w.setStatus("A", "suspended")
		w.setStatus("B", "suspended")
		before := w.revisions("A", "B")
		change := func(db interface {
			BeginTx(context.Context, pgx.TxOptions) (pgx.Tx, error)
		}, who string) error {
			ctx := context.Background()
			return pgx.BeginTxFunc(ctx, db, pgx.TxOptions{}, func(tx pgx.Tx) error { return w.statusIn(ctx, tx, who, "active") })
		}
		first, second := w.race(
			func(db heldDB) error { return change(db, "A") },
			func() error { return change(w.api, "B") })
		w.want("first", first, "OK")
		w.want("second", second, "OK")
		equal(t, "A moves for itself and for B", minus(w.revisions("A", "B"), before), []int{2, 1})
		equal(t, "request", w.route("A", "B"), RouteRequestSent)
	}
}

// A new contact waits for a suspension or revocation and is then refused.
func testAccessChangesSerializeWithCommands(t *testing.T, w *world) {
	for _, order := range orders {
		w.reset(order...)
		w.must("A requests B")
		first, second := w.race(
			func(db heldDB) error {
				ctx := context.Background()
				return pgx.BeginTxFunc(ctx, db, pgx.TxOptions{}, func(tx pgx.Tx) error { return w.statusIn(ctx, tx, "A", "suspended") })
			},
			func() error { return w.run(w.dm, w.social, "B accepts") })
		w.want("suspension", first, "OK")
		w.want("accept", second, "UNAVAILABLE")
		equal(t, "conversations", w.text("SELECT count(*) FROM dm_conversations"), "0")
	}
}

func testDevicesShareBudgetsAndReceipts(t *testing.T, w *world) {
	one := single
	first, second := w.race(
		func(db heldDB) error {
			contacts, _ := w.services(db, one)
			_, err := w.start(contacts, "A", "B", RouteRequest, newKey())
			return err
		},
		func() error { _, err := w.start(w.dm, "A", "C", RouteRequest, newKey()); return err })
	w.want("first device", first, "OK")
	w.want("second device", second, "RATE_LIMITED")
	equal(t, "budgets", w.text("SELECT string_agg(budget, ',' ORDER BY budget) FROM dm_budget_events"), "CHECK,CONTACT")
	equal(t, "requests", w.text("SELECT count(*) FROM dm_requests"), "1")

	w.reset()
	key := newKey()
	results := make([]Contact, 8)
	var wg sync.WaitGroup
	for i := range results {
		wg.Go(func() {
			c, err := w.start(w.dm, "A", "B", RouteRequest, key)
			if err != nil {
				t.Errorf("copy %d: %v", i, err)
			}
			results[i] = c
		})
	}
	wg.Wait()
	for _, c := range results {
		equal(t, "copy", c, results[0])
	}
	equal(t, "one request, contact and receipt", w.text(`SELECT concat_ws(' ', (SELECT count(*) FROM dm_requests),
		(SELECT count(*) FROM dm_budget_events), (SELECT count(*) FROM social_receipts))`), "1 1 1")
}

func testSustainedContentionFindsNoDeadlock(t *testing.T, w *world) {
	names := []string{"A", "B", "C"}
	pairs := [][2]string{{"A", "B"}, {"B", "A"}, {"B", "C"}, {"C", "B"}, {"A", "C"}, {"C", "A"}}
	allowed := map[string]bool{"OK": true, "UNAVAILABLE": true, "UNAUTHENTICATED": true, "CONFLICT / ROUTE_CHANGED": true, "CONFLICT / REQUEST_ANSWERED": true, "RATE_LIMITED": true, "NOT_FOUND": true}
	var mu sync.Mutex
	seen := map[string]int{}
	note := func(action string, err error) {
		mu.Lock()
		defer mu.Unlock()
		seen[action+" "+codeOf(err)]++
		if !allowed[codeOf(err)] {
			t.Errorf("%s: %v", action, err)
		}
	}
	ctx := context.Background()
	var wg sync.WaitGroup
	for i, p := range pairs {
		wg.Go(func() {
			who, peer := p[0], p[1]
			rng := rand.New(rand.NewPCG(uint64(i), 19))
			for range 120 {
				var id, sender string
				if err := w.admin.QueryRow(ctx, `SELECT COALESCE(max(id::text), ''), COALESCE(max(sender_id::text), '') FROM dm_requests
					WHERE $1 IN (member_low, member_high) AND $2 IN (member_low, member_high) AND state IN ('PENDING', 'DECLINED')`,
					w.id[who], w.id[peer]).Scan(&id, &sender); err != nil {
					t.Error(err)
					return
				}
				// Mostly plausible actions. The state may change before they run.
				switch n := rng.IntN(20); {
				case n < 2:
					_, err := w.social.Block(w.ctx[who], w.id[peer].String(), true, newKey())
					note("block", err)
				case n < 7:
					_, err := w.social.Block(w.ctx[who], w.id[peer].String(), false, newKey())
					note("unblock", err)
				case n < 9:
					_, err := w.start(w.dm, who, peer, RouteDirect, newKey())
					note("direct", err)
				case id == "":
					_, err := w.start(w.dm, who, peer, RouteRequest, newKey())
					note("request", err)
				case sender == w.id[who].String():
					note("withdraw", w.dm.Withdraw(w.ctx[who], id, newKey()))
				case n < 12:
					note("decline", w.dm.Decline(w.ctx[who], id, newKey()))
				default:
					_, err := w.dm.Accept(w.ctx[who], id, newKey())
					note("accept", err)
				}
				w.clock.advance(time.Second)
			}
		})
	}
	for i, who := range names {
		wg.Go(func() {
			for range 40 {
				// Short absences, so that most of the time everyone can act.
				for _, status := range []string{"suspended", "active"} {
					if err := pgx.BeginFunc(ctx, w.admin, func(tx pgx.Tx) error { return w.statusIn(ctx, tx, who, status) }); err != nil {
						t.Errorf("status: %v", err)
					}
				}
				time.Sleep(time.Duration(20+10*i) * time.Millisecond)
				// Pauses never end by themselves and would soon close every pair.
				if _, err := w.admin.Exec(ctx, "DELETE FROM dm_contact_pauses WHERE member_id = $1", w.id[who]); err != nil {
					t.Error(err)
				}
				for _, policy := range []string{PolicyNobody, PolicyMembers} {
					note("policy", w.dm.SetRequestPolicy(w.ctx[who], policy))
				}
			}
		})
	}
	// A follow locks its target and then checks a key of the follower, against
	// the ascending order. The pair lock must not block that key check.
	follows := relationships.NewService(w.api, nil, w.clock.now)
	for _, p := range pairs {
		if w.id[p[0]].String() > w.id[p[1]].String() {
			continue
		}
		wg.Go(func() {
			for range 120 {
				_, err := follows.RequestFollow(ctx, w.id[p[0]], w.id[p[1]])
				note("follow", err)
				_, err = follows.Unfollow(ctx, w.id[p[0]], w.id[p[1]])
				note("unfollow", err)
			}
		})
	}
	wg.Wait()
	for _, action := range []string{"request", "accept", "withdraw", "block", "unblock", "policy", "follow"} {
		if seen[action+" OK"] == 0 {
			t.Errorf("contention never completed %s: %v", action, seen)
		}
	}
	t.Log(seen)
	// Backends publish their counters when they end.
	w.api.Close()
	time.Sleep(200 * time.Millisecond)
	equal(t, "deadlocks", w.text("SELECT deadlocks FROM pg_stat_database WHERE datname = current_database()"), "0")
	for what, sql := range map[string]string{
		"open and blocked":    "SELECT count(*) FROM dm_conversations c JOIN social_blocks b ON b.blocker_id IN (c.member_low, c.member_high) AND b.blocked_id IN (c.member_low, c.member_high) WHERE c.state = 'ACTIVE'",
		"waiting and blocked": "SELECT count(*) FROM dm_requests r JOIN social_blocks b ON b.blocker_id IN (r.member_low, r.member_high) AND b.blocked_id IN (r.member_low, r.member_high) WHERE r.state = 'PENDING'",
		"open and paused":     "SELECT count(*) FROM dm_conversations c JOIN dm_contact_pauses p ON p.member_id IN (c.member_low, c.member_high) AND p.paused_for_id IN (c.member_low, c.member_high) WHERE c.state = 'ACTIVE'",
		"position gaps":       "SELECT count(*) FROM dm_conversations c WHERE last_position <> (SELECT count(*) FROM dm_messages WHERE conversation_id = c.id)",
	} {
		equal(t, what, w.text(sql), "0")
	}
}
