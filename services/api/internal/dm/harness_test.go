package dm

import (
	"context"
	"crypto/sha256"
	_ "embed"
	"encoding/json"
	"errors"
	"fmt"
	"net/url"
	"os"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/RenzoGT/cubecore/services/api/internal/dm/store"
	"github.com/RenzoGT/cubecore/services/api/internal/identity"
	"github.com/RenzoGT/cubecore/services/api/internal/platform/apperror"
	"github.com/RenzoGT/cubecore/services/api/internal/platform/database"
	"github.com/RenzoGT/cubecore/services/api/internal/social"
	"github.com/RenzoGT/cubecore/services/api/internal/testsupport/pgtest"
	"github.com/RenzoGT/cubecore/services/api/migrations"
)

//go:embed testdata/vectors.json
var rawVectors []byte

type step = string

// vectors are the ordered cases of the reviewed proposal.
type vectors struct {
	Access          [][4]string
	Races           [][4]string
	Pauses          []row
	BlockRevisions  []row
	StatusRevisions []row
}

type row []json.RawMessage

func (r row) scan(t *testing.T, targets ...any) {
	t.Helper()
	if len(r) != len(targets) {
		t.Fatalf("vector has %d columns, want %d", len(r), len(targets))
	}
	for i, target := range targets {
		if err := json.Unmarshal(r[i], target); err != nil {
			t.Fatal(err)
		}
	}
}

func loadVectors(t *testing.T) vectors {
	t.Helper()
	var v vectors
	if err := json.Unmarshal(rawVectors, &v); err != nil {
		t.Fatal(err)
	}
	if len(v.Access) == 0 || len(v.Races) == 0 || len(v.Pauses) == 0 || len(v.BlockRevisions) == 0 || len(v.StatusRevisions) == 0 {
		t.Fatal("empty vectors")
	}
	return v
}

// syntheticPolicy is a test fixture, not a product rule. It reads tables that
// exist only in the disposable database. A member without a row is unresolved.
type syntheticPolicy struct{}

const syntheticTables = `
CREATE TABLE synthetic_members (member_id uuid PRIMARY KEY, kind text NOT NULL CHECK (kind IN ('ADULT', 'PROTECTED')));
CREATE TABLE synthetic_records (protected_id uuid, contact_id uuid, PRIMARY KEY (protected_id, contact_id));`

func (syntheticPolicy) Standings(ctx context.Context, db store.DBTX, member uuid.UUID, peers []uuid.UUID) (map[uuid.UUID]Standing, error) {
	rows, err := db.Query(ctx, `
		SELECT o.member_id, me.kind = 'ADULT' AND o.kind = 'ADULT'
		FROM synthetic_members me JOIN synthetic_members o ON o.member_id = ANY($2)
		WHERE me.member_id = $1
		  AND (me.kind = 'ADULT' OR EXISTS (SELECT 1 FROM synthetic_records WHERE protected_id = $1 AND contact_id = o.member_id))
		  AND (o.kind = 'ADULT' OR EXISTS (SELECT 1 FROM synthetic_records WHERE protected_id = o.member_id AND contact_id = $1))`, member, peers)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := map[uuid.UUID]Standing{}
	for rows.Next() {
		var id uuid.UUID
		var direct bool
		if err := rows.Scan(&id, &direct); err != nil {
			return nil, err
		}
		out[id] = RequestOnly
		if direct {
			out[id] = MayWriteDirectly
		}
	}
	return out, rows.Err()
}

type testClock struct {
	mu sync.Mutex
	t  time.Time
}

func (c *testClock) now() time.Time {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.t
}

func (c *testClock) advance(d time.Duration) {
	c.mu.Lock()
	c.t = c.t.Add(d)
	c.mu.Unlock()
}

