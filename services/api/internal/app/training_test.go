package app_test

// training-v1 through HTTP with real BE2 cookie sessions, a fake credential
// provider and a controllable clock (harness_test.go). Nothing here exists
// in the production binary.

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"reflect"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/RenzoGT/cubecore/services/api/internal/testsupport/pgtest"
	"github.com/RenzoGT/cubecore/services/api/internal/testsupport/testkeys"
	"github.com/RenzoGT/cubecore/services/api/internal/training"
)

const (
	sharedFixture  = "../../../../docs/harness/training-v1/examples.json"
	trainingVector = "../../docs/training-vectors.json"
)

func (c *clock) set(t time.Time) {
	c.mu.Lock()
	c.t = t
	c.mu.Unlock()
}

type vectorFile struct {
	Revision  string            `json:"revision"`
	Documents map[string]string `json:"documents"`
	Cases     []struct {
		Name          string          `json:"name"`
		Actor         string          `json:"actor"`
		Clock         string          `json:"clock"`
		OperationName string          `json:"operationName"`
		Variables     json.RawMessage `json:"variables"`
		Response      json.RawMessage `json:"response"`
	} `json:"cases"`
}

func readJSON(t *testing.T, path string, v any) {
	t.Helper()
	raw, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	dec := json.NewDecoder(bytes.NewReader(raw))
	dec.UseNumber()
	if err := dec.Decode(v); err != nil {
		t.Fatalf("%s: %v", path, err)
	}
}

// resolve replaces $fixture: and $cursor: references in request variables.
func resolve(t *testing.T, v any, fixture map[string]any, cursors map[string]string) any {
	t.Helper()
	switch x := v.(type) {
	case map[string]any:
		out := map[string]any{}
		for k, val := range x {
			out[k] = resolve(t, val, fixture, cursors)
		}
		return out
	case []any:
		out := make([]any, len(x))
		for i, val := range x {
			out[i] = resolve(t, val, fixture, cursors)
		}
		return out
	case string:
		switch {
		case strings.HasPrefix(x, "$fixture:"):
			var cur any = fixture
			for _, part := range strings.Split(strings.TrimPrefix(x, "$fixture:"), ".") {
				cur = cur.(map[string]any)[part]
			}
			return cur
		case strings.HasPrefix(x, "$cursor:"):
			c, ok := cursors[strings.TrimPrefix(x, "$cursor:")]
			if !ok {
				t.Fatalf("unbound %s", x)
			}
			return c
		}
	}
	return v
}

// match compares an observed response with the vector, binding cursors.
func match(path string, want, got any, cursors map[string]string) error {
	if s, ok := want.(string); ok && strings.HasPrefix(s, "$cursor:") {
		g, ok := got.(string)
		if !ok || g == "" || len(g) > 128 {
			return fmt.Errorf("%s: want an opaque cursor, got %v", path, got)
		}
		label := strings.TrimPrefix(s, "$cursor:")
		if prev, bound := cursors[label]; bound && prev != g {
			return fmt.Errorf("%s: cursor %s changed", path, label)
		}
		cursors[label] = g
		return nil
	}
	switch w := want.(type) {
	case map[string]any:
		g, ok := got.(map[string]any)
		if !ok || len(g) != len(w) {
			return fmt.Errorf("%s: want %v, got %v", path, w, got)
		}
		for k, v := range w {
			if err := match(path+"."+k, v, g[k], cursors); err != nil {
				return err
			}
		}
		return nil
	case []any:
		g, ok := got.([]any)
		if !ok || len(g) != len(w) {
			return fmt.Errorf("%s: want %d items, got %v", path, len(w), got)
		}
		for i := range w {
			if err := match(fmt.Sprintf("%s[%d]", path, i), w[i], g[i], cursors); err != nil {
				return err
			}
		}
		return nil
	}
	if !reflect.DeepEqual(want, got) {
		return fmt.Errorf("%s: want %v, got %v", path, want, got)
	}
	return nil
}

func decodeLoose(raw []byte) any {
	var v any
	dec := json.NewDecoder(bytes.NewReader(raw))
	dec.UseNumber()
	_ = dec.Decode(&v)
	return v
}

