package app_test

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http/httptest"
	"net/url"
	"os"
	"reflect"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/RenzoGT/cubecore/services/api/internal/app"
	"github.com/RenzoGT/cubecore/services/api/internal/learn"
	"github.com/RenzoGT/cubecore/services/api/internal/testsupport/learndata"
	"github.com/RenzoGT/cubecore/services/api/internal/testsupport/mediadata"
)

const openLesson = `query($id: ID, $slug: String, $revision: Int, $locale: LearnLocale!) {
  learnLesson(id: $id, slug: $slug, revision: $revision, locale: $locale) {
    __typename
    ... on LearnLesson {
      id slug kind revision currentRevision locale title summary reviewedAt credit { author license }
      sections { title body algorithm } viewer { mark revision }
      case { event category number setup recognition grip orientation { up front upColor frontColor }
        diagram { kind facelets alt }
        variants { key label adjustment startFacelets algorithm moveCount goal fingerTip groups { from to title body } }
      }
    }
    ... on LearnWithdrawnLesson { id revision currentRevision category withdrawnAt viewer { mark revision } }
  }
}`

const listAlgorithms = `query($locale: LearnLocale!, $category: LearnCategory, $search: String, $first: Int, $after: String) {
  learnAlgorithms(locale: $locale, category: $category, search: $search, first: $first, after: $after) {
    nodes { id slug category number revision title diagram { kind facelets alt }
      variantKey adjustment algorithm moveCount viewer { mark revision } }
    pageInfo { endCursor hasNextPage }
  }
}`

func algorithmIDs(t *testing.T, r resp) []string {
	t.Helper()
	var answer struct {
		Data struct {
			LearnAlgorithms struct {
				Nodes []struct{ ID string }
			}
		}
	}
	if r.Status != 200 || len(r.Errors) != 0 || json.Unmarshal([]byte(r.Raw), &answer) != nil {
		t.Fatalf("catalog response: %s", r.Raw)
	}
	var ids []string
	for _, node := range answer.Data.LearnAlgorithms.Nodes {
		ids = append(ids, node.ID)
	}
	return ids
}

func learnCatalogRoles(t *testing.T, dbURL string) (string, *pgxpool.Pool) {
	t.Helper()
	ctx := context.Background()
	dsn, err := url.Parse(dbURL)
	if err != nil {
		t.Fatal(err)
	}
	admin, err := pgx.Connect(ctx, dbURL)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = admin.Close(ctx) })
	createRole := func() (string, string) {
		role := "learn_test_" + strings.ReplaceAll(uuid.NewString(), "-", "")
		quoted := pgx.Identifier{role}.Sanitize()
		// This random UUID password is only for the synthetic database role.
		if _, err := admin.Exec(ctx, "CREATE ROLE "+quoted+" LOGIN PASSWORD '"+role+"'"); err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() {
			if _, err := admin.Exec(ctx, "DROP OWNED BY "+quoted+"; DROP ROLE "+quoted); err != nil {
				t.Errorf("cleanup database role: %v", err)
			}
		})
		login := *dsn
		login.User = url.UserPassword(role, role)
		return quoted, login.String()
	}
	apiRole, apiURL := createRole()
	publisherRole, publisherURL := createRole()
	grants, err := os.ReadFile("../../docs/learn-catalog-grants.sql")
	if err != nil {
		t.Fatal(err)
	}
	sql := strings.NewReplacer(
		`:"schema"`, "public", `:"api"`, apiRole, `:"publisher"`, publisherRole,
		`\set ON_ERROR_STOP on`, "",
	).Replace(string(grants))
	if _, err := admin.Exec(ctx, sql); err != nil {
		t.Fatal(err)
	}
	open := func(connection string) *pgxpool.Pool {
		pool, err := pgxpool.New(ctx, connection)
		if err != nil {
			t.Fatal(err)
		}
		t.Cleanup(pool.Close)
		return pool
	}
	api, publisher := open(apiURL), open(publisherURL)
	for _, forbidden := range []struct {
		pool *pgxpool.Pool
		sql  string
	}{
		{api, "UPDATE learn_lessons SET position = 1"},
		{api, "UPDATE learn_paths SET position = 1"},
		{api, "DELETE FROM learn_path_revision_steps WHERE false"},
		{api, "DELETE FROM learn_marks WHERE false"},
		{api, "UPDATE learn_receipts SET revision = 1 WHERE false"},
		{publisher, "SELECT * FROM learn_path_progress LIMIT 1"},
		{publisher, "SELECT * FROM learn_marks LIMIT 1"},
		{publisher, "SELECT * FROM learn_steps_done LIMIT 1"},
		{publisher, "SELECT * FROM learn_receipts LIMIT 1"},
		{api, "SELECT learn_localized('{}', ARRAY[]::text[])"},
		{api, "CREATE TABLE forbidden_api (n integer)"},
		{publisher, "SELECT * FROM members LIMIT 1"},
		{publisher, "SELECT * FROM social_posts LIMIT 1"},
		{publisher, "SELECT learn_lock_lesson(gen_random_uuid())"},
		{publisher, "UPDATE learn_lesson_revisions SET digest = ''"},
		{publisher, "CREATE TABLE forbidden_publisher (n integer)"},
	} {
		var pgErr *pgconn.PgError
		if _, err := forbidden.pool.Exec(ctx, forbidden.sql); !errors.As(err, &pgErr) || pgErr.Code != "42501" {
			t.Fatalf("expected permission denied for %s, got %v", forbidden.sql, err)
		}
	}
	return apiURL, publisher
}