// world is one disposable database. The services connect as a role that has
// only the documented grants, and admin stands for the owners of other data.
type world struct {
	*testing.T
	url        string
	admin, api *pgxpool.Pool
	clock      *testClock
	dm         *Service
	social     *social.Service
	id         map[string]uuid.UUID
	ctx        map[string]context.Context
	request    map[string]uuid.UUID // latest request by sender
}

func newWorld(t *testing.T) *world {
	t.Helper()
	ctx := context.Background()
	dbURL := pgtest.NewDatabase(t)
	m, err := database.OpenMigrator(ctx, dbURL, migrations.FS, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer m.Close()
	if _, err := m.Up(ctx); err != nil {
		t.Fatal(err)
	}
	w := &world{T: t, url: dbURL, admin: openPool(t, dbURL), clock: &testClock{t: time.Date(2026, 12, 25, 12, 0, 0, 0, time.UTC)}}
	w.exec(syntheticTables)
	w.api = openPool(t, w.apiRole(dbURL))
	return w
}

type testCase struct {
	name   string
	limits Limits
	run    func(*testing.T, *world)
}

// inWorld runs cases one after another in one database, each from a clean state.
func inWorld(t *testing.T, cases ...testCase) {
	t.Parallel()
	w := newWorld(t)
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			parent := w.T
			w.T = t
			defer func() { w.T = parent }()
			w.dm, w.social = w.services(w.api, c.limits)
			w.reset()
			c.run(t, w)
		})
	}
}

func openPool(t *testing.T, dbURL string) *pgxpool.Pool {
	t.Helper()
	pool, err := pgxpool.New(context.Background(), dbURL+"&pool_max_conns=16")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	return pool
}

func (w *world) services(db interface {
	social.DB
	DB
}, limits Limits) (*Service, *social.Service) {
	s := New(db, w.clock.now, syntheticPolicy{}, limits)
	return s, social.New(db, []byte("synthetic"), w.clock.now, nil, nil, social.WithBlockStep(s.BlockStep))
}

// apiRole applies the two documented grant files, as an operator would.
func (w *world) apiRole(dbURL string) string {
	w.Helper()
	name := "dm_test_" + strings.ReplaceAll(uuid.NewString(), "-", "")
	api, publisher := pgx.Identifier{name}.Sanitize(), pgx.Identifier{name + "_pub"}.Sanitize()
	w.exec("CREATE ROLE " + api + " LOGIN PASSWORD '" + name + "'; CREATE ROLE " + publisher)
	w.Cleanup(func() {
		w.exec("DROP OWNED BY " + api + ", " + publisher + "; DROP ROLE " + api + ", " + publisher)
	})
	for _, file := range []string{"learn-catalog-grants.sql", "dm-contact-grants.sql"} {
		raw, err := os.ReadFile("../../docs/" + file)
		if err != nil {
			w.Fatal(err)
		}
		w.exec(strings.NewReplacer(`:"schema"`, "public", `:"api"`, api, `:"publisher"`, publisher, `\set ON_ERROR_STOP on`, "").Replace(string(raw)))
	}
	w.exec("GRANT SELECT ON synthetic_members, synthetic_records TO " + api)
	u, err := url.Parse(dbURL)
	if err != nil {
		w.Fatal(err)
	}
	u.User = url.UserPassword(name, name)
	return u.String()
}

func (w *world) exec(sql string, args ...any) {
	w.Helper()
	if _, err := w.admin.Exec(context.Background(), sql, args...); err != nil {
		w.Fatalf("%.80s: %v", sql, err)
	}
}

func (w *world) text(sql string, args ...any) string {
	w.Helper()
	var v string
	if err := w.admin.QueryRow(context.Background(), "SELECT COALESCE(("+sql+")::text, '')", args...).Scan(&v); err != nil {
		w.Fatalf("%s: %v", sql, err)
	}
	return v
}

func memberID(n int) uuid.UUID {
	return uuid.MustParse(fmt.Sprintf("10000000-0000-4000-8000-%012d", n))
}