// trainingTotals is the owner-scoped count query documented for G1.
func (e *env) trainingTotals(member string) training.Counts {
	e.t.Helper()
	ctx := context.Background()
	conn, err := pgx.Connect(ctx, e.dbURL)
	if err != nil {
		e.t.Fatal(err)
	}
	defer conn.Close(ctx)
	var c training.Counts
	if err := conn.QueryRow(ctx, g1CountQuery, member).Scan(&c.Sessions, &c.Attempts, &c.Tombstones, &c.Changes, &c.Receipts, &c.Head); err != nil {
		e.t.Fatal(err)
	}
	return c
}

// g1CountQuery is the same statement as CountMemberTraining, written out so
// that G1 can run it with psql. Keep the two in step.
const g1CountQuery = `SELECT
    (SELECT count(*) FROM training_sessions s WHERE s.member_id = $1)::bigint AS sessions,
    (SELECT count(*) FROM training_attempts a WHERE a.member_id = $1 AND a.deleted_at IS NULL)::bigint AS attempts,
    (SELECT count(*) FROM training_attempts a WHERE a.member_id = $1 AND a.deleted_at IS NOT NULL)::bigint AS tombstones,
    (SELECT count(*) FROM training_changes c WHERE c.member_id = $1)::bigint AS changes,
    (SELECT count(*) FROM training_receipts r WHERE r.member_id = $1)::bigint AS receipts,
    COALESCE((SELECT h.head_sequence FROM training_sync_heads h WHERE h.member_id = $1), 0)::bigint AS head`

// trainingAo5 recomputes the Ao5 of a session from the server's records.
func (e *env) trainingAo5(member, session string) (training.Score, bool) {
	e.t.Helper()
	ctx := context.Background()
	conn, err := pgx.Connect(ctx, e.dbURL)
	if err != nil {
		e.t.Fatal(err)
	}
	defer conn.Close(ctx)
	rows, err := conn.Query(ctx, `
		SELECT c.payload FROM training_attempts a
		  JOIN training_changes c ON c.member_id = a.member_id AND c.kind = 'ATTEMPT' AND c.entity_id = a.id AND c.revision = a.revision
		 WHERE a.member_id = $1 AND a.session_id = $2 AND a.deleted_at IS NULL
		 ORDER BY a.occurred_at, a.source_order, a.id`, member, session)
	if err != nil {
		e.t.Fatal(err)
	}
	attempts, err := pgx.CollectRows(rows, func(r pgx.CollectableRow) (training.AttemptPayload, error) {
		var raw []byte
		var p training.AttemptPayload
		if err := r.Scan(&raw); err != nil {
			return p, err
		}
		return p, json.Unmarshal(raw, &p)
	})
	if err != nil {
		e.t.Fatal(err)
	}
	return training.Ao5(attempts)
}

