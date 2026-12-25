package app_test

import (
	"bytes"
	"context"
	"errors"
	"io"
	"net/http"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/RenzoGT/cubecore/services/api/internal/identity"
	"github.com/RenzoGT/cubecore/services/api/internal/learn"
	"github.com/RenzoGT/cubecore/services/api/internal/social"
	"github.com/RenzoGT/cubecore/services/api/internal/testsupport/learndata"
	"github.com/RenzoGT/cubecore/services/api/internal/testsupport/mediadata"
	"github.com/RenzoGT/cubecore/services/api/internal/transport/httpapi"
)

const (
	previewPost = `mutation($candidate: PostCandidateInput!) {
		previewPost(candidate: $candidate) { previewId caption audience share: shared excluded solve
			result { source event rawMs penalty effectiveMs scramble ao5 { dnf effectiveMs } ao12 { dnf effectiveMs } }
			media { id durationMs width height } lesson { lessonId revision fixture } }
	}`
	createPost = `mutation($candidate: PostCandidateInput!, $preview: ID!, $key: ID!) {
		createPost(candidate: $candidate, previewId: $preview, idempotencyKey: $key) { postId revision deleted }
	}`
	readPost = `query($id: ID!) {
		post(id: $id) { id revision caption audience solve viewerSaved viewerReaction reactionCount commentCount
			author { id handle } result { source penalty rawMs effectiveMs scramble } lesson { fixture }
			media { id width height durationMs } }
	}`
	beginUpload = `mutation($in: BeginUploadInput!) {
		beginUpload(input: $in) { upload { mediaId state bytesReceived } capability { url contentType expiresAt } }
	}`
	uploadStatus = `query($id: ID!) { uploadStatus(mediaId: $id) { state bytesExpected bytesReceived failure } }`
	abandon      = `mutation($id: ID!, $op: ID!) { abandonUpload(mediaId: $id, operationId: $op) { state } }`
	grant        = `query($id: ID!, $purpose: PostMediaPurpose!) { postMediaGrant(postId: $id, purpose: $purpose) { url expiresAt } }`
	feed         = `query($kind: PostFeedKind!, $first: Int, $after: String) {
		postFeed(kind: $kind, first: $first, after: $after) { nodes { id } pageInfo { endCursor hasNextPage } }
	}`
	save        = `mutation($id: ID!, $op: ID!) { setPostSaved(postId: $id, saved: true, operationId: $op) { viewerSaved } }`
	react       = `mutation($id: ID!, $op: ID!, $reaction: PostReactionKind) { setPostReaction(postId: $id, reaction: $reaction, operationId: $op) { viewerReaction reactionCount } }`
	reactions   = `query($id: ID!) { postReactions(postId: $id) { nodes { member { id } kind } } }`
	addComment  = `mutation($id: ID!, $op: ID!, $parent: ID) { addPostComment(postId: $id, operationId: $op, parentId: $parent, text: "Fixture comment") { id parentId } }`
	comments    = `query($id: ID!, $parent: ID) { postComments(postId: $id, parentId: $parent) { nodes { id parentId replyCount author { id } } } }`
	previewEdit = `mutation($id: ID!, $rev: Int!, $candidate: EditPostCandidateInput!) { previewPostEdit(postId: $id, expectedRevision: $rev, candidate: $candidate) { previewId solve } }`
	editPost    = `mutation($id: ID!, $rev: Int!, $candidate: EditPostCandidateInput!, $preview: ID!, $op: ID!) { editPost(postId: $id, expectedRevision: $rev, candidate: $candidate, previewId: $preview, operationId: $op) { revision } }`
	deletePost  = `mutation($id: ID!, $rev: Int!, $op: ID!) { deletePost(postId: $id, expectedRevision: $rev, operationId: $op) { revision deleted } }`
	blockMember = `mutation($id: ID!, $op: ID!, $blocked: Boolean!) { setMemberBlocked(memberId: $id, blocked: $blocked, operationId: $op) }`
	attemptOne  = "30000000-0000-4000-8000-000000000001"
	attemptFive = "30000000-0000-4000-8000-000000000005"
)

func mediaWorker(t *testing.T, e *env) *social.Service {
	t.Helper()
	pool, err := pgxpool.New(context.Background(), e.dbURL)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	cfg := authConfig(e.dbURL)
	secret := identity.Secret{Key: cfg.AuthSecret.Key, Version: cfg.AuthSecret.Version}
	return social.New(pool, secret.Derive("be4-social"), e.clock.Now, mediadata.Processor{}, mediadata.Lessons{})
}

