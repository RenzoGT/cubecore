package app_test

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"net"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/RenzoGT/cubecore/services/api/internal/app"
	"github.com/RenzoGT/cubecore/services/api/internal/learn"
	"github.com/RenzoGT/cubecore/services/api/internal/platform/database"
	"github.com/RenzoGT/cubecore/services/api/internal/testsupport/learndata"
	"github.com/RenzoGT/cubecore/services/api/internal/testsupport/mediadata"
	"github.com/RenzoGT/cubecore/services/api/migrations"
)

const pathFields = `id slug revision locale title summary steps { id lessonId position title minutes kind availability done }
	viewer { revision doneSteps completed nextStepId position { stepId lessonId lessonRevision variantKey moveIndex availability contentChanged } }`
const pathRead = `query($id: ID!, $locale: LearnLocale!) { learnPath(id: $id, locale: $locale) {` + pathFields + `} }`
const pathList = `{ learnPaths(locale: PT_BR) { id slug totalSteps doneSteps started } }`
const resumeRead = `{ learnResume(locale: EN) { path { id doneSteps } stepTitle lessonTitle moveCount
	position { lessonId stepId lessonRevision variantKey moveIndex availability contentChanged } } }`
const posWrite = `mutation($input: LearnPositionInput!) { saveLearnPosition(input: $input) {
	operationId appliedRevision progress { revision doneSteps completed nextStepId position { stepId lessonRevision variantKey moveIndex } } } }`
const doneWrite = `mutation($input: LearnStepDoneInput!) { setLearnStepDone(input: $input) {
	operationId appliedRevision progress { revision doneSteps completed nextStepId position { stepId } } } }`
const markWrite = `mutation($input: LearnMarkInput!) { setLearnMark(input: $input) {
	operationId appliedRevision viewer { mark revision } } }`

type pathFixture struct {
	learn.PathIdentity
	Revision int
	Texts    json.RawMessage
	Steps    []json.RawMessage
}

func (p pathFixture) stepID(i int) string {
	var step struct{ ID string }
	_ = json.Unmarshal(p.Steps[i], &step)
	return step.ID
}

func publishPath(t *testing.T, pub learn.Publisher, path pathFixture) {
	t.Helper()
	content, err := json.Marshal(map[string]any{"texts": path.Texts, "steps": path.Steps})
	if err != nil {
		t.Fatal(err)
	}
	if err := pub.PublishPath(context.Background(), path.ID, path.Revision, content, epoch); err != nil {
		t.Fatalf("publish path %s@%d: %v", path.Slug, path.Revision, err)
	}
}