// TIMER-05, TIMER-07 and API-05 with the shared fixture: every vector in
// docs/training-vectors.json through real sessions of two fresh accounts.
func TestTrainingVectorsWithRealSessions(t *testing.T) {
	e := newEnv(t)
	var vectors vectorFile
	readJSON(t, trainingVector, &vectors)
	var fixture map[string]any
	readJSON(t, sharedFixture, &fixture)
	if vectors.Revision != "be3-training-2" {
		t.Fatalf("vector revision %s", vectors.Revision)
	}

	actors := map[string]*browser{"A": e.signup(adaUser, "Ana_Cubes"), "B": e.signup(graceUser, "Bia_Cubes")}
	users := map[string]user{"A": adaUser, "B": graceUser}
	ids := map[string]string{"A": actors["A"].memberID(t), "B": actors["B"].memberID(t)}
	signedIn := map[string]time.Time{"A": e.clock.Now(), "B": e.clock.Now()}
	session := "20000000-0000-4000-8000-000000000001"
	cursors := map[string]string{}

	for _, c := range vectors.Cases {
		at, err := time.Parse("2006-01-02T15:04:05.000Z", c.Clock)
		if err != nil {
			t.Fatal(err)
		}
		if at.Sub(signedIn[c.Actor]) > 10*time.Minute {
			// Web access lasts 15 minutes: sign in again, as the client would.
			e.clock.set(at.Add(-30 * time.Second))
			e.signIn(actors[c.Actor], users[c.Actor])
			signedIn[c.Actor] = at
		}
		e.clock.set(at)

		var vars any
		if err := json.Unmarshal(c.Variables, &vars); err != nil {
			t.Fatal(err)
		}
		r := actors[c.Actor].post("/graphql", map[string]any{
			"query":         vectors.Documents[c.OperationName],
			"operationName": c.OperationName,
			"variables":     resolve(t, vars, fixture, cursors),
		})
		if r.Status != http.StatusOK {
			t.Fatalf("%s: HTTP %d %s", c.Name, r.Status, r.Raw)
		}
		if err := match("response", decodeLoose(c.Response), decodeLoose([]byte(r.Raw)), cursors); err != nil {
			t.Fatalf("%s: %v\nobserved: %s", c.Name, err, r.Raw)
		}

		// Server-side evidence after selected steps.
		a := e.trainingTotals(ids["A"])
		switch c.Name {
		case "lost acknowledgement, second replay":
			if a.Sessions != 1 || a.Attempts != 5 || a.Receipts != 6 || a.Head != 6 {
				t.Fatalf("after two replays: %+v", a)
			}
			if s, ok := e.trainingAo5(ids["A"], session); !ok || s.Ms != 10_000 {
				t.Fatalf("Ao5 = %+v", s)
			}
		case "second account cannot use the first account's cursor":
			if b := e.trainingTotals(ids["B"]); b != (training.Counts{}) {
				t.Fatalf("B wrote: %+v", b)
			}
			if a.Head != 6 {
				t.Fatalf("A head moved: %+v", a)
			}
		case "penalty edit":
			if s, ok := e.trainingAo5(ids["A"], session); !ok || s.Ms != 10_330 {
				t.Fatalf("Ao5 after +2 = %+v", s)
			}
			raw := e.count(`SELECT raw_ms::int FROM training_attempts WHERE member_id = $1 AND id = '30000000-0000-4000-8000-000000000001'`, ids["A"])
			if raw != 8000 {
				t.Fatalf("raw = %d", raw)
			}
		case "delayed edit of a tombstone":
			if a.Attempts != 4 || a.Tombstones != 1 || a.Head != 8 {
				t.Fatalf("after delete: %+v", a)
			}
			if _, ok := e.trainingAo5(ids["A"], session); ok {
				t.Fatal("Ao5 with four attempts")
			}
		}
	}
	// Six stable receipts and their commands, nothing for B.
	if n := e.count(`SELECT count(*) FROM training_receipts WHERE member_id = $1`, ids["A"]); n != 9 {
		t.Fatalf("A receipts = %d, want 9 (six initial, edit, delete, pending edit)", n)
	}
	if n := e.count(`SELECT count(*) FROM training_sync_heads WHERE member_id = $1`, ids["B"]); n != 0 {
		t.Fatal("B has a sync head")
	}
}

const syncDoc = `mutation SyncTraining($operations: [TrainingOperationInput!]!, $after: String) {
  syncTraining(operations: $operations, after: $after) {
    results { __typename ... on TrainingReceipt { operationId sequence } ... on TrainingRejection { code reason } }
    page { changes { sequence } nextCursor hasMore }
  }
}`

func initialOps(t *testing.T) []any {
	t.Helper()
	var fixture map[string]any
	readJSON(t, sharedFixture, &fixture)
	return fixture["initial"].(map[string]any)["operations"].([]any)
}

// TIMER-07: B reusing A's exact commands gets B's own records, never A's
// receipts, cursors or data, and A is untouched.
func TestTrainingAccountsAreIsolated(t *testing.T) {
	e := newEnv(t)
	a, b := e.signup(adaUser, "Ana_Cubes"), e.signup(graceUser, "Bia_Cubes")
	aID, bID := a.memberID(t), b.memberID(t)
	ops := initialOps(t)

	ra := a.gql(syncDoc, map[string]any{"operations": ops})
	expect(t, ra, http.StatusOK, "")
	rb := b.gql(syncDoc, map[string]any{"operations": ops})
	expect(t, rb, http.StatusOK, "")
	if e.trainingTotals(aID).Head != 6 || e.trainingTotals(bID).Head != 6 {
		t.Fatal("each member has its own sequence")
	}
	// Stored rows are owner-scoped: same IDs, two members, no sharing.
	if n := e.count(`SELECT count(DISTINCT member_id) FROM training_attempts WHERE id = '30000000-0000-4000-8000-000000000001'`); n != 2 {
		t.Fatalf("attempt owners = %d", n)
	}
	// A deletes; B still has the attempt and B's replay is still B's.
	del := map[string]any{"operationId": uuid.NewString(), "kind": "ATTEMPT", "entityId": "30000000-0000-4000-8000-000000000005", "action": "DELETE", "expectedRevision": 1, "payload": nil}
	expect(t, a.gql(syncDoc, map[string]any{"operations": []any{del}}), http.StatusOK, "")
	if e.trainingTotals(bID).Attempts != 5 || e.trainingTotals(aID).Attempts != 4 {
		t.Fatal("deletion crossed accounts")
	}
	snap := b.gql(`query { trainingSnapshot { watermark changes { entityId deletedAt } } }`, nil)
	expect(t, snap, http.StatusOK, "")
	if strings.Contains(snap.Raw, `"deletedAt":"`) || !strings.Contains(snap.Raw, `"watermark":"6"`) {
		t.Fatalf("B snapshot = %s", snap.Raw)
	}
}