func requestMedia(t *testing.T, b *browser, method, path, mime, rangeHeader string, data []byte, status int) ([]byte, http.Header) {
	t.Helper()
	req, err := http.NewRequest(method, b.srv.URL+path, bytes.NewReader(data))
	if err != nil {
		t.Fatal("invalid fixture media grant")
	}
	req.Header.Set("Content-Type", mime)
	if rangeHeader != "" {
		req.Header.Set("Range", rangeHeader)
	}
	res, err := b.srv.Client().Do(req)
	if err != nil {
		t.Fatal("fixture transfer failed")
	}
	defer res.Body.Close()
	if res.StatusCode != status || !strings.Contains(res.Header.Get("Cache-Control"), "no-store") {
		t.Fatalf("media %s: HTTP %d, want %d, no-store required", method, res.StatusCode, status)
	}
	body, err := io.ReadAll(res.Body)
	if err != nil {
		t.Fatal("unable to read media response")
	}
	return body, res.Header
}

func beginClip(t *testing.T, b *browser, mediaType string, bytes int) (id, uploadURL, mime string) {
	t.Helper()
	in := map[string]any{"bytes": bytes, "mediaType": mediaType, "operationId": uuid.NewString()}
	r := b.gql(beginUpload, map[string]any{"in": in})
	expect(t, r, http.StatusOK, "")
	replay := b.gql(beginUpload, map[string]any{"in": in})
	expect(t, replay, http.StatusOK, "")
	id, uploadURL, mime = r.str("beginUpload", "upload", "mediaId"), r.str("beginUpload", "capability", "url"), r.str("beginUpload", "capability", "contentType")
	if id == "" || uploadURL == "" || mime == "" || replay.str("beginUpload", "upload", "mediaId") != id ||
		replay.str("beginUpload", "capability", "url") != uploadURL {
		t.Fatal("upload replay changed its capability or media")
	}
	return
}

func previewID(t *testing.T, b *browser, c map[string]any) string {
	t.Helper()
	r := b.gql(previewPost, map[string]any{"candidate": c})
	expect(t, r, http.StatusOK, "")
	id := r.str("previewPost", "previewId")
	if id == "" {
		t.Fatal("missing preview")
	}
	return id
}

func publish(t *testing.T, b *browser, c map[string]any) string {
	t.Helper()
	r := b.gql(createPost, map[string]any{"candidate": c, "preview": previewID(t, b, c), "key": uuid.NewString()})
	expect(t, r, http.StatusOK, "")
	return r.str("createPost", "postId")
}

func postCandidateFor(caption, audience string) map[string]any {
	return map[string]any{"caption": caption, "audience": audience, "requestFeedback": false,
		"share": []string{}, "mediaId": nil, "attempt": nil, "lesson": nil}
}

func attemptRef(id string, revision int) map[string]any {
	return map[string]any{"attemptId": id, "revision": revision}
}