// reset leaves four adults A to D, protected P and Q, and unresolved U, all
// signed in and with nothing shared.
func (w *world) reset(order ...string) {
	w.Helper()
	w.exec(`DELETE FROM dm_messages; DELETE FROM dm_participants; DELETE FROM dm_conversations; DELETE FROM dm_budget_events;
		DELETE FROM dm_contact_pauses; DELETE FROM dm_requests; DELETE FROM dm_mailboxes;
		DELETE FROM synthetic_members; DELETE FROM synthetic_records; DELETE FROM members`)
	w.id, w.ctx, w.request = map[string]uuid.UUID{}, map[string]context.Context{}, map[string]uuid.UUID{}
	if order == nil {
		order = []string{"A", "B", "C", "D", "P", "Q", "U"}
	}
	ids, digests := make([]uuid.UUID, len(order)), make([][]byte, len(order))
	for i, name := range order {
		digest := sha256.Sum256([]byte(name))
		ids[i], digests[i] = memberID(i+1), digest[:]
		w.id[name] = ids[i]
		w.ctx[name] = identity.WithPrincipal(context.Background(), identity.Principal{MemberID: ids[i], FamilyID: ids[i], AccessDigest: digest})
	}
	const input = "WITH x AS (SELECT id, 'fixture_' || lower(name) AS handle, name, digest, $4::timestamptz AS at FROM unnest($1::uuid[], $2::text[], $3::bytea[]) AS u(id, name, digest)) "
	for _, insert := range []string{
		"INSERT INTO members (id, handle, handle_normalized, display_name) SELECT id, handle, handle, 'Synthetic' FROM x",
		`INSERT INTO auth_identities (id, member_id, issuer, subject, provider, email_normalized, credential_version, linked_at)
			SELECT id, id, 'synthetic', handle, 'password', handle || '@example.test', 'v1', at FROM x`,
		`INSERT INTO session_families (id, member_id, identity_id, credential_version, authenticated_at, created_at, absolute_expires_at)
			SELECT id, id, id, 'v1', at, at, at + interval '30 days' FROM x`,
		"INSERT INTO session_access_secrets (digest, family_id, created_at, expires_at) SELECT digest, id, at, at + interval '30 days' FROM x",
		"INSERT INTO synthetic_members SELECT id, CASE WHEN name IN ('P', 'Q') THEN 'PROTECTED' ELSE 'ADULT' END FROM x WHERE name <> 'U'",
	} {
		w.exec(input+insert, ids, order, digests, w.clock.now())
	}
}

func (w *world) follow(from, to string) {
	w.Helper()
	w.exec("INSERT INTO follows VALUES ($1, $2, 'accepted', now(), now())", w.id[from], w.id[to])
}

func newKey() string { return uuid.NewString() }

func (w *world) start(s *Service, from, to string, route Route, key string) (Contact, error) {
	c, err := s.Start(w.ctx[from], w.id[to].String(), "Synthetic text from "+from, route, key)
	return c, err
}

// run performs one step of a vector, such as "A requests B" or "B declines".
func (w *world) run(dm *Service, posts *social.Service, s step) error {
	words := strings.Fields(strings.TrimSuffix(s, " on another device"))
	who, verb := words[0], words[1]
	other := map[string]string{"A": "B", "B": "A"}[who]
	switch verb {
	case "requests":
		c, err := w.start(dm, who, words[2], RouteRequest, newKey())
		if err == nil {
			w.request[who] = c.RequestID.UUID
		}
		return err
	case "writes":
		_, err := w.start(dm, who, words[3], RouteDirect, newKey())
		return err
	case "accepts":
		_, err := dm.Accept(w.ctx[who], w.request[other].String(), newKey())
		return err
	case "declines":
		return dm.Decline(w.ctx[who], w.request[other].String(), newKey())
	case "withdraws":
		return dm.Withdraw(w.ctx[who], w.request[who].String(), newKey())
	case "blocks", "unblocks":
		_, err := posts.Block(w.ctx[who], w.id[words[2]].String(), verb == "blocks", newKey())
		return err
	case "sets":
		return dm.SetRequestPolicy(w.ctx[who], words[2])
	}
	return errors.New("unknown step " + s)
}