// Sessions are the only credential. Offline grants, bearer tokens and
// expired cookies never reach the training fields; no write happens.
func TestTrainingRequiresAnActiveSession(t *testing.T) {
	e := newEnv(t)
	a := e.signup(adaUser, "Ana_Cubes")
	aID := a.memberID(t)
	dev := newInstallation(testkeys.DeviceASeed)
	r := dev.enroll(t, a, aID)
	expect(t, r, http.StatusOK, "")
	grant := r.str("grant")
	ops := initialOps(t)
	body := map[string]any{"query": syncDoc, "variables": map[string]any{"operations": ops}}

	anon := e.browser()
	expect(t, anon.post("/graphql", body), http.StatusOK, "UNAUTHENTICATED")
	expect(t, anon.gql(`{ trainingChanges { hasMore } }`, nil), http.StatusOK, "UNAUTHENTICATED")
	expect(t, anon.gql(`{ trainingSnapshot { watermark } }`, nil), http.StatusOK, "UNAUTHENTICATED")
	expect(t, e.browser().request("/graphql", body, map[string]string{"Authorization": "Bearer " + grant}), http.StatusOK, "UNAUTHENTICATED")
	forged := e.browser()
	forged.setCookie("__Host-cubecore_access", grant)
	expect(t, forged.post("/graphql", body), http.StatusUnauthorized, "UNAUTHENTICATED")
	// A cookie-bearing request without the CSRF header is refused.
	expect(t, a.request("/graphql", body, map[string]string{"X-CubeCore-CSRF": ""}), http.StatusForbidden, "FORBIDDEN")
	// Expired web access, even with a valid grant on the device.
	e.clock.Advance(16 * time.Minute)
	expect(t, a.post("/graphql", body), http.StatusUnauthorized, "UNAUTHENTICATED")
	if c := e.trainingTotals(aID); c != (training.Counts{}) {
		t.Fatalf("unauthenticated write: %+v", c)
	}
	// Renewal restores the same member, who can then upload.
	expect(t, a.post("/auth/refresh", map[string]any{}), http.StatusOK, "")
	expect(t, a.post("/graphql", body), http.StatusOK, "")
	if c := e.trainingTotals(aID); c.Head != 6 {
		t.Fatalf("after renewal: %+v", c)
	}
}

