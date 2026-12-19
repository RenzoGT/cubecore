package app_test

import (
	"context"
	"net/http"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/RenzoGT/cubecore/services/api/internal/platform/database"
	"github.com/RenzoGT/cubecore/services/api/internal/relationships"
)

const profileQuery = `query P($h: String!, $after: String) {
  profile(handle: $h) {
    id handle displayName visibility isViewer viewerFollowState followsViewer
    canViewContent canViewStatistics followerCount followingCount
    followers(first: 1, after: $after) { nodes { id handle } pageInfo { endCursor hasNextPage } }
    settings { statisticsVisibility }
  }
}`

func (b *browser) profile(t *testing.T, handle string, after *string) resp {
	t.Helper()
	vars := map[string]any{"h": handle}
	if after != nil {
		vars["after"] = *after
	}
	return b.gql(profileQuery, vars)
}

func field(r resp, path ...string) any {
	var v any = r.Data
	for _, p := range path {
		m, ok := v.(map[string]any)
		if !ok {
			return nil
		}
		v = m[p]
	}
	return v
}

func (b *browser) mutate(t *testing.T, q string, vars map[string]any) resp {
	t.Helper()
	return b.gql(q, vars)
}

const (
	requestFollow  = `mutation($id: ID!) { requestFollow(memberId: $id) { viewerFollowState canViewContent } }`
	decideFollow   = `mutation($id: ID!, $a: Boolean!) { decideFollow(requesterId: $id, accept: $a) }`
	removeFollower = `mutation($id: ID!) { removeFollower(memberId: $id) }`
	unfollow       = `mutation($id: ID!) { unfollow(memberId: $id) { viewerFollowState } }`
	updateProfile  = `mutation($in: UpdateProfileInput!) { updateProfile(input: $in) { visibility settings { statisticsVisibility } } }`
	followRequests = `query { followRequests { nodes { requester { id handle } requestedAt } pageInfo { hasNextPage } } }`
)

type trio struct {
	e                 *env
	owner, fan, third *browser
	ownerID, fanID    string
	thirdID           string
}

func newTrio(t *testing.T) trio {
	e := newEnv(t)
	tr := trio{e: e}
	tr.owner = e.signup(adaUser, "Ada_Cubes")
	tr.fan = e.signup(graceUser, "Grace_H")
	tr.third = e.signup(linusUser, "Linus_T")
	tr.ownerID, tr.fanID, tr.thirdID = tr.owner.memberID(t), tr.fan.memberID(t), tr.third.memberID(t)
	r := tr.owner.mutate(t, updateProfile, map[string]any{"in": map[string]any{"visibility": "PRIVATE"}})
	expect(t, r, http.StatusOK, "")
	return tr
}

// PROFILE-02: no self-follow, one pending request at most.
func TestProfile02SelfFollowAndDuplicateRequest(t *testing.T) {
	tr := newTrio(t)
	r := tr.owner.mutate(t, requestFollow, map[string]any{"id": tr.ownerID})
	expect(t, r, http.StatusOK, "BAD_USER_INPUT")
	for i := 0; i < 2; i++ {
		r = tr.fan.mutate(t, requestFollow, map[string]any{"id": tr.ownerID})
		expect(t, r, http.StatusOK, "")
		if field(r, "requestFollow", "viewerFollowState") != "PENDING" || field(r, "requestFollow", "canViewContent") != false {
			t.Fatalf("request = %s", r.Raw)
		}
	}
	reqs := tr.owner.gql(followRequests, nil)
	nodes, _ := field(reqs, "followRequests", "nodes").([]any)
	if len(nodes) != 1 {
		t.Fatalf("pending requests = %s", reqs.Raw)
	}
	if n := tr.e.count(`SELECT count(*) FROM follows WHERE followed_id = $1`, tr.ownerID); n != 1 {
		t.Fatalf("follow rows = %d", n)
	}
	// Following a public member is accepted at once.
	r = tr.owner.mutate(t, requestFollow, map[string]any{"id": tr.fanID})
	if field(r, "requestFollow", "viewerFollowState") != "ACCEPTED" {
		t.Fatalf("public follow = %s", r.Raw)
	}
	// Malformed and unknown IDs.
	expect(t, tr.fan.mutate(t, requestFollow, map[string]any{"id": "not-a-uuid"}), http.StatusOK, "BAD_USER_INPUT")
	expect(t, tr.fan.mutate(t, requestFollow, map[string]any{"id": uuid.NewString()}), http.StatusOK, "NOT_FOUND")
}