// SOCIAL-01–05, PROFILE-02–05, API-03/04/06/07 through actual BE2 sessions.
func TestSocialPublishAndRevoke(t *testing.T) {
	tr := newTrio(t)
	e, a, b, c := tr.e, tr.owner, tr.fan, tr.third
	ctx := context.Background()
	worker := mediaWorker(t, e)
	expect(t, a.gql(syncDoc, map[string]any{"operations": initialOps(t)}), 200, "")
	expect(t, e.browser().gql(feed, map[string]any{"kind": "DISCOVERY"}), 200, "UNAUTHENTICATED")
	expect(t, a.request("/graphql", map[string]any{"query": previewPost}, map[string]string{"Origin": "https://wrong.example"}), 403, "FORBIDDEN")
	expect(t, b.gql(requestFollow, map[string]any{"id": tr.ownerID}), 200, "")
	expect(t, c.gql(decideFollow, map[string]any{"id": tr.fanID, "a": true}), 200, "NOT_FOUND")

	video := mediadata.Video("MP4")
	id, uploadURL, mime := beginClip(t, a, "MP4", len(video))
	candidate := postCandidateFor("Fixture video", "APPROVED_FOLLOWERS")
	candidate["mediaId"] = id
	candidate["attempt"] = attemptRef(attemptOne, 1)
	candidate["lesson"] = map[string]any{"lessonId": mediadata.SuneID, "revision": 1}
	expect(t, a.gql(previewPost, map[string]any{"candidate": candidate}), 200, "MEDIA_NOT_READY")
	expect(t, b.gql(uploadStatus, map[string]any{"id": id}), 200, "UNAVAILABLE")
	foreign := postCandidateFor("Foreign attachment", "MEMBERS")
	foreign["mediaId"] = id
	expect(t, b.gql(previewPost, map[string]any{"candidate": foreign}), 200, "UNAVAILABLE")
	requestMedia(t, a, http.MethodPut, uploadURL, "text/plain", "", video, 415)
	requestMedia(t, a, http.MethodPut, uploadURL, mime, "", append(bytes.Clone(video), 0), 413)
	requestMedia(t, a, http.MethodPut, uploadURL, mime, "", video, 204)
	requestMedia(t, a, http.MethodPut, uploadURL, mime, "", video, 204)
	expect(t, a.gql(previewPost, map[string]any{"candidate": candidate}), 200, "MEDIA_NOT_READY")
	status := a.gql(uploadStatus, map[string]any{"id": id})
	expect(t, status, 200, "")
	if status.str("uploadStatus", "state") != "PROCESSING" || field(status, "uploadStatus", "bytesReceived") != float64(len(video)) {
		t.Fatalf("upload progress: %s", status.Raw)
	}
	if ok, err := worker.ProcessOne(ctx); !ok || err != nil {
		t.Fatalf("process upload: %t %v", ok, err)
	}
	ready := a.gql(previewPost, map[string]any{"candidate": candidate})
	expect(t, ready, 200, "")
	if field(ready, "previewPost", "solve") != true || field(ready, "previewPost", "lesson", "fixture") != true ||
		ready.str("previewPost", "result", "source") != "TIMER" || field(ready, "previewPost", "result", "scramble") != nil {
		t.Fatalf("invalid card: %s", ready.Raw)
	}
	if e.count("SELECT count(*) FROM social_posts") != 0 || e.count("SELECT count(*) FROM social_outbox") != 0 {
		t.Fatal("processing or preview published content")
	}

	args := map[string]any{"candidate": candidate, "preview": ready.str("previewPost", "previewId"), "key": uuid.NewString()}
	var concurrent sync.WaitGroup
	responses := make(chan resp, 4)
	for range 4 {
		concurrent.Go(func() { responses <- a.clone().gql(createPost, args) })
	}
	concurrent.Wait()
	close(responses)
	var post string
	for r := range responses {
		expect(t, r, 200, "")
		id := r.str("createPost", "postId")
		if id == "" || post != "" && post != id {
			t.Fatal("parallel publish diverged")
		}
		post = id
	}
	if e.count("SELECT count(*) FROM social_posts") != 1 || e.count("SELECT count(*) FROM social_outbox") != 1 {
		t.Fatal("parallel retry created duplicate post or event")
	}
	candidate["caption"] = "Changed"
	expect(t, a.gql(createPost, args), 200, "IDEMPOTENCY_CONFLICT")
	candidate["caption"] = "Fixture video"

	p := map[string]any{"id": post}
	for _, viewer := range []*browser{b, c} {
		expect(t, viewer.gql(readPost, p), 200, "UNAVAILABLE")
		expect(t, viewer.gql(comments, p), 200, "UNAVAILABLE")
	}
	expect(t, a.gql(decideFollow, map[string]any{"id": tr.fanID, "a": true}), 200, "")
	expect(t, b.gql(readPost, p), 200, "")
	expect(t, c.gql(readPost, p), 200, "UNAVAILABLE")
	following := b.gql(feed, map[string]any{"kind": "FOLLOWING"})
	expect(t, following, 200, "")
	oldCursor := following.str("postFeed", "pageInfo", "endCursor")
	if oldCursor == "" {
		t.Fatal("following page missing post")
	}
	expectReason(t, c.gql(feed, map[string]any{"kind": "FOLLOWING", "after": oldCursor}), 200, "INVALID_INPUT", "INVALID_CURSOR")
	for _, value := range []any{"LIKE", "LIKE", "FIRE", nil, "LOVE"} {
		expect(t, b.gql(react, map[string]any{"id": post, "op": uuid.NewString(), "reaction": value}), 200, "")
	}
	r := a.gql(reactions, p)
	expect(t, r, 200, "")
	nodes := field(r, "postReactions", "nodes").([]any)
	if len(nodes) != 1 || nodes[0].(map[string]any)["kind"] != "LOVE" {
		t.Fatalf("reaction not replaced: %s", r.Raw)
	}
	expect(t, b.gql(reactions, p), 200, "UNAVAILABLE")
	commentOp := map[string]any{"id": post, "op": uuid.NewString()}
	root := b.gql(addComment, commentOp)
	expect(t, root, 200, "")
	rootID := root.str("addPostComment", "id")
	exact := b.gql(addComment, commentOp)
	expect(t, exact, 200, "")
	if exact.str("addPostComment", "id") != rootID {
		t.Fatal("comment replay duplicated")
	}
	reply := a.gql(addComment, map[string]any{"id": post, "op": uuid.NewString(), "parent": rootID})
	expect(t, reply, 200, "")
	expectReason(t, b.gql(addComment, map[string]any{"id": post, "op": uuid.NewString(), "parent": reply.str("addPostComment", "id")}), 200, "INVALID_INPUT", "REPLY_DEPTH")
	expect(t, b.gql(save, map[string]any{"id": post, "op": uuid.NewString()}), 200, "")
	if field(a.gql(readPost, p), "post", "viewerSaved") != false || field(b.gql(readPost, p), "post", "viewerSaved") != true {
		t.Fatal("saves leaked across accounts")
	}
	play := b.gql(grant, map[string]any{"id": post, "purpose": "PLAYBACK"})
	expect(t, play, 200, "")
	playURL := play.str("postMediaGrant", "url")
	out, _ := requestMedia(t, b, http.MethodGet, playURL, "", "bytes=0-7", nil, 206)
	if !bytes.Equal(out, video[:8]) {
		t.Fatal("wrong range returned")
	}
	poster := b.gql(grant, map[string]any{"id": post, "purpose": "POSTER"})
	expect(t, poster, 200, "")
	_, headers := requestMedia(t, b, http.MethodGet, poster.str("postMediaGrant", "url"), "", "", nil, 200)
	if headers.Get("Content-Type") != "image/png" {
		t.Fatal("wrong poster type")
	}
	expect(t, a.gql(removeFollower, map[string]any{"id": tr.fanID}), 200, "")
	for _, query := range []string{readPost, comments, reactions} {
		expect(t, b.gql(query, p), 200, "UNAVAILABLE")
	}
	expect(t, b.gql(grant, map[string]any{"id": post, "purpose": "PLAYBACK"}), 200, "UNAVAILABLE")
	for _, in := range []map[string]any{{"kind": "SAVED"}, {"kind": "FOLLOWING"}, {"kind": "FOLLOWING", "after": oldCursor}, {"kind": "DISCOVERY"}} {
		got := b.gql(feed, in)
		expect(t, got, 200, "")
		if len(field(got, "postFeed", "nodes").([]any)) != 0 {
			t.Fatalf("revoked feed entry: %s", got.Raw)
		}
	}
	e.clock.Advance(59 * time.Second)
	requestMedia(t, b, http.MethodGet, playURL, "", "", nil, 200)
	e.clock.Advance(time.Second)
	requestMedia(t, b, http.MethodGet, playURL, "", "", nil, 404)
	if strings.Contains(e.logs.String(), "grant=") || strings.Contains(e.logs.String(), "Fixture video") {
		t.Fatal("private data in service log")
	}

	edit := map[string]any{"caption": "Edited", "audience": "APPROVED_FOLLOWERS"}
	editArgs := map[string]any{"id": post, "rev": 1, "candidate": edit}
	epr := a.gql(previewEdit, editArgs)
	expect(t, epr, 200, "")
	editArgs["preview"], editArgs["op"] = epr.str("previewPostEdit", "previewId"), uuid.NewString()
	expect(t, a.gql(editPost, editArgs), 200, "")
	del := map[string]any{"id": post, "rev": 2, "op": uuid.NewString()}
	expect(t, a.gql(deletePost, del), 200, "")
	expect(t, a.gql(deletePost, del), 200, "")
	expect(t, a.gql(createPost, args), 200, "UNAVAILABLE")
	if e.trainingTotals(tr.ownerID).Attempts != 5 {
		t.Fatal("publication or deletion mutated training")
	}
}