func progressEnv(t *testing.T) (*env, learn.Publisher, []pathFixture, *pgxpool.Pool) {
	t.Helper()
	ctx := context.Background()
	dbURL := migratedDB(t)
	apiURL, editorial := learnCatalogRoles(t, dbURL)
	apiPool, err := pgxpool.New(ctx, apiURL)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(apiPool.Close)
	pub := learn.Publisher{DB: editorial}
	for _, lesson := range learndata.Read(t) {
		if err := pub.Create(ctx, lesson.LessonIdentity); err != nil {
			t.Fatal(err)
		}
		for _, rev := range lesson.Revisions {
			if err := pub.Publish(ctx, lesson.ID, rev.Revision, rev.Content, rev.ReviewedAt, rev.PublishedAt); err != nil {
				t.Fatal(err)
			}
		}
	}
	raw, err := os.ReadFile("../../../../docs/harness/proposals/learn-v1/fixtures.json")
	if err != nil {
		t.Fatal(err)
	}
	var fixtures struct{ Paths []pathFixture }
	if err := json.Unmarshal(raw, &fixtures); err != nil {
		t.Fatal(err)
	}
	for _, path := range fixtures.Paths {
		if err := pub.CreatePath(ctx, path.PathIdentity); err != nil {
			t.Fatal(err)
		}
		publishPath(t, pub, path)
	}
	e := &env{t: t, dbURL: dbURL, clock: &clock{t: epoch}, provider: newFakeProvider(), mail: &mailbox{}, logs: &syncBuffer{}}
	cfg := authConfig(apiURL)
	cfg.RequestTimeout = 20 * time.Second
	api, err := app.New(ctx, cfg, slog.New(slog.NewJSONHandler(e.logs, nil)), app.Options{
		Provider: e.provider, Mailer: e.mail, Now: e.clock.Now, MediaProcessor: mediadata.Processor{},
	})
	if err != nil {
		t.Fatal(err)
	}
	// CI may allocate a port. The assigned Windows lab sets a dedicated one.
	addr := os.Getenv("CUBECORE_API_LEARN_TEST_ADDR")
	if addr == "" {
		addr = "127.0.0.1:0"
	}
	ln, err := net.Listen("tcp", addr)
	if err != nil {
		t.Fatal(err)
	}
	serverCtx, stop := context.WithCancel(ctx)
	done := make(chan error, 1)
	go func() { done <- api.Serve(serverCtx, ln) }()
	t.Cleanup(func() {
		stop()
		if err := <-done; err != nil {
			t.Errorf("stop learning API: %v", err)
		}
	})
	e.srv = &httptest.Server{URL: "http://" + ln.Addr().String()}
	return e, pub, fixtures.Paths, apiPool
}

func input(values map[string]any) map[string]any {
	return map[string]any{"input": values}
}

func doneInput(operation string, path pathFixture, step int, rev int, done bool) map[string]any {
	return input(map[string]any{"operationId": operation, "pathId": path.ID, "stepId": path.stepID(step),
		"expectedRevision": rev, "done": done})
}

func posInput(operation string, path pathFixture, step, rev, lessonRev, move int, variant any) map[string]any {
	return input(map[string]any{"operationId": operation, "pathId": path.ID, "stepId": path.stepID(step),
		"expectedRevision": rev, "lessonRevision": lessonRev, "moveIndex": move, "variantKey": variant})
}

func markInput(operation, lesson string, rev int, mark any) map[string]any {
	return input(map[string]any{"operationId": operation, "lessonId": lesson, "expectedRevision": rev, "mark": mark})
}

func wantJSON(t *testing.T, r resp, parts ...string) {
	t.Helper()
	for _, part := range parts {
		if !strings.Contains(r.Raw, part) {
			t.Fatalf("response lacks %q: %s", part, r.Raw)
		}
	}
}