// PROFILE-03: only the followed member can decide a request.
func TestProfile03ThirdMemberCannotAccept(t *testing.T) {
	tr := newTrio(t)
	expect(t, tr.fan.mutate(t, requestFollow, map[string]any{"id": tr.ownerID}), http.StatusOK, "")
	for _, actor := range []*browser{tr.third, tr.fan} {
		r := actor.mutate(t, decideFollow, map[string]any{"id": tr.fanID, "a": true})
		expect(t, r, http.StatusOK, "NOT_FOUND")
	}
	p := tr.fan.profile(t, "ada_cubes", nil)
	if field(p, "profile", "viewerFollowState") != "PENDING" || field(p, "profile", "canViewContent") != false || field(p, "profile", "followers") != nil {
		t.Fatalf("requester gained access: %s", p.Raw)
	}
	// Declining deletes the request; a later decision has nothing to act on.
	r := tr.owner.mutate(t, decideFollow, map[string]any{"id": tr.fanID, "a": false})
	if field(r, "decideFollow") != "NONE" {
		t.Fatalf("decline = %s", r.Raw)
	}
	expect(t, tr.owner.mutate(t, decideFollow, map[string]any{"id": tr.fanID, "a": true}), http.StatusOK, "NOT_FOUND")
}

// PROFILE-04: access exists only between acceptance and removal, for direct
// and nested reads and for the content decision BE4 media must call.
func TestProfile04AcceptThenRemove(t *testing.T) {
	tr := newTrio(t)
	ctx := context.Background()
	svc := relationshipsFor(t, tr.e)
	owner, fan := uuid.MustParse(tr.ownerID), uuid.MustParse(tr.fanID)

	expect(t, tr.fan.mutate(t, requestFollow, map[string]any{"id": tr.ownerID}), http.StatusOK, "")
	if d, _ := svc.Access(ctx, fan, owner); d.CanViewContent {
		t.Fatal("pending request granted content access")
	}
	r := tr.owner.mutate(t, decideFollow, map[string]any{"id": tr.fanID, "a": true})
	if field(r, "decideFollow") != "ACCEPTED" {
		t.Fatalf("accept = %s", r.Raw)
	}
	p := tr.fan.profile(t, "Ada_Cubes", nil)
	if field(p, "profile", "canViewContent") != true || field(p, "profile", "followerCount") != float64(1) {
		t.Fatalf("accepted follower view = %s", p.Raw)
	}
	nodes, _ := field(p, "profile", "followers", "nodes").([]any)
	if len(nodes) != 1 {
		t.Fatalf("nested followers = %s", p.Raw)
	}
	if d, _ := svc.Access(ctx, fan, owner); !d.CanViewContent {
		t.Fatal("accepted follower denied")
	}
	// The owner sees that the follower follows them.
	if op := tr.owner.profile(t, "grace_h", nil); field(op, "profile", "followsViewer") != true {
		t.Fatalf("followsViewer = %s", op.Raw)
	}

	r = tr.owner.mutate(t, removeFollower, map[string]any{"id": tr.fanID})
	if field(r, "removeFollower") != true {
		t.Fatalf("remove = %s", r.Raw)
	}
	p = tr.fan.profile(t, "Ada_Cubes", nil)
	if field(p, "profile", "canViewContent") != false || field(p, "profile", "followers") != nil || field(p, "profile", "followerCount") != nil {
		t.Fatalf("removed follower still sees content: %s", p.Raw)
	}
	// BE4 media and post reads use the same decision: denied after removal.
	if d, _ := svc.Access(ctx, fan, owner); d.CanViewContent {
		t.Fatal("subsequent media authorization would be allowed")
	}
	// Unfollow of a public member.
	expect(t, tr.owner.mutate(t, requestFollow, map[string]any{"id": tr.fanID}), http.StatusOK, "")
	if r := tr.owner.mutate(t, unfollow, map[string]any{"id": tr.fanID}); field(r, "unfollow", "viewerFollowState") != "NONE" {
		t.Fatalf("unfollow = %s", r.Raw)
	}
}