func TestSocialSnapshotsAndRollback(t *testing.T) {
	e := newEnv(t)
	a, b := e.signup(adaUser, "Ana_Cubes"), e.signup(graceUser, "Bia_Cubes")
	expect(t, a.gql(syncDoc, map[string]any{"operations": initialOps(t)}), 200, "")
	c := postCandidateFor("", "MEMBERS")
	c["attempt"] = attemptRef(attemptOne, 1)
	// The same opaque attempt ID is not resolved through another member.
	expect(t, b.gql(previewPost, map[string]any{"candidate": c}), 200, "SYNC_REQUIRED")
	timeCard := publish(t, a, c)
	r := b.gql(readPost, map[string]any{"id": timeCard})
	expect(t, r, 200, "")
	if field(r, "post", "solve") != false || field(r, "post", "result", "effectiveMs") != float64(8000) {
		t.Fatalf("ordinary time card: %s", r.Raw)
	}

	c["share"] = []string{"METHOD"}
	expectReason(t, a.gql(previewPost, map[string]any{"candidate": c}), 200, "INVALID_INPUT", "SHARE_UNAVAILABLE")
	c["share"] = []string{"SCRAMBLE", "AO5"}
	c["attempt"] = attemptRef(attemptFive, 1)
	pr := a.gql(previewPost, map[string]any{"candidate": c})
	expect(t, pr, 200, "")
	if field(pr, "previewPost", "result", "ao5", "effectiveMs") != float64(10000) ||
		field(pr, "previewPost", "result", "scramble") == nil {
		t.Fatalf("average and scramble are not carried: %s", pr.Raw)
	}
	update := func(revision int, incidents []any, override any) {
		t.Helper()
		r := a.gql(syncDoc, map[string]any{"operations": []any{map[string]any{
			"operationId": uuid.NewString(), "kind": "ATTEMPT", "entityId": attemptOne, "action": "UPDATE",
			"expectedRevision": revision, "payload": map[string]any{"incidents": incidents, "override": override},
		}}})
		expect(t, r, 200, "")
		if !strings.Contains(r.Raw, "TrainingReceipt") {
			t.Fatalf("training correction: %s", r.Raw)
		}
	}
	update(1, []any{}, "PLUS_TWO")
	expect(t, a.gql(createPost, map[string]any{"candidate": c, "preview": pr.str("previewPost", "previewId"), "key": uuid.NewString()}), 200, "STALE_PREVIEW")
	c["share"] = []string{}
	c["attempt"] = attemptRef(attemptOne, 2)
	r = a.gql(previewPost, map[string]any{"candidate": c})
	expect(t, r, 200, "")
	if field(r, "previewPost", "result", "effectiveMs") != float64(10000) {
		t.Fatalf("single +2 missing: %s", r.Raw)
	}
	update(2, []any{
		map[string]any{"id": uuid.NewString(), "reason": "FINISH", "penalty": "PLUS_TWO"},
		map[string]any{"id": uuid.NewString(), "reason": "OTHER", "penalty": "PLUS_TWO"},
	}, nil)
	c["attempt"] = attemptRef(attemptOne, 3)
	expectReason(t, a.gql(previewPost, map[string]any{"candidate": c}), 200, "INVALID_INPUT", "ATTEMPT_INELIGIBLE")
	update(3, []any{}, "DNF")
	c["attempt"] = attemptRef(attemptOne, 4)

	v := mediadata.Video("WEBM")
	id, url, mime := beginClip(t, a, "WEBM", len(v))
	requestMedia(t, a, http.MethodPut, url, mime, "", v, 204)
	worker := mediaWorker(t, e)
	ctx := context.Background()
	if worked, err := worker.ProcessOne(ctx); err != nil || !worked {
		t.Fatalf("process %t %v", worked, err)
	}
	videoOnly := postCandidateFor("", "MEMBERS")
	videoOnly["mediaId"] = id
	videoPost := publish(t, a, videoOnly)
	if field(a.gql(readPost, map[string]any{"id": videoPost}), "post", "solve") != false {
		t.Fatal("video only received Solve badge")
	}
	c["mediaId"] = id
	dnf := publish(t, a, c)
	r = a.gql(readPost, map[string]any{"id": dnf})
	expect(t, r, 200, "")
	if field(r, "post", "solve") != true || r.str("post", "result", "penalty") != "DNF" ||
		field(r, "post", "result", "effectiveMs") != nil {
		t.Fatalf("DNF with video: %s", r.Raw)
	}

	ops := initialOps(t)
	manual := ops[1].(map[string]any)
	manualID := uuid.NewString()
	manual["operationId"], manual["entityId"] = uuid.NewString(), manualID
	manualPayload := manual["payload"].(map[string]any)
	manualPayload["source"], manualPayload["inspectionMs"], manualPayload["setup"] = "MANUAL", nil, nil
	expect(t, a.gql(syncDoc, map[string]any{"operations": []any{manual}}), 200, "")
	c["attempt"], c["mediaId"] = attemptRef(manualID, 1), nil
	manualPost := publish(t, a, c)
	r = a.gql(readPost, map[string]any{"id": manualPost})
	expect(t, r, 200, "")
	if r.str("post", "result", "source") != "MANUAL" || field(r, "post", "solve") != false {
		t.Fatalf("manual provenance: %s", r.Raw)
	}

	// Simulate failure at the end of the transaction, after post, receipt and
	// preview consumption were attempted. The same request must still work.
	text := postCandidateFor("Fixture text", "MEMBERS")
	args := map[string]any{"candidate": text, "preview": previewID(t, a, text), "key": uuid.NewString()}
	e.exec("ALTER TABLE social_outbox ADD CONSTRAINT reject_test_insert CHECK (kind <> 'PUBLISHED') NOT VALID")
	expect(t, a.gql(createPost, args), 200, "RETRY_LATER")
	if e.count("SELECT count(*) FROM social_posts WHERE caption = 'Fixture text'") != 0 ||
		e.count("SELECT count(*) FROM social_receipts WHERE operation_id = $1", args["key"]) != 0 {
		t.Fatal("partial publish leaked")
	}
	e.exec("ALTER TABLE social_outbox DROP CONSTRAINT reject_test_insert")
	expect(t, a.gql(createPost, args), 200, "")
	r = a.gql(readPost, map[string]any{"id": timeCard})
	expect(t, r, 200, "")
	if field(r, "post", "result", "effectiveMs") != float64(8000) {
		t.Fatalf("snapshot changed after training revisions: %s", r.Raw)
	}

	var firstID uuid.UUID
	rejected := errors.New("synthetic sink interruption")
	if did, err := worker.DispatchOne(ctx, func(_ context.Context, ev social.OutboxEvent) error {
		firstID = ev.ID
		return rejected
	}); !did || !errors.Is(err, rejected) {
		t.Fatalf("simulate dispatch interruption: %t %v", did, err)
	}
	e.clock.Advance(time.Minute)
	if did, err := worker.DispatchOne(ctx, func(_ context.Context, ev social.OutboxEvent) error {
		if ev.ID != firstID {
			t.Fatal("recovered dispatch changed event identity")
		}
		return nil
	}); !did || err != nil {
		t.Fatalf("recover dispatch: %t %v", did, err)
	}
	if e.count("SELECT count(*) FROM social_outbox WHERE delivered_at IS NOT NULL") != 1 {
		t.Fatal("delivery acknowledgement was not recorded once")
	}
}