// API-07: batch, body and page limits, typed variables and error privacy.
func TestTrainingLimits(t *testing.T) {
	e := newEnv(t)
	a := e.signup(adaUser, "Ana_Cubes")
	aID := a.memberID(t)
	ops := initialOps(t)

	many := make([]any, 51)
	for i := range many {
		many[i] = ops[0]
	}
	expectReason(t, a.gql(syncDoc, map[string]any{"operations": many}), http.StatusOK, "BAD_USER_INPUT", "INVALID_BATCH")
	expectReason(t, a.gql(syncDoc, map[string]any{"operations": []any{}}), http.StatusOK, "BAD_USER_INPUT", "INVALID_BATCH")

	// An unknown enum value fails variable coercion before execution.
	bad := map[string]any{}
	for k, v := range ops[0].(map[string]any) {
		bad[k] = v
	}
	bad["kind"] = "VIDEO"
	r := a.gql(syncDoc, map[string]any{"operations": []any{bad}})
	if len(r.Errors) == 0 || r.Status == http.StatusOK && r.Data["syncTraining"] != nil {
		t.Fatalf("unknown kind executed: %s", r.Raw)
	}
	t.Logf("unknown enum: HTTP %d %s", r.Status, r.Raw)

	// More than 256 KiB is refused before parsing.
	pad := strings.Repeat("R U ", 70_000)
	huge := map[string]any{"query": syncDoc, "variables": map[string]any{"operations": ops, "pad": pad}}
	expect(t, a.post("/graphql", huge), http.StatusRequestEntityTooLarge, "PAYLOAD_TOO_LARGE")
	if c := e.trainingTotals(aID); c != (training.Counts{}) {
		t.Fatalf("limits wrote: %+v", c)
	}

	// 50 operations per request are fine; 60 changes page as 20 by default
	// and at most 50.
	expect(t, a.gql(syncDoc, map[string]any{"operations": ops[:1]}), http.StatusOK, "")
	session := ops[0].(map[string]any)["entityId"].(string)
	batch := make([]any, 0, 50)
	for i := range 59 {
		batch = append(batch, map[string]any{
			"operationId": uuid.NewString(), "kind": "ATTEMPT", "entityId": uuid.NewString(), "action": "CREATE", "expectedRevision": 0,
			"payload": map[string]any{
				"sessionId": session, "event": "333", "mode": "REGULAR", "occurredAt": "2026-12-19T12:30:00.000Z",
				"sourceOrder": i + 1, "source": "MANUAL", "rawMs": 9000, "inspectionMs": nil, "incidents": []any{},
				"override": nil, "interrupted": false, "setup": nil,
			},
		})
		if len(batch) == 50 || i == 58 {
			res := a.gql(syncDoc, map[string]any{"operations": batch})
			expect(t, res, http.StatusOK, "")
			if strings.Contains(res.Raw, "TrainingRejection") {
				t.Fatalf("batch rejected: %s", res.Raw)
			}
			batch = batch[:0]
		}
	}
	page := func(vars map[string]any) resp {
		return a.gql(`query P($first: Int) { trainingChanges(first: $first) { changes { sequence } hasMore } }`, vars)
	}
	if r := page(nil); strings.Count(r.Raw, "sequence") != 20 || !strings.Contains(r.Raw, `"hasMore":true`) {
		t.Fatalf("default page = %s", r.Raw)
	}
	if r := page(map[string]any{"first": nil}); strings.Count(r.Raw, "sequence") != 20 {
		t.Fatalf("null first = %s", r.Raw)
	}
	if r := page(map[string]any{"first": 50}); strings.Count(r.Raw, "sequence") != 50 {
		t.Fatalf("first 50 = %s", r.Raw)
	}
	expectReason(t, page(map[string]any{"first": 51}), http.StatusOK, "BAD_USER_INPUT", "INVALID_PAGE")
	expectReason(t, page(map[string]any{"first": 0}), http.StatusOK, "BAD_USER_INPUT", "INVALID_PAGE")
	// The sync page after a write is bounded to 20 as well.
	one := []any{map[string]any{"operationId": uuid.NewString(), "kind": "ATTEMPT", "entityId": "30000000-0000-4000-8000-0000000000ff", "action": "DELETE", "expectedRevision": 1, "payload": nil}}
	if r := a.gql(syncDoc, map[string]any{"operations": one}); strings.Count(r.Raw, `"sequence"`) != 20 {
		t.Fatalf("sync page = %s", r.Raw)
	}
	if c := e.trainingTotals(aID); c.Head != 60 || c.Attempts != 59 {
		t.Fatalf("totals = %+v", c)
	}
	// Errors never echo payload content or member IDs.
	for _, logLine := range strings.Split(e.logs.String(), "\n") {
		if strings.Contains(logLine, "R U R'") || strings.Contains(logLine, aID) {
			t.Fatalf("log leaks training data: %s", logLine)
		}
	}
}