func TestLearnProgressContract(t *testing.T) {
	e, pub, paths, db := progressEnv(t)
	ctx := context.Background()
	beginner, cfop := paths[0], paths[1]
	a, b := e.signup(adaUser, "Ana_Cubes"), e.signup(graceUser, "Bia_Cubes")
	pathVars := map[string]any{"id": beginner.ID, "locale": "PT_BR"}
	expect(t, e.browser().gql(pathList, nil), 200, "UNAUTHENTICATED")
	wantJSON(t, a.gql(pathRead, pathVars), `"viewer":null`, `"locale":"PT_BR"`, `"lessonId":"`+mediadata.SuneID+`"`)
	wantJSON(t, a.gql(resumeRead, nil), `"learnResume":null`)
	wantJSON(t, a.gql(pathList, nil), `"totalSteps":2,"doneSteps":0,"started":false`)
	if e.count("SELECT count(*) FROM learn_path_progress") != 0 {
		t.Fatal("a query started learning progress")
	}

	save := posInput(uuid.NewString(), beginner, 0, 0, 1, 0, nil)
	wantJSON(t, a.gql(posWrite, save), `"appliedRevision":1`, `"variantKey":null`, `"doneSteps":0`)
	delete(save["input"].(map[string]any), "variantKey")
	wantJSON(t, a.gql(posWrite, save), `"appliedRevision":1`, `"revision":1`)
	stale := a.gql(doneWrite, doneInput(uuid.NewString(), beginner, 1, 0, true))
	expect(t, stale, 200, "CONFLICT")
	wantJSON(t, stale, `"message":"STALE_REVISION"`, `"currentRevision":1`, `"path":["setLearnStepDone"]`)
	done := doneInput(uuid.NewString(), beginner, 1, 1, true)
	wantJSON(t, a.gql(doneWrite, done), `"appliedRevision":2`, `"doneSteps":1`)
	wantJSON(t, a.gql(posWrite, save), `"appliedRevision":1`, `"revision":2`)
	wantJSON(t, a.gql(pathRead, map[string]any{"id": cfop.ID, "locale": "EN"}), `"viewer":null`)
	wantJSON(t, b.gql(pathRead, pathVars), `"viewer":null`)
	wantJSON(t, b.gql(resumeRead, nil), `"learnResume":null`)
	wantJSON(t, b.gql(doneWrite, doneInput(done["input"].(map[string]any)["operationId"].(string), beginner, 1, 0, false)), `"appliedRevision":1`)

	const lessonID = mediadata.SuneID
	learning := markInput(uuid.NewString(), lessonID, 0, "LEARNING")
	wantJSON(t, a.gql(markWrite, learning), `"mark":"LEARNING","revision":1`)
	wantJSON(t, a.gql(openLesson, map[string]any{"id": lessonID, "locale": "EN"}), `"mark":"LEARNING","revision":1`)
	wantJSON(t, a.gql(listAlgorithms, map[string]any{"locale": "EN", "search": "Sune"}), `"mark":"LEARNING","revision":1`)
	wantJSON(t, b.gql(openLesson, map[string]any{"id": lessonID, "locale": "EN"}), `"mark":null,"revision":0`)
	clear := markInput(uuid.NewString(), lessonID, 1, nil)
	wantJSON(t, a.gql(markWrite, clear), `"mark":null,"revision":2`)
	delete(clear["input"].(map[string]any), "mark")
	wantJSON(t, a.gql(markWrite, clear), `"appliedRevision":2`)
	wantJSON(t, a.gql(markWrite, learning), `"appliedRevision":1`, `"mark":null,"revision":2`)
	badGuide := markInput(uuid.NewString(), learndata.Read(t)[2].ID, 0, "LEARNED")
	expect(t, a.gql(markWrite, badGuide), 200, "NOT_FOUND")
	expect(t, a.gql(markWrite, markInput(uuid.NewString(), strings.ToUpper(uuid.NewString()), 0, "LEARNED")), 200, "BAD_USER_INPUT")

	fixture := learndata.Read(t)[0]
	rev := fixture.Revisions[0]
	var content struct{ Variants []struct{ Key string } }
	if err := json.Unmarshal(rev.Content, &content); err != nil {
		t.Fatal(err)
	}
	pos := posInput(uuid.NewString(), cfop, 1, 0, 1, 3, content.Variants[1].Key)
	wantJSON(t, a.gql(posWrite, pos), `"appliedRevision":1`, `"moveIndex":3`)
	// Both saves have the same timestamp. Editorial order breaks the tie.
	wantJSON(t, a.gql(resumeRead, nil), `"id":"`+beginner.ID+`"`, `"stepTitle":"Second layer"`)
	beginner.Revision++
	beginner.Steps = beginner.Steps[1:]
	publishPath(t, pub, beginner)
	wantJSON(t, a.gql(posWrite, save), `"appliedRevision":1`, `"position":null`)
	wantJSON(t, a.gql(resumeRead, nil), `"id":"`+cfop.ID+`"`, `"moveIndex":3`, `"moveCount":7`)

	if err := pub.Publish(ctx, lessonID, 2, rev.Content, rev.ReviewedAt, rev.PublishedAt); err != nil {
		t.Fatal(err)
	}
	wantJSON(t, a.gql(resumeRead, nil), `"lessonRevision":2`, `"variantKey":"`+content.Variants[0].Key+`"`, `"contentChanged":true`, `"moveIndex":0`)
	expect(t, a.gql(posWrite, posInput(uuid.NewString(), cfop, 1, 1, 1, 3, content.Variants[0].Key)), 200, "CONFLICT")
	wantJSON(t, a.gql(posWrite, posInput(uuid.NewString(), cfop, 1, 1, 2, 8, content.Variants[0].Key)), `"reason":"INVALID_POSITION"`)
	if err := pub.Withdraw(ctx, lessonID, 2, epoch); err != nil {
		t.Fatal(err)
	}
	wantJSON(t, a.gql(resumeRead, nil), `"availability":"WITHDRAWN"`, `"variantKey":null`, `"lessonTitle":null`)
	wantJSON(t, a.gql(doneWrite, doneInput(uuid.NewString(), beginner, 0, 2, true)), `"reason":"LESSON_WITHDRAWN"`)
	wantJSON(t, a.gql(doneWrite, doneInput(uuid.NewString(), beginner, 0, 2, false)), `"appliedRevision":3`, `"doneSteps":0`)
	wantJSON(t, a.gql(markWrite, markInput(uuid.NewString(), lessonID, 2, "LEARNED")), `"reason":"LESSON_WITHDRAWN"`)
	wantJSON(t, a.gql(markWrite, markInput(uuid.NewString(), lessonID, 2, nil)), `"appliedRevision":3`)

	prior := epoch.Add(-32 * 24 * time.Hour)
	e.exec("UPDATE learn_receipts SET created_at = $1 WHERE operation_id = $2::uuid", prior, learning["input"].(map[string]any)["operationId"])
	e.exec("UPDATE learn_receipts SET created_at = $1 WHERE created_at <> $2", epoch.Add(time.Hour), prior)
	purged, err := learn.PurgeReceipts(ctx, db, epoch.Add(30*24*time.Hour))
	if err != nil || purged != 1 {
		t.Fatalf("purge count = %d, err = %v", purged, err)
	}
	wantJSON(t, a.gql(markWrite, learning), `"reason":"LESSON_WITHDRAWN"`)
	// The purged operation cannot reapply after the case opens again.
	if err := pub.Publish(ctx, lessonID, 3, rev.Content, rev.ReviewedAt, rev.PublishedAt); err != nil {
		t.Fatal(err)
	}
	wantJSON(t, a.gql(markWrite, learning), `"reason":"STALE_REVISION"`, `"currentRevision":3`)
	wantJSON(t, a.gql(`query { one: learnResume(locale: EN) { stepTitle } ... R }
		fragment R on Query { two: learnPaths(locale: EN) { id } }`, nil), `"reason":"QUERY_TOO_COMPLEX"`)
	badCSRF := a.request("/graphql", map[string]any{"query": markWrite, "variables": clear}, map[string]string{"X-CubeCore-CSRF": ""})
	if badCSRF.Status != 403 {
		t.Fatalf("learning mutation without CSRF: %d %s", badCSRF.Status, badCSRF.Raw)
	}
	if got := e.count("SELECT count(*) FROM learn_marks"); got != 1 {
		t.Fatalf("expected a single private mark row, got %d", got)
	}
}