func TestSocialPrivacyBlockAndCursor(t *testing.T) {
	tr := newTrio(t)
	a, b, c := tr.owner, tr.fan, tr.third
	vis := func(visibility string) {
		t.Helper()
		expect(t, a.gql(updateProfile, map[string]any{"in": map[string]any{"visibility": visibility}}), 200, "")
	}
	vis("PUBLIC")
	text := postCandidateFor("First", "MEMBERS")
	first := publish(t, a, text)
	tr.e.clock.Advance(time.Second)
	text["caption"] = "Second"
	second := publish(t, a, text)
	r := b.gql(feed, map[string]any{"kind": "DISCOVERY", "first": 1})
	expect(t, r, 200, "")
	rows := field(r, "postFeed", "nodes").([]any)
	if len(rows) != 1 || rows[0].(map[string]any)["id"] != second || field(r, "postFeed", "pageInfo", "hasNextPage") != true {
		t.Fatalf("unexpected first page: %s", r.Raw)
	}
	after := r.str("postFeed", "pageInfo", "endCursor")
	next := b.gql(feed, map[string]any{"kind": "DISCOVERY", "first": 1, "after": after})
	expect(t, next, 200, "")
	if field(next, "postFeed", "nodes").([]any)[0].(map[string]any)["id"] != first {
		t.Fatalf("unexpected second page: %s", next.Raw)
	}
	afterArgs := map[string]any{"kind": "DISCOVERY", "first": 1, "after": after}
	vis("PRIVATE")
	r = b.gql(feed, afterArgs)
	expect(t, r, 200, "")
	if len(field(r, "postFeed", "nodes").([]any)) != 0 {
		t.Fatal("old cursor bypassed profile privacy")
	}
	expect(t, b.gql(readPost, map[string]any{"id": first}), 200, "UNAVAILABLE")
	vis("PUBLIC")
	expect(t, b.gql(requestFollow, map[string]any{"id": tr.ownerID}), 200, "")
	expect(t, b.gql(addComment, map[string]any{"id": first, "op": uuid.NewString()}), 200, "")
	expect(t, b.gql(react, map[string]any{"id": first, "op": uuid.NewString(), "reaction": "LIKE"}), 200, "")
	expect(t, a.gql(blockMember, map[string]any{"id": tr.fanID, "op": uuid.NewString(), "blocked": true}), 200, "")
	expect(t, b.gql(readPost, map[string]any{"id": first}), 200, "UNAVAILABLE")
	expect(t, b.gql(requestFollow, map[string]any{"id": tr.ownerID}), 200, "NOT_FOUND")
	expect(t, b.profile(t, "ada_cubes", nil), 200, "NOT_FOUND")
	r = c.gql(readPost, map[string]any{"id": first})
	expect(t, r, 200, "")
	if field(r, "post", "reactionCount") != float64(0) || field(r, "post", "commentCount") != float64(0) {
		t.Fatalf("blocked interaction counted for third viewer: %s", r.Raw)
	}
	r = c.gql(comments, map[string]any{"id": first})
	expect(t, r, 200, "")
	if len(field(r, "postComments", "nodes").([]any)) != 0 {
		t.Fatalf("blocked comment exposed: %s", r.Raw)
	}
	expect(t, a.gql(blockMember, map[string]any{"id": tr.fanID, "op": uuid.NewString(), "blocked": false}), 200, "")
	expect(t, b.gql(readPost, map[string]any{"id": first}), 200, "")
	f := b.gql(feed, map[string]any{"kind": "FOLLOWING"})
	expect(t, f, 200, "")
	if len(field(f, "postFeed", "nodes").([]any)) != 0 {
		t.Fatal("unblocking restored a former follow")
	}
}