// Readiness requires the training tables with their NOT NULL columns.
func TestReadyzRequiresTrainingSchema(t *testing.T) {
	dbURL := migratedDB(t)
	srv := startServer(t, dbURL, fixedPrincipal{id: ada.ID})
	status := func() string {
		r := get(t, srv, "/readyz")
		return fmt.Sprint(r.Status, " ", strings.TrimSpace(r.Body))
	}
	ready := `200 {"status":"ready","checks":{"database":"ok","schema":"ok"}}`
	incompatible := `503 {"status":"not_ready","checks":{"database":"ok","schema":"incompatible"}}`
	if got := status(); got != ready {
		t.Fatal(got)
	}
	pgtest.Exec(t, dbURL, `ALTER TABLE training_changes ALTER COLUMN committed_at DROP NOT NULL`)
	if got := status(); got != incompatible {
		t.Fatal(got)
	}
	pgtest.Exec(t, dbURL, `ALTER TABLE training_changes ALTER COLUMN committed_at SET NOT NULL; ALTER TABLE training_receipts RENAME TO receipts_old`)
	if got := status(); got != incompatible {
		t.Fatal(got)
	}
}

// API-07: aliases and fragments cannot multiply the training limits. The
// document is rejected before execution, so nothing is written or read.
func TestTrainingFieldsOncePerDocument(t *testing.T) {
	e := newEnv(t)
	a := e.signup(adaUser, "Ana_Cubes")
	aID := a.memberID(t)
	ops := initialOps(t)
	expect(t, a.gql(syncDoc, map[string]any{"operations": ops[:1]}), http.StatusOK, "")
	before := e.trainingTotals(aID)

	op := func() map[string]any {
		return map[string]any{
			"operationId": uuid.NewString(), "kind": "ATTEMPT", "entityId": uuid.NewString(), "action": "CREATE", "expectedRevision": 0,
			"payload": map[string]any{
				"sessionId": "20000000-0000-4000-8000-000000000001", "event": "333", "mode": "REGULAR", "occurredAt": "2026-12-19T12:30:00.000Z",
				"sourceOrder": 1, "source": "MANUAL", "rawMs": 9000, "inspectionMs": nil, "incidents": []any{}, "override": nil, "interrupted": false, "setup": nil,
			},
		}
	}
	rejected := map[string]struct {
		query string
		vars  map[string]any
	}{
		"two aliased syncTraining": {
			`mutation M($a: [TrainingOperationInput!]!, $b: [TrainingOperationInput!]!) {
			  x: syncTraining(operations: $a) { page { hasMore } }
			  y: syncTraining(operations: $b) { page { hasMore } } }`,
			map[string]any{"a": []any{op()}, "b": []any{op()}},
		},
		"syncTraining and trainingChanges": {
			`mutation M($a: [TrainingOperationInput!]!) { syncTraining(operations: $a) { page { hasMore } } }
			 query Q { trainingChanges { hasMore } }`,
			map[string]any{"a": []any{op()}},
		},
		"two aliased trainingSnapshot": {
			`query { a: trainingSnapshot(first: 50) { watermark } b: trainingSnapshot(first: 50) { watermark } }`, nil,
		},
		"trainingChanges and trainingSnapshot": {
			`query { trainingChanges { hasMore } trainingSnapshot { watermark } }`, nil,
		},
		"a field hidden in fragments": {
			`query { ...F ... on Query { trainingChanges { hasMore } } } fragment F on Query { other: trainingChanges(first: 1) { hasMore } }`, nil,
		},
		"a skipped duplicate still counts": {
			`query { trainingChanges { hasMore } again: trainingChanges @skip(if: true) { hasMore } }`, nil,
		},
	}
	for name, c := range rejected {
		t.Run(name, func(t *testing.T) {
			body := map[string]any{"query": c.query, "variables": c.vars}
			if strings.HasPrefix(name, "syncTraining and") {
				body["operationName"] = "M"
			}
			r := a.post("/graphql", body)
			expectReason(t, r, http.StatusOK, "BAD_USER_INPUT", "QUERY_TOO_COMPLEX")
			// The exact body documented in training-contract.md.
			const documented = `{"errors":[{"message":"select at most one training field per request","extensions":{"code":"BAD_USER_INPUT","reason":"QUERY_TOO_COMPLEX"}}],"data":null}`
			if !reflect.DeepEqual(decodeLoose([]byte(r.Raw)), decodeLoose([]byte(documented))) {
				t.Fatalf("body = %s", r.Raw)
			}
			if after := e.trainingTotals(aID); after != before {
				t.Fatalf("totals %+v -> %+v", before, after)
			}
		})
	}
	// Other fields beside one training field, and BE1/BE2 aliases, still work.
	r := a.gql(`query { me { id } trainingChanges { hasMore } }`, nil)
	expect(t, r, http.StatusOK, "")
	expect(t, a.gql(`query { me { id } other: me { handle } }`, nil), http.StatusOK, "")
	expect(t, a.gql(`query { trainingSnapshot(first: 1) { watermark } }`, nil), http.StatusOK, "")
	res := a.gql(syncDoc, map[string]any{"operations": []any{op()}})
	expect(t, res, http.StatusOK, "")
	if e.trainingTotals(aID).Head != before.Head+1 {
		t.Fatalf("single field did not write: %s", res.Raw)
	}
}