func withProgressBlocker(t *testing.T, e *env) pgx.Tx {
	t.Helper()
	conn, err := pgx.Connect(context.Background(), e.dbURL)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = conn.Close(context.Background()) })
	tx, err := conn.Begin(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = tx.Rollback(context.Background()) })
	return tx
}

func waitProgressLock(t *testing.T, e *env, pattern string, n int) {
	t.Helper()
	deadline := time.Now().Add(8 * time.Second)
	for time.Now().Before(deadline) {
		if e.count(`SELECT count(*) FROM pg_stat_activity WHERE datname = current_database()
		  AND wait_event_type = 'Lock' AND query LIKE $1`, pattern) >= n {
			return
		}
		time.Sleep(15 * time.Millisecond)
	}
	t.Fatalf("did not observe %d blocked statements matching %q", n, pattern)
}

func TestLearnProgressPostgresRaces(t *testing.T) {
	e, pub, paths, _ := progressEnv(t)
	ctx := context.Background()
	a := e.signup(adaUser, "Ana_Cubes")
	b := e.signup(graceUser, "Bia_Cubes")
	beginner, cfop := paths[0], paths[1]

	run := func(br *browser, query string, vars map[string]any) <-chan resp {
		results := make(chan resp, 1)
		go func() { results <- br.gql(query, vars) }()
		return results
	}
	duplicate := doneInput(uuid.NewString(), beginner, 0, 0, true)
	copies := make([]<-chan resp, 8)
	for i := range copies {
		copies[i] = run(a.clone(), doneWrite, duplicate)
	}
	for _, answer := range copies {
		wantJSON(t, <-answer, `"appliedRevision":1`)
	}
	for i := range copies {
		copies[i] = run(a.clone(), doneWrite, doneInput(uuid.NewString(), beginner, 1, 1, true))
	}
	accepted := 0
	for _, answer := range copies {
		r := <-answer
		if r.code() == "" {
			wantJSON(t, r, `"appliedRevision":2`)
			accepted++
		} else {
			wantJSON(t, r, `"reason":"STALE_REVISION"`, `"currentRevision":2`)
		}
	}
	if accepted != 1 || e.count("SELECT count(*) FROM learn_receipts") != 2 {
		t.Fatalf("expected two distinct receipts and one CAS winner, got %d winners", accepted)
	}

	t.Run("same receipt across different targets", func(t *testing.T) {
		e.exec(`CREATE FUNCTION test_hold_learn_receipt() RETURNS trigger LANGUAGE plpgsql AS $$
			BEGIN PERFORM pg_advisory_xact_lock_shared(45141); RETURN NEW; END $$;
			CREATE TRIGGER test_hold_learn_receipt BEFORE INSERT ON learn_receipts
			FOR EACH ROW EXECUTE FUNCTION test_hold_learn_receipt()`)
		block := withProgressBlocker(t, e)
		if _, err := block.Exec(ctx, "SELECT pg_advisory_xact_lock(45141)"); err != nil {
			t.Fatal(err)
		}
		key := uuid.NewString()
		r1 := run(b, doneWrite, doneInput(key, beginner, 0, 0, true))
		r2 := run(b, doneWrite, doneInput(key, cfop, 0, 0, true))
		waitProgressLock(t, e, "%INSERT INTO learn_receipts%", 2)
		if err := block.Commit(ctx); err != nil {
			t.Fatal(err)
		}
		first, second := <-r1, <-r2
		if first.code() == "CONFLICT" {
			first, second = second, first
		}
		wantJSON(t, first, `"appliedRevision":1`)
		wantJSON(t, second, `"reason":"ID_REUSED"`)
		if got := e.count("SELECT count(*) FROM learn_path_progress WHERE member_id = $1::uuid", b.memberID(t)); got != 1 {
			t.Fatalf("losing command left progress: %d rows", got)
		}
		e.exec("DROP TRIGGER test_hold_learn_receipt ON learn_receipts; DROP FUNCTION test_hold_learn_receipt()")
	})

	t.Run("withdrawal first", func(t *testing.T) {
		block := withProgressBlocker(t, e)
		if _, err := block.Exec(ctx, `UPDATE learn_lesson_revisions SET withdrawn_at = $1
			WHERE lesson_id = $2::uuid AND revision = 1`, epoch, mediadata.SuneID); err != nil {
			t.Fatal(err)
		}
		r1 := run(a, markWrite, markInput(uuid.NewString(), mediadata.SuneID, 0, "LEARNED"))
		r2 := run(a, doneWrite, doneInput(uuid.NewString(), cfop, 1, 0, true))
		waitProgressLock(t, e, "%SELECT learn_lock_lesson%", 2)
		revise := make(chan error, 1)
		go func() {
			body, err := json.Marshal(map[string]any{"texts": beginner.Texts, "steps": beginner.Steps})
			if err == nil {
				err = pub.PublishPath(ctx, beginner.ID, 2, body, epoch)
			}
			revise <- err
		}()
		waitProgressLock(t, e, "%INSERT INTO learn_path_revision_steps%", 1)
		if err := block.Commit(ctx); err != nil {
			t.Fatal(err)
		}
		wantJSON(t, <-r1, `"reason":"LESSON_WITHDRAWN"`)
		wantJSON(t, <-r2, `"reason":"LESSON_WITHDRAWN"`)
		if err := <-revise; err == nil {
			t.Fatal("editor published a path containing the withdrawn lesson")
		}
		wantJSON(t, a.gql(pathRead, map[string]any{"id": beginner.ID, "locale": "EN"}), `"revision":1`)
		if e.count("SELECT count(*) FROM learn_marks") != 0 ||
			e.count("SELECT count(*) FROM learn_path_progress WHERE member_id = $1::uuid AND path_id = $2::uuid",
				a.memberID(t), cfop.ID) != 0 {
			t.Fatal("withdrawal conflict left provisional progress")
		}
	})

	fixture := learndata.Read(t)[0]
	content := fixture.Revisions[0]
	if err := pub.Publish(ctx, fixture.ID, 2, content.Content, content.ReviewedAt, content.PublishedAt); err != nil {
		t.Fatal(err)
	}
	t.Run("position first", func(t *testing.T) {
		e.exec(`CREATE FUNCTION test_hold_learn_position() RETURNS trigger LANGUAGE plpgsql AS $$
			BEGIN PERFORM pg_advisory_xact_lock(45142); RETURN NEW; END $$;
			CREATE TRIGGER test_hold_learn_position BEFORE UPDATE ON learn_path_progress
			FOR EACH ROW EXECUTE FUNCTION test_hold_learn_position()`)
		block := withProgressBlocker(t, e)
		if _, err := block.Exec(ctx, "SELECT pg_advisory_xact_lock(45142)"); err != nil {
			t.Fatal(err)
		}
		vars := posInput(uuid.NewString(), beginner, 1, 2, 2, 2, "right-hand")
		r1 := run(a, posWrite, vars)
		waitProgressLock(t, e, "%UPDATE learn_path_progress SET revision%", 1)
		withdraw := make(chan error, 1)
		go func() { withdraw <- pub.Withdraw(ctx, fixture.ID, 2, epoch) }()
		waitProgressLock(t, e, "%UPDATE learn_lesson_revisions SET withdrawn_at%", 1)
		if err := block.Commit(ctx); err != nil {
			t.Fatal(err)
		}
		wantJSON(t, <-r1, `"appliedRevision":3`, `"lessonRevision":2`)
		if err := <-withdraw; err != nil {
			t.Fatal(err)
		}
		wantJSON(t, a.gql(resumeRead, nil), `"availability":"WITHDRAWN"`)
		wantJSON(t, a.gql(posWrite, vars), `"appliedRevision":3`, `"lessonRevision":null`)
		e.exec("DROP TRIGGER test_hold_learn_position ON learn_path_progress; DROP FUNCTION test_hold_learn_position()")
	})

	t.Run("session revoked while waiting", func(t *testing.T) {
		block := withProgressBlocker(t, e)
		if _, err := block.Exec(ctx, "SELECT id FROM learn_lessons WHERE id = $1::uuid FOR UPDATE", fixture.ID); err != nil {
			t.Fatal(err)
		}
		operation := uuid.NewString()
		r1 := run(a.clone(), doneWrite, doneInput(operation, beginner, 1, 3, false))
		waitProgressLock(t, e, "%SELECT learn_lock_lesson%", 1)
		expect(t, a.post("/auth/logout", map[string]any{}), 200, "")
		if err := block.Commit(ctx); err != nil {
			t.Fatal(err)
		}
		expect(t, <-r1, 200, "UNAUTHENTICATED")
		if got := e.count("SELECT count(*) FROM learn_receipts WHERE operation_id = $1::uuid", operation); got != 0 {
			t.Fatalf("revoked operation left %d receipts", got)
		}
	})

	t.Run("first mark waits behind lesson publication", func(t *testing.T) {
		block, err := pub.DB.Begin(ctx)
		if err != nil {
			t.Fatal(err)
		}
		defer block.Rollback(ctx)
		if _, err := block.Exec(ctx, "SELECT id FROM learn_lessons WHERE id = $1::uuid FOR NO KEY UPDATE", fixture.ID); err != nil {
			t.Fatal(err)
		}
		r := run(b, markWrite, markInput(uuid.NewString(), fixture.ID, 0, "LEARNED"))
		waitProgressLock(t, e, "%SELECT learn_lock_lesson%", 1)
		lockedPublisher := learn.Publisher{DB: block}
		publishCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
		defer cancel()
		if err := lockedPublisher.Publish(publishCtx, fixture.ID, 3, content.Content, content.ReviewedAt, content.PublishedAt); err != nil {
			t.Fatal(err)
		}
		if err := block.Commit(ctx); err != nil {
			t.Fatal(err)
		}
		wantJSON(t, <-r, `"appliedRevision":1`, `"mark":"LEARNED"`)
	})

	t.Run("concurrent path identity", func(t *testing.T) {
		block, err := pub.DB.Begin(ctx)
		if err != nil {
			t.Fatal(err)
		}
		defer block.Rollback(ctx)
		path := learn.PathIdentity{ID: uuid.NewString(), Slug: "original", Position: 3}
		if err := (learn.Publisher{DB: block}).CreatePath(ctx, path); err != nil {
			t.Fatal(err)
		}
		other := learn.PathIdentity{ID: path.ID, Slug: "replacement", Position: 4}
		result := make(chan error, 1)
		go func() { result <- pub.CreatePath(ctx, other) }()
		waitProgressLock(t, e, "%INSERT INTO learn_paths%", 1)
		if err := block.Commit(ctx); err != nil {
			t.Fatal(err)
		}
		if err := <-result; err == nil {
			t.Fatal("concurrent creation replaced the path")
		}
		if e.count("SELECT count(*) FROM learn_paths WHERE id = $1::uuid AND slug = 'original'", path.ID) != 1 {
			t.Fatal("first editorial identity was lost")
		}
	})
}