func TestSocialMediaFailureAbandonAndCleanup(t *testing.T) {
	e := newEnv(t)
	a := e.signup(adaUser, "Ana_Cubes")
	h := a.clone()
	worker := mediaWorker(t, e)
	ctx := context.Background()
	id, url, mime := beginClip(t, a, "MP4", 4)
	requestMedia(t, a, http.MethodPut, url, mime, "", []byte("junk"), 204)
	if ran, err := worker.ProcessOne(ctx); !ran || err != nil {
		t.Fatalf("invalid clip processing: %t %v", ran, err)
	}
	r := a.gql(uploadStatus, map[string]any{"id": id})
	expect(t, r, 200, "")
	if r.str("uploadStatus", "state") != "FAILED" || r.str("uploadStatus", "failure") != "INVALID_VIDEO" {
		t.Fatalf("invalid clip promoted: %s", r.Raw)
	}
	c := postCandidateFor("Fixture caption", "MEMBERS")
	c["mediaId"] = id
	expect(t, a.gql(previewPost, map[string]any{"candidate": c}), 200, "MEDIA_FAILED")

	v := mediadata.Video("MP4")
	abandoned, target, typeHeader := beginClip(t, a, "MP4", len(v))
	requestMedia(t, a, http.MethodPut, target, typeHeader, "", v, 204)
	r = h.gql(abandon, map[string]any{"id": abandoned, "op": uuid.NewString()})
	expect(t, r, 200, "")
	if r.str("abandonUpload", "state") != "EXPIRED" {
		t.Fatalf("failed to abandon: %s", r.Raw)
	}
	requestMedia(t, a, http.MethodPut, target, typeHeader, "", v, 404)
	if ran, err := worker.ProcessOne(ctx); ran || err != nil {
		t.Fatalf("abandoned job reconciled: %t %v", ran, err)
	}

	expired, target, typeHeader := beginClip(t, a, "MP4", len(v))
	e.clock.Advance(15 * time.Minute)
	requestMedia(t, a, http.MethodPut, target, typeHeader, "", v, 404)
	if err := worker.Cleanup(ctx); err != nil {
		t.Fatal(err)
	}
	if e.count("SELECT count(*) FROM social_media WHERE id = $1 AND state = 'EXPIRED'", expired) != 1 ||
		e.count("SELECT count(*) FROM social_local_objects") != 0 {
		t.Fatal("expired or failed bytes were not removed")
	}
}