// Only one JSON object per request; anything else is a client error that
// never reaches GraphQL or the logs.
func TestGraphQLBodyMustBeOneObject(t *testing.T) {
	e := newEnv(t)
	for _, body := range []string{`[{"query":"{ me { id } }"}]`, `"x"`, `{"query": 5}`, `{"query":"{ me { id } }","variables":[1]}`, `{`} {
		req, _ := http.NewRequest(http.MethodPost, e.srv.URL+"/graphql", strings.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		res, err := http.DefaultClient.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		var out struct {
			Errors []struct {
				Extensions map[string]string `json:"extensions"`
			} `json:"errors"`
		}
		_ = json.NewDecoder(res.Body).Decode(&out)
		res.Body.Close()
		if res.StatusCode != http.StatusBadRequest || len(out.Errors) != 1 || out.Errors[0].Extensions["code"] != "BAD_USER_INPUT" {
			t.Fatalf("%s: HTTP %d %+v", body, res.StatusCode, out)
		}
	}
	if strings.Contains(e.logs.String(), `{ me { id } }`) {
		t.Fatal("request body reached the logs")
	}
}

// A correction with 21 or 200 incidents syncs through real sessions, keeps
// the order and replays to the same receipt.
func TestTrainingManyIncidentsWithRealSessions(t *testing.T) {
	e := newEnv(t)
	a := e.signup(adaUser, "Ana_Cubes")
	aID := a.memberID(t)
	ops := initialOps(t)
	expect(t, a.gql(syncDoc, map[string]any{"operations": ops[:2]}), http.StatusOK, "")
	doc := `mutation S($o: [TrainingOperationInput!]!) { syncTraining(operations: $o) {
	  results { __typename ... on TrainingReceipt { operationId revision sequence } ... on TrainingRejection { code reason } }
	  page { changes { payload } } } }`
	revision := 1
	for _, n := range []int{21, 200} {
		incidents := make([]any, n)
		for i := range incidents {
			incidents[i] = map[string]any{"id": fmt.Sprintf("60000000-0000-4000-8000-%012d", n*1000-i), "reason": "OTHER", "penalty": "PLUS_TWO"}
		}
		update := map[string]any{
			"operationId": uuid.NewString(), "kind": "ATTEMPT", "entityId": "30000000-0000-4000-8000-000000000001",
			"action": "UPDATE", "expectedRevision": revision, "payload": map[string]any{"incidents": incidents, "override": nil},
		}
		first := a.gql(doc, map[string]any{"o": []any{update}})
		expect(t, first, http.StatusOK, "")
		results := first.Data["syncTraining"].(map[string]any)["results"].([]any)
		receipt := results[0].(map[string]any)
		if receipt["__typename"] != "TrainingReceipt" || receipt["revision"] != float64(revision+1) {
			t.Fatalf("%d incidents: %v", n, receipt)
		}
		replay := a.gql(doc, map[string]any{"o": []any{update}})
		if got := replay.Data["syncTraining"].(map[string]any)["results"].([]any)[0]; !reflect.DeepEqual(got, receipt) {
			t.Fatalf("%d incidents: replay %v != %v", n, got, receipt)
		}
		changes := first.Data["syncTraining"].(map[string]any)["page"].(map[string]any)["changes"].([]any)
		last := changes[len(changes)-1].(map[string]any)["payload"].(map[string]any)
		if !reflect.DeepEqual(last["incidents"], incidents) {
			t.Fatalf("%d incidents: payload did not round-trip in order", n)
		}
		revision++
	}
	if c := e.trainingTotals(aID); c.Head != 4 || c.Receipts != 4 {
		t.Fatalf("totals = %+v", c)
	}
}