func (w *world) must(steps ...step) {
	w.Helper()
	for _, s := range steps {
		if err := w.run(w.dm, w.social, s); err != nil {
			w.Fatalf("%s: %v", s, err)
		}
	}
}

// owner runs fn in a transaction of an owner outside messaging.
func (w *world) owner(fn func(ctx context.Context, tx pgx.Tx) error) {
	w.Helper()
	ctx := context.Background()
	if err := pgx.BeginFunc(ctx, w.admin, func(tx pgx.Tx) error { return fn(ctx, tx) }); err != nil {
		w.Fatal(err)
	}
}

func (w *world) setStatus(who, status string) {
	w.Helper()
	w.owner(func(ctx context.Context, tx pgx.Tx) error { return w.statusIn(ctx, tx, who, status) })
}

func (w *world) statusIn(ctx context.Context, tx pgx.Tx, who, status string) error {
	return w.dm.MemberChanged(ctx, tx, w.id[who], func() error {
		_, err := tx.Exec(ctx, "UPDATE members SET status = $2 WHERE id = $1", w.id[who], status)
		return err
	})
}

func (w *world) setRecord(protected, contact string, on bool) {
	w.Helper()
	sql := "DELETE FROM synthetic_records WHERE protected_id = $1 AND contact_id = $2"
	if on {
		sql = "INSERT INTO synthetic_records VALUES ($1, $2) ON CONFLICT DO NOTHING"
	}
	w.owner(func(ctx context.Context, tx pgx.Tx) error {
		return w.dm.PairChanged(ctx, tx, w.id[protected], w.id[contact], func() error {
			_, err := tx.Exec(ctx, sql, w.id[protected], w.id[contact])
			return err
		})
	})
}

// pair reads the current state without spending a check.
func (w *world) pair(viewer, peer string) pair {
	w.Helper()
	var p pair
	w.owner(func(ctx context.Context, tx pgx.Tx) error {
		pairs, err := w.dm.load(ctx, tx, w.id[viewer], w.id[peer])
		p = pairs[w.id[peer]]
		return err
	})
	return p
}

func (w *world) route(viewer, peer string) Route {
	w.Helper()
	return w.pair(viewer, peer).contact().Route
}

func (w *world) revisions(names ...string) []int {
	w.Helper()
	out := make([]int, len(names))
	for i, name := range names {
		if err := w.admin.QueryRow(context.Background(),
			"SELECT COALESCE((SELECT revision FROM dm_mailboxes WHERE member_id = $1), 0)", w.id[name]).Scan(&out[i]); err != nil {
			w.Fatal(err)
		}
	}
	return out
}

func minus(after, before []int) []int {
	out := make([]int, len(after))
	for i := range after {
		out[i] = after[i] - before[i]
	}
	return out
}

// codeOf prints an outcome the way the vectors spell it.
func codeOf(err error) string {
	if err == nil {
		return "OK"
	}
	e, ok := apperror.As(err)
	if !ok {
		return err.Error()
	}
	if e.Reason != "" {
		return string(e.Code) + " / " + e.Reason
	}
	return string(e.Code)
}

func (w *world) want(what string, err error, code string) {
	w.Helper()
	if got := codeOf(err); got != code {
		w.Fatalf("%s = %s, want %s", what, got, code)
	}
}

func equal[T any](t testing.TB, what string, got, want T) {
	t.Helper()
	if g, n := fmt.Sprint(got), fmt.Sprint(want); g != n {
		t.Fatalf("%s = %s, want %s", what, g, n)
	}
}