type feedTracer struct{ queries atomic.Int64 }

func (m *feedTracer) TraceQueryStart(ctx context.Context, _ *pgx.Conn, _ pgx.TraceQueryStartData) context.Context {
	m.queries.Add(1)
	return ctx
}

func (*feedTracer) TraceQueryEnd(context.Context, *pgx.Conn, pgx.TraceQueryEndData) {}

func TestSocialFeedQueryCount(t *testing.T) {
	e := newEnv(t)
	author := e.signup(adaUser, "Ana_Cubes")
	viewer := e.signup(graceUser, "Bia_Cubes")
	ownerID, viewerID := author.memberID(t), viewer.memberID(t)

	ctx := context.Background()
	apiURL, editorial := learnCatalogRoles(t, e.dbURL)
	publisher := learn.Publisher{DB: editorial}
	fixture := learndata.Read(t)[0]
	rev := fixture.Revisions[0]
	if err := publisher.Create(ctx, fixture.LessonIdentity); err != nil {
		t.Fatal(err)
	}
	for _, revision := range []int{1, 2} {
		if err := publisher.Publish(ctx, fixture.ID, revision, rev.Content, rev.ReviewedAt, rev.PublishedAt); err != nil {
			t.Fatal(err)
		}
	}
	if err := publisher.Withdraw(ctx, fixture.ID, 2, epoch); err != nil {
		t.Fatal(err)
	}
	e.exec(`INSERT INTO follows (follower_id, followed_id, state, requested_at, accepted_at)
		VALUES ($1, $2, 'accepted', now(), now())`, viewerID, ownerID)
	publish(t, author, postCandidateFor("untagged", "MEMBERS"))
	savePosts := func() {
		e.exec(`INSERT INTO social_saves (member_id, post_id)
			SELECT $1, id FROM social_posts WHERE author_id = $2 ON CONFLICT DO NOTHING`, viewerID, ownerID)
	}
	savePosts()

	cfg, err := pgxpool.ParseConfig(apiURL)
	if err != nil {
		t.Fatal(err)
	}
	tracer := &feedTracer{}
	cfg.ConnConfig.Tracer = tracer
	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	auth := authConfig(apiURL)
	secret := &identity.Secret{Key: auth.AuthSecret.Key, Version: auth.AuthSecret.Version}
	service := identity.NewAuthService(identity.Config{DB: pool, Secret: secret, Now: e.clock.Now})
	principal, err := service.Authenticate(ctx, viewer.cookie(httpapi.AccessCookie))
	if err != nil {
		t.Fatal(err)
	}
	ctx = identity.WithPrincipal(ctx, principal)
	posts := social.New(pool, secret.Derive("be4-social"), e.clock.Now, nil, learn.New(pool, nil, e.clock.Now))
	first := 50
	checkPages := func(size int, wantSQL int64) {
		t.Helper()
		for _, kind := range []string{"DISCOVERY", "FOLLOWING", "SAVED"} {
			tracer.queries.Store(0)
			page, err := posts.Feed(ctx, kind, &first, nil)
			got := tracer.queries.Load()
			t.Logf("%s page=%d SQL statements=%d", kind, size, got)
			if err != nil || got != wantSQL || len(page.Nodes) != size {
				t.Fatalf("%s page %d: SQL=%d nodes=%d err=%v", kind, size, got, len(page.Nodes), err)
			}
			for _, post := range page.Nodes {
				switch post.Caption {
				case "open":
					if post.Lesson == nil || *post.Lesson != (social.Lesson{ID: fixture.ID, Revision: 1}) {
						t.Fatalf("%s did not project the open superseded pin: %+v", kind, post.Lesson)
					}
				default:
					if post.Lesson != nil {
						t.Fatalf("%s projected a lesson for %s: %+v", kind, post.Caption, post.Lesson)
					}
				}
			}
		}
	}
	checkPages(1, 1)
	e.exec(`UPDATE social_posts SET caption = 'open', lesson_id = $1, lesson_revision = 1 WHERE author_id = $2`, fixture.ID, ownerID)
	checkPages(1, 2)
	e.exec(`
		INSERT INTO social_posts (id, author_id, revision, published_at, caption, audience, request_feedback, lesson_id, lesson_revision)
		SELECT gen_random_uuid(), $1, 1, now(),
		       CASE n % 4 WHEN 0 THEN 'open' WHEN 1 THEN 'withdrawn' WHEN 2 THEN 'missing' ELSE 'legacy' END,
		       'MEMBERS', false, CASE WHEN n % 4 = 3 THEN $3::text ELSE $2::text END,
		       CASE n % 4 WHEN 1 THEN 2 WHEN 2 THEN 3 ELSE 1 END
		  FROM generate_series(1, 49) AS n
	`, ownerID, fixture.ID, fixture.Slug)
	savePosts()
	checkPages(50, 2)
}