// PROFILE-05: visibility and statistics changes apply to every read at once.
func TestProfile05VisibilityAndStatistics(t *testing.T) {
	tr := newTrio(t)
	// Start public with an accepted follower and a pending stranger.
	expect(t, tr.owner.mutate(t, updateProfile, map[string]any{"in": map[string]any{"visibility": "PUBLIC"}}), http.StatusOK, "")
	expect(t, tr.fan.mutate(t, requestFollow, map[string]any{"id": tr.ownerID}), http.StatusOK, "")
	p := tr.third.profile(t, "ada_cubes", nil)
	if field(p, "profile", "canViewContent") != true || field(p, "profile", "canViewStatistics") != false {
		t.Fatalf("public profile with private statistics = %s", p.Raw)
	}
	// The stranger pages the followers list, keeping a cursor.
	cursor, _ := field(p, "profile", "followers", "pageInfo", "endCursor").(string)
	if cursor == "" {
		t.Fatalf("no cursor: %s", p.Raw)
	}

	r := tr.owner.mutate(t, updateProfile, map[string]any{"in": map[string]any{"visibility": "PRIVATE", "statisticsVisibility": "AUDIENCE"}})
	if field(r, "updateProfile", "visibility") != "PRIVATE" || field(r, "updateProfile", "settings", "statisticsVisibility") != "AUDIENCE" {
		t.Fatalf("update = %s", r.Raw)
	}
	expect(t, tr.third.mutate(t, requestFollow, map[string]any{"id": tr.ownerID}), http.StatusOK, "")

	// The pending stranger: minimal discovery data, nothing else, and the
	// saved cursor no longer yields a page.
	p = tr.third.profile(t, "ada_cubes", &cursor)
	expect(t, p, http.StatusOK, "")
	if field(p, "profile", "handle") != "Ada_Cubes" || field(p, "profile", "canViewContent") != false ||
		field(p, "profile", "canViewStatistics") != false || field(p, "profile", "followers") != nil ||
		field(p, "profile", "followerCount") != nil || field(p, "profile", "settings") != nil ||
		field(p, "profile", "viewerFollowState") != "PENDING" {
		t.Fatalf("private profile leaked to a pending viewer: %s", p.Raw)
	}
	// The accepted follower keeps access and now sees statistics.
	p = tr.fan.profile(t, "ada_cubes", nil)
	if field(p, "profile", "canViewContent") != true || field(p, "profile", "canViewStatistics") != true {
		t.Fatalf("follower view = %s", p.Raw)
	}
	// Hiding statistics again applies to the follower immediately.
	expect(t, tr.owner.mutate(t, updateProfile, map[string]any{"in": map[string]any{"statisticsVisibility": "ONLY_ME"}}), http.StatusOK, "")
	if p = tr.fan.profile(t, "ada_cubes", nil); field(p, "profile", "canViewStatistics") != false {
		t.Fatalf("hidden statistics visible: %s", p.Raw)
	}
	// The owner always sees everything, including settings.
	p = tr.owner.profile(t, "ada_cubes", nil)
	if field(p, "profile", "isViewer") != true || field(p, "profile", "canViewStatistics") != true || field(p, "profile", "settings", "statisticsVisibility") != "ONLY_ME" {
		t.Fatalf("owner view = %s", p.Raw)
	}
	// A cursor issued to another viewer is rejected.
	ownerCursor, _ := field(p, "profile", "followers", "pageInfo", "endCursor").(string)
	if r := tr.fan.profile(t, "ada_cubes", &ownerCursor); r.code() != "BAD_USER_INPUT" {
		t.Fatalf("foreign cursor = %s", r.Raw)
	}
	// Suspended and missing members are indistinguishable.
	tr.e.exec(`UPDATE members SET status = 'suspended' WHERE id = $1`, tr.thirdID)
	for _, h := range []string{"linus_t", "nobody_here"} {
		r := tr.fan.profile(t, h, nil)
		expect(t, r, http.StatusOK, "NOT_FOUND")
		if field(r, "profile") != nil {
			t.Fatalf("%s: %s", h, r.Raw)
		}
	}
	// Private fields are not part of the schema.
	for _, f := range []string{"email", "emailNormalized", "status", "handleNormalized"} {
		r := tr.fan.gql(`query { profile(handle: "ada_cubes") { `+f+` } }`, nil)
		if r.Status != http.StatusUnprocessableEntity {
			t.Fatalf("%s: %s", f, r.Raw)
		}
	}
}

// PROFILE-06: a shared link opened before sign-in returns only a safe local
// destination, and the server rechecks the signed-in member's access.
func TestProfile06SafeDestinationAndRecheck(t *testing.T) {
	tr := newTrio(t)
	tr.e.clock.Advance(16 * time.Minute) // a fresh throttle window for Linus
	b := tr.e.browser()
	r := b.post("/auth/login/start", map[string]any{"returnTo": "/u/Ada_Cubes"})
	if r.str("returnTo") != "/u/Ada_Cubes" {
		t.Fatalf("returnTo = %s", r.Raw)
	}
	r = b.exchange("PASSWORD", tr.e.fresh(linusUser))
	r = b.verify("/auth/login/verify", r.str("challenge", "id"), tr.e.mail.last(t, linusUser.email).Code)
	expect(t, r, http.StatusOK, "")
	if r.str("returnTo") != "/u/Ada_Cubes" {
		t.Fatalf("signed-in returnTo = %s", r.Raw)
	}
	// Linus is not a follower of the private profile.
	p := b.profile(t, "ada_cubes", nil)
	if field(p, "profile", "canViewContent") != false || field(p, "profile", "followers") != nil {
		t.Fatalf("destination served without access: %s", p.Raw)
	}
	// Anonymous reads are denied outright.
	expect(t, tr.e.browser().profile(t, "ada_cubes", nil), http.StatusOK, "UNAUTHENTICATED")
}

func relationshipsFor(t *testing.T, e *env) *relationships.Service {
	t.Helper()
	pool := openPool(t, e.dbURL)
	return relationships.NewService(pool, nil, nil)
}

func openPool(t *testing.T, dbURL string) *pgxpool.Pool {
	t.Helper()
	pool, err := database.OpenPool(context.Background(), dbURL, database.PoolOptions{MaxConns: 2})
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	return pool
}