func TestLearnCatalogGraphQLAndPostWithdrawal(t *testing.T) {
	ctx := context.Background()
	dbURL := migratedDB(t)
	apiURL, editorial := learnCatalogRoles(t, dbURL)
	publisher := learn.Publisher{DB: editorial}
	fixtures := learndata.Read(t)
	for _, lesson := range fixtures {
		if err := publisher.Create(ctx, lesson.LessonIdentity); err != nil {
			t.Fatal(err)
		}
		for _, rev := range lesson.Revisions {
			if err := publisher.Publish(ctx, lesson.ID, rev.Revision, rev.Content, rev.ReviewedAt, rev.PublishedAt); err != nil {
				t.Fatalf("publish fixture %s revision %d: %v", lesson.Slug, rev.Revision, err)
			}
			if rev.WithdrawnAt != nil {
				if err := publisher.Withdraw(ctx, lesson.ID, rev.Revision, *rev.WithdrawnAt); err != nil {
					t.Fatal(err)
				}
			}
		}
	}
	if err := publisher.Create(ctx, fixtures[0].LessonIdentity); err == nil {
		t.Fatal("duplicate lesson identity accepted")
	}
	e := &env{t: t, dbURL: dbURL, clock: &clock{t: epoch}, provider: newFakeProvider(), mail: &mailbox{}, logs: &syncBuffer{}}
	api, err := app.New(ctx, authConfig(apiURL), slog.New(slog.NewJSONHandler(e.logs, nil)), app.Options{
		Provider: e.provider, Mailer: e.mail, Now: e.clock.Now, MediaProcessor: mediadata.Processor{},
	})
	if err != nil {
		t.Fatal(err)
	}
	e.srv = httptest.NewServer(api.Handler())
	t.Cleanup(e.srv.Close)
	id := mediadata.SuneID
	vars := map[string]any{"id": id, "locale": "EN"}
	if r := e.browser().gql(openLesson, vars); r.code() != "UNAUTHENTICATED" || r.Header.Get("Cache-Control") != "no-store" {
		t.Fatalf("anonymous read: %s", r.Raw)
	}
	a, b := e.signup(adaUser, "Ana_Cubes"), e.signup(graceUser, "Bia_Cubes")
	en := a.gql(openLesson, vars)
	pt := b.gql(openLesson, map[string]any{"slug": "333-oll-sune", "locale": "PT_BR", "revision": nil})
	if en.code() != "" || pt.code() != "" {
		t.Fatalf("locale queries: %s %s", en.Raw, pt.Raw)
	}
	if en.str("learnLesson", "id") != id || pt.str("learnLesson", "id") != id ||
		en.str("learnLesson", "summary") == pt.str("learnLesson", "summary") {
		t.Fatalf("incorrect localized content: %s %s", en.Raw, pt.Raw)
	}
	for _, path := range [][]string{{"setup"}, {"diagram", "facelets"}, {"orientation", "upColor"}} {
		fields := append([]string{"learnLesson", "case"}, path...)
		if en.str(fields...) == "" || en.str(fields...) != pt.str(fields...) {
			t.Fatalf("unequal cube field %v", fields)
		}
	}
	if r := a.gql(openLesson, map[string]any{"id": "333-oll-sune", "locale": "EN"}); r.reason() != "INVALID_ID" {
		t.Fatalf("slug accepted as an ID: %s", r.Raw)
	}
	if r := a.gql(openLesson, map[string]any{"id": uuid.NewString(), "locale": "EN"}); r.code() != "NOT_FOUND" {
		t.Fatalf("missing lesson: %s", r.Raw)
	}
	for _, tc := range []struct {
		name, code, reason string
		vars               map[string]any
	}{
		{"both references", "BAD_USER_INPUT", "INVALID_REFERENCE", map[string]any{"id": id, "slug": "333-oll-sune"}},
		{"zero revision", "BAD_USER_INPUT", "INVALID_REVISION", map[string]any{"id": id, "revision": 0}},
		{"negative revision", "BAD_USER_INPUT", "INVALID_REVISION", map[string]any{"id": id, "revision": -1}},
		{"future revision", "NOT_FOUND", "", map[string]any{"id": id, "revision": 99}},
		{"slug containing NUL", "NOT_FOUND", "", map[string]any{"slug": "a\x00b"}},
		{"overlong slug", "NOT_FOUND", "", map[string]any{"slug": strings.Repeat("a", 81)}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			tc.vars["locale"] = "EN"
			r := a.gql(openLesson, tc.vars)
			if r.Status != 200 || r.code() != tc.code || r.reason() != tc.reason || r.Errors[0].Extensions["requestId"] != "" {
				t.Fatalf("expected %s %s without requestId: %s", tc.code, tc.reason, r.Raw)
			}
		})
	}
	unpublished := learn.LessonIdentity{
		ID: uuid.NewString(), Slug: "unpublished", Kind: "GUIDE", Category: "BEGINNER", Event: "333", Position: 5,
	}
	if err := publisher.Create(ctx, unpublished); err != nil {
		t.Fatal(err)
	}
	if r := a.gql(openLesson, map[string]any{"slug": unpublished.Slug, "locale": "EN"}); r.code() != "NOT_FOUND" {
		t.Fatalf("unpublished lesson: %s", r.Raw)
	}
	if r := a.gql(`{ a: learnLesson(locale: EN, slug:"333-oll-sune") { __typename }
	  ...Again } fragment Again on Query { b: learnAlgorithms(locale: EN) { nodes { id } } }`, nil); r.reason() != "QUERY_TOO_COMPLEX" {
		t.Fatalf("multiple Learn roots: %s", r.Raw)
	}
	for _, tc := range []struct {
		reason string
		vars   map[string]any
	}{
		{"INVALID_PAGE", map[string]any{"first": 0}},
		{"INVALID_PAGE", map[string]any{"first": 51}},
		{"INVALID_SEARCH", map[string]any{"search": strings.Repeat("á", 81)}},
	} {
		tc.vars["locale"] = "EN"
		if r := a.gql(listAlgorithms, tc.vars); r.Status != 200 || r.code() != "BAD_USER_INPUT" || r.reason() != tc.reason {
			t.Fatalf("expected %s: %s", tc.reason, r.Raw)
		}
	}
	antiSune := fixtures[1].ID
	if got := algorithmIDs(t, a.gql(listAlgorithms, map[string]any{"locale": "EN", "search": " ÁNti - SúNe "})); !slices.Equal(got, []string{antiSune}) {
		t.Fatalf("localized title search: got %v, want only Anti-Sune", got)
	}
	listArgs := map[string]any{"locale": "EN", "first": 50}
	if got := algorithmIDs(t, a.gql(listAlgorithms, listArgs)); !slices.Equal(got, []string{antiSune, id}) {
		t.Fatalf("initial editorial order: %v", got)
	}
	// Put Sune before Anti-Sune even though Sune has a higher case number and UUID.
	if _, err := editorial.Exec(ctx, "UPDATE learn_lessons SET position = 1 WHERE id = $1", id); err != nil {
		t.Fatal(err)
	}
	if got := algorithmIDs(t, a.gql(listAlgorithms, listArgs)); !slices.Equal(got, []string{id, antiSune}) {
		t.Fatalf("catalog did not follow the changed editorial order: %v", got)
	}
	pageArgs := map[string]any{"locale": "EN", "first": 1, "category": "OLL"}
	page := a.gql(listAlgorithms, pageArgs)
	after := page.str("learnAlgorithms", "pageInfo", "endCursor")
	if after == "" || !strings.Contains(page.Raw, `"hasNextPage":true`) {
		t.Fatalf("first catalog page: %s", page.Raw)
	}
	if got := algorithmIDs(t, page); !slices.Equal(got, []string{id}) {
		t.Fatalf("first editorial page: %v", got)
	}
	pageArgs["after"] = after
	if got := algorithmIDs(t, a.gql(listAlgorithms, pageArgs)); !slices.Equal(got, []string{antiSune}) {
		t.Fatalf("second editorial page: %v", got)
	}
	for _, invalidPage := range []struct {
		browser *browser
		args    map[string]any
	}{
		{b, pageArgs},
		{a, map[string]any{"locale": "PT_BR", "category": "OLL", "after": after}},
		{a, map[string]any{"locale": "EN", "category": "PLL", "after": after}},
		{a, map[string]any{"locale": "EN", "category": "OLL", "search": "Sune", "after": after}},
		{a, map[string]any{"locale": "EN", "category": "OLL", "after": after + "x"}},
	} {
		if r := invalidPage.browser.gql(listAlgorithms, invalidPage.args); r.reason() != "INVALID_CURSOR" {
			t.Fatalf("cursor scope accepted: %s", r.Raw)
		}
	}
	left := a.gql(listAlgorithms, map[string]any{"locale": "EN", "search": "l′ u2 l u l’ u l"})
	if left.code() != "" || !strings.Contains(left.Raw, `"variantKey":"left-hand","adjustment":"U"`) {
		t.Fatalf("left-hand notation search: %s", left.Raw)
	}

	candidate := map[string]any{
		"caption": "Reviewed fixture", "audience": "MEMBERS", "requestFeedback": false, "share": []string{},
		"lesson": map[string]any{"lessonId": "333-oll-sune", "revision": 1},
	}
	if r := a.gql(previewPost, map[string]any{"candidate": candidate}); r.reason() != "LESSON_NOT_REVIEWED" {
		t.Fatalf("post preview accepted slug: %s", r.Raw)
	}
	candidate["lesson"] = map[string]any{"lessonId": id, "revision": 1}
	p := a.gql(previewPost, map[string]any{"candidate": candidate})
	create := map[string]any{"candidate": candidate, "preview": p.str("previewPost", "previewId"), "key": uuid.NewString()}
	saved := a.gql(createPost, create)
	postID := saved.str("createPost", "postId")
	postVars := map[string]any{"id": postID}
	if postID == "" || !strings.Contains(b.gql(readPost, postVars).Raw, `"lesson":{"fixture":false}`) {
		t.Fatalf("post did not resolve through catalog: %s %s", p.Raw, saved.Raw)
	}

	r1 := fixtures[0].Revisions[0]
	if err := publisher.Publish(ctx, id, 2, r1.Content, r1.ReviewedAt, r1.PublishedAt); err != nil {
		t.Fatal(err)
	}
	pinnedVars := map[string]any{"id": id, "revision": 1, "locale": "EN"}
	pinned := a.gql(openLesson, pinnedVars)
	if !strings.Contains(pinned.Raw, `"revision":1,"currentRevision":2`) {
		t.Fatalf("superseded pin: %s", pinned.Raw)
	}
	if err := publisher.Withdraw(ctx, id, 2, epoch); err != nil {
		t.Fatal(err)
	}
	withdrawn := a.gql(openLesson, vars)
	if withdrawn.str("learnLesson", "__typename") != "LearnWithdrawnLesson" ||
		strings.Contains(withdrawn.Raw, `"title"`) || !strings.Contains(withdrawn.Raw, `"currentRevision":null`) {
		t.Fatalf("withdrawn current state: %s", withdrawn.Raw)
	}
	if r := a.gql(openLesson, pinnedVars); r.str("learnLesson", "__typename") != "LearnLesson" {
		t.Fatalf("an open pin was hidden: %s", r.Raw)
	}
	preWithdraw := a.gql(previewPost, map[string]any{"candidate": candidate})
	if err := publisher.Withdraw(ctx, id, 1, epoch); err != nil {
		t.Fatal(err)
	}
	stale := map[string]any{"candidate": candidate, "preview": preWithdraw.str("previewPost", "previewId"), "key": uuid.NewString()}
	if r := a.gql(createPost, stale); r.code() != "STALE_PREVIEW" {
		t.Fatalf("withdrawal did not invalidate the old preview: %s", r.Raw)
	}
	if r := b.gql(readPost, postVars); r.code() != "" || !strings.Contains(r.Raw, `"lesson":null`) {
		t.Fatalf("withdrawn lesson should disappear from readable post: %s", r.Raw)
	}
	e.exec("UPDATE social_posts SET lesson_id = $1 WHERE id = $2", "333-oll-sune", postID)
	if r := b.gql(readPost, postVars); r.code() != "" || !strings.Contains(r.Raw, `"lesson":null`) {
		t.Fatalf("legacy slug should leave the post readable: %s", r.Raw)
	}
	if r := a.gql(createPost, create); !reflect.DeepEqual(r.Data, saved.Data) {
		t.Fatalf("receipt no longer replays after withdrawal: %s", r.Raw)
	}
	var guide string
	for _, fixture := range fixtures {
		if fixture.Kind == "GUIDE" {
			guide = fixture.ID
			break
		}
	}
	gotGuide := a.gql(openLesson, map[string]any{"id": guide, "locale": "EN"})
	if gotGuide.str("learnLesson", "kind") != "GUIDE" || !strings.Contains(gotGuide.Raw, `"case":null`) || !json.Valid([]byte(gotGuide.Raw)) {
		t.Fatalf("guide projection: %s", gotGuide.Raw)
	}
}