func TestSocialPreviewExpiryAndConcurrentDelete(t *testing.T) {
	e := newEnv(t)
	a, b := e.signup(adaUser, "Ana_Cubes"), e.signup(graceUser, "Bia_Cubes")
	c := postCandidateFor("Fixture original", "MEMBERS")
	stale := previewID(t, a, c)
	e.clock.Advance(10 * time.Minute)
	e.signIn(a, adaUser)
	e.signIn(b, graceUser)
	expect(t, a.gql(createPost, map[string]any{"candidate": c, "preview": stale, "key": uuid.NewString()}), 200, "STALE_PREVIEW")
	args := map[string]any{"candidate": c, "preview": previewID(t, a, c), "key": uuid.NewString()}
	created := a.gql(createPost, args)
	expect(t, created, 200, "")
	id := created.str("createPost", "postId")
	e.clock.Advance(10 * time.Minute)
	e.signIn(a, adaUser)
	e.signIn(b, graceUser)
	replay := a.gql(createPost, args)
	expect(t, replay, 200, "")
	if replay.str("createPost", "postId") != id {
		t.Fatal("expired preview was evaluated before the original receipt")
	}
	edit := map[string]any{"caption": "Fixture edit", "audience": "APPROVED_FOLLOWERS"}
	editArgs := map[string]any{"id": id, "rev": 1, "candidate": edit}
	preview := a.gql(previewEdit, editArgs)
	expect(t, preview, 200, "")
	editArgs["preview"], editArgs["op"] = preview.str("previewPostEdit", "previewId"), uuid.NewString()
	deleteArgs := map[string]any{"id": id, "rev": 1, "op": uuid.NewString()}
	expect(t, b.gql(readPost, map[string]any{"id": id}), 200, "")
	editDone := make(chan resp, 1)
	go func() { editDone <- a.clone().gql(editPost, editArgs) }()
	del := a.gql(deletePost, deleteArgs)
	edited := <-editDone
	if (del.code() == "") == (edited.code() == "") {
		t.Fatalf("exactly one revision can commit: edit=%s delete=%s", edited.Raw, del.Raw)
	}
	if del.code() == "" {
		expect(t, edited, 200, "STALE_PREVIEW")
	} else {
		expect(t, del, 200, "STALE_PREVIEW")
	}
	expect(t, b.gql(readPost, map[string]any{"id": id}), 200, "UNAVAILABLE")
}

func TestSocialPublishRaceWithAbandon(t *testing.T) {
	e := newEnv(t)
	a := e.signup(adaUser, "Ana_Cubes")
	video := mediadata.Video("MP4")
	id, url, mime := beginClip(t, a, "MP4", len(video))
	started := time.Now()
	requestMedia(t, a, http.MethodPut, url, mime, "", video, 204)
	if worked, err := mediaWorker(t, e).ProcessOne(context.Background()); err != nil || !worked {
		t.Fatalf("process fixture: %t %v", worked, err)
	}
	t.Logf("synthetic MP4 1 s, %d bytes, HTTP PUT through local READY=%s", len(video), time.Since(started))

	c := postCandidateFor("", "MEMBERS")
	c["mediaId"] = id
	publishArgs := map[string]any{"candidate": c, "preview": previewID(t, a, c), "key": uuid.NewString()}
	abandonArgs := map[string]any{"id": id, "op": uuid.NewString()}
	done := make(chan resp, 1)
	go func() { done <- a.clone().gql(createPost, publishArgs) }()
	abandoned := a.gql(abandon, abandonArgs)
	created := <-done
	if (created.code() == "") == (abandoned.code() == "") {
		t.Fatalf("race committed both or neither: create=%s abandon=%s", created.Raw, abandoned.Raw)
	}
	if abandoned.code() == "" {
		expect(t, created, 200, "STALE_PREVIEW")
		if e.count("SELECT count(*) FROM social_posts") != 0 || e.count("SELECT count(*) FROM social_outbox") != 0 {
			t.Fatal("abandonment won but a post or event survived")
		}
	} else {
		expectReason(t, abandoned, 200, "INVALID_INPUT", "MEDIA_LINKED")
		if e.count("SELECT count(*) FROM social_posts WHERE media_id = $1", id) != 1 {
			t.Fatal("winning publication lost its attachment")
		}
	}
}