func TestLearnProgressLimitsAndRollback(t *testing.T) {
	e, pub, paths, db := progressEnv(t)
	ctx := context.Background()
	a := e.signup(adaUser, "Ana_Cubes")
	base := paths[0]
	for i := 3; i <= 21; i++ {
		path := base
		path.PathIdentity = learn.PathIdentity{ID: uuid.NewString(), Slug: fmt.Sprintf("path-%d", i), Position: int32(i)}
		path.Steps = []json.RawMessage{json.RawMessage(fmt.Sprintf(
			`{"id":%q,"lessonId":%q,"minutes":null,"titles":{"PT_BR":"Passo","EN":"Step"}}`,
			uuid.NewString(), mediadata.SuneID))}
		if err := pub.CreatePath(ctx, path.PathIdentity); err != nil {
			t.Fatal(err)
		}
		publishPath(t, pub, path)
	}
	list := a.gql(pathList, nil)
	cards, _ := list.Data["learnPaths"].([]any)
	if len(cards) != 20 || strings.Contains(list.Raw, "path-21") {
		t.Fatalf("the path list did not cap at 20 in editorial order: %s", list.Raw)
	}
	var steps []json.RawMessage
	for i := 0; i < 51; i++ {
		steps = append(steps, json.RawMessage(fmt.Sprintf(
			`{"id":%q,"lessonId":%q,"minutes":null,"titles":{"PT_BR":"Passo","EN":"Step"}}`,
			uuid.NewString(), mediadata.SuneID)))
	}
	body, err := json.Marshal(map[string]any{"texts": base.Texts, "steps": steps})
	if err != nil {
		t.Fatal(err)
	}
	if err := pub.PublishPath(ctx, base.ID, 2, body, epoch); err == nil {
		t.Fatal("published 51 steps")
	}
	for _, tests := range [][]json.RawMessage{{base.Steps[0], base.Steps[0]}, {paths[1].Steps[0]}, {}} {
		body, err = json.Marshal(map[string]any{"texts": base.Texts, "steps": tests})
		if err != nil {
			t.Fatal(err)
		}
		if err := pub.PublishPath(ctx, base.ID, 2, body, epoch); err == nil {
			t.Fatal("published duplicate, foreign, or missing steps")
		}
	}
	base.Revision++
	base.Steps = steps[:50]
	publishPath(t, pub, base)
	path := a.gql(pathRead, map[string]any{"id": base.ID, "locale": "EN"})
	loaded, _ := field(path, "learnPath", "steps").([]any)
	if len(loaded) != 50 {
		t.Fatalf("expected all 50 steps, got %d, error code %q", len(loaded), path.code())
	}
	wantJSON(t, a.gql(doneWrite, doneInput(uuid.NewString(), base, 0, 0, true)), `"appliedRevision":1`)

	owner := a.memberID(t)
	e.exec(`INSERT INTO learn_receipts (member_id, operation_id, digest, revision, created_at)
		SELECT $1::uuid, gen_random_uuid(), decode(repeat('12', 32), 'hex'), 1, $2::timestamptz - interval '31 days'
		FROM generate_series(1, 1001)`, owner, epoch)
	for _, want := range []int64{1000, 1, 0} {
		if got, err := learn.PurgeReceipts(ctx, db, epoch); err != nil || got != want {
			t.Fatalf("purge count %d, want %d: %v", got, want, err)
		}
	}
	if got := e.count("SELECT count(*) FROM learn_receipts"); got != 1 {
		t.Fatalf("retained receipts = %d, want 1", got)
	}

	log := slog.New(slog.NewTextHandler(e.logs, nil))
	migrator, err := database.OpenMigrator(ctx, e.dbURL, migrations.FS, log)
	if err != nil {
		t.Fatal(err)
	}
	defer migrator.Close()
	// 00008 is on top. Its rollback must not touch any learning data.
	if _, err := migrator.Down(ctx); err != nil {
		t.Fatal(err)
	}
	if e.count("SELECT count(*) FROM learn_receipts") != 1 || e.count("SELECT count(*) FROM learn_steps_done") != 1 ||
		e.count("SELECT revision FROM learn_path_progress") != 1 {
		t.Fatal("the rollback of private contact changed learning data")
	}
	if _, err := migrator.Down(ctx); err != nil {
		t.Fatal(err)
	}
	if got := e.count(`SELECT count(*) FROM pg_class WHERE relnamespace = 'public'::regnamespace
		AND relkind = 'r' AND relname LIKE 'learn_%'`); got != 2 {
		t.Fatalf("rollback should leave only both catalog tables, got %d learning tables", got)
	}
	if got := e.count("SELECT count(*) FROM learn_lessons WHERE id = $1::uuid AND current_revision = 1", mediadata.SuneID); got != 1 {
		t.Fatal("rollback lost the A lesson")
	}
	if got := e.count("SELECT count(*) FROM members WHERE id = $1::uuid", owner); got != 1 {
		t.Fatal("rollback lost the member")
	}
	if applied, err := migrator.Up(ctx); err != nil || len(applied) != 2 {
		t.Fatalf("reapply B: %v, %v", applied, err)
	}
	if e.count("SELECT count(*) FROM learn_path_progress") != 0 || e.count("SELECT count(*) FROM learn_marks") != 0 {
		t.Fatal("reapplied B tables are not empty")
	}
}