func TestLearnCatalogConcurrentPublishAndWithdraw(t *testing.T) {
	dbURL := migratedDB(t)
	apiURL, editorial := learnCatalogRoles(t, dbURL)
	publisher := learn.Publisher{DB: editorial}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	fixture := learndata.Read(t)[0]
	rev := fixture.Revisions[0]
	if err := publisher.Create(ctx, fixture.LessonIdentity); err != nil {
		t.Fatal(err)
	}
	if err := publisher.Publish(ctx, fixture.ID, 1, rev.Content, rev.ReviewedAt, rev.PublishedAt); err != nil {
		t.Fatal(err)
	}
	api, err := pgx.Connect(ctx, apiURL)
	if err != nil {
		t.Fatal(err)
	}
	defer api.Close(context.Background())
	lock, err := api.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer lock.Rollback(context.Background())
	var lockedRevision int
	if err := lock.QueryRow(ctx, "SELECT learn_lock_lesson($1::uuid)", fixture.ID).Scan(&lockedRevision); err != nil || lockedRevision != 1 {
		t.Fatalf("lock revision 1: got %d, %v", lockedRevision, err)
	}

	results := make(chan error, 2)
	go func() {
		results <- publisher.Publish(ctx, fixture.ID, 2, rev.Content, rev.ReviewedAt, rev.PublishedAt)
	}()
	go func() {
		results <- publisher.Withdraw(ctx, fixture.ID, 1, epoch)
	}()
	ticker := time.NewTicker(10 * time.Millisecond)
	defer ticker.Stop()
	for {
		var waiting int
		err := editorial.QueryRow(ctx, `
			SELECT count(*) FROM pg_stat_activity
			 WHERE datname = current_database() AND usename = current_user AND wait_event_type = 'Lock'
		`).Scan(&waiting)
		if err != nil {
			t.Fatalf("observe waiting editorial transactions: %v", err)
		}
		if waiting == 2 {
			break
		}
		select {
		case err := <-results:
			t.Fatalf("editorial transaction finished while the lesson was locked: %v", err)
		case <-ctx.Done():
			t.Fatal("both editorial transactions did not reach the lesson lock")
		case <-ticker.C:
		}
	}
	if err := lock.Commit(ctx); err != nil {
		t.Fatal(err)
	}
	for range 2 {
		if err := <-results; err != nil {
			t.Fatalf("concurrent editorial transaction: %v", err)
		}
	}
	var current int
	var oldWithdrawn, newOpen bool
	err = api.QueryRow(ctx, `
		SELECT l.current_revision, old.withdrawn_at IS NOT NULL, new.withdrawn_at IS NULL
		  FROM learn_lessons l
		  JOIN learn_lesson_revisions old ON old.lesson_id = l.id AND old.revision = 1
		  JOIN learn_lesson_revisions new ON new.lesson_id = l.id AND new.revision = 2
		 WHERE l.id = $1
	`, fixture.ID).Scan(&current, &oldWithdrawn, &newOpen)
	if err != nil || current != 2 || !oldWithdrawn || !newOpen {
		t.Fatalf("current=%d old-withdrawn=%t new-open=%t: %v", current, oldWithdrawn, newOpen, err)
	}
}
