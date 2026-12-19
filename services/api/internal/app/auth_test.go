package app_test

import (
	"context"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/RenzoGT/cubecore/services/api/internal/app"
	"github.com/RenzoGT/cubecore/services/api/internal/identity"
	"github.com/RenzoGT/cubecore/services/api/internal/transport/httpapi"
)

// AUTH-01: verified signup, locked-out unverified state, one account, no
// callback reuse.
func TestAuth01VerifiedSignupCreatesOneAccount(t *testing.T) {
	e := newEnv(t)
	b := e.browser()
	b.start()
	r := b.exchange("PASSWORD", e.fresh(adaUser))
	expect(t, r, http.StatusOK, "")
	if r.str("step") != "VERIFY_EMAIL" || b.cookie(httpapi.AccessCookie) != "" {
		t.Fatalf("unbound proof must require email verification without a session: %s", r.Raw)
	}
	// Unverified: cannot finish signup, has no session.
	expectReason(t, b.post("/auth/signup/complete", map[string]any{"handle": "Ada_Cubes", "displayName": "Ada", "ageConfirmed": true}),
		http.StatusBadRequest, "BAD_USER_INPUT", "LOGIN_EXPIRED")
	expect(t, b.me(), http.StatusOK, "UNAUTHENTICATED")
	if n := e.count(`SELECT count(*) FROM members WHERE email_normalized = $1`, adaUser.email); n != 0 {
		t.Fatalf("member created before verification: %d", n)
	}

	code := e.mail.last(t, adaUser.email).Code
	signupChallenge := r.str("challenge", "id")
	r = b.verify("/auth/signup/verify", signupChallenge, code)
	expect(t, r, http.StatusOK, "")
	if r.str("step") != "CHOOSE_HANDLE" {
		t.Fatalf("step = %s", r.Raw)
	}
	// Input rules.
	expectReason(t, b.post("/auth/signup/complete", map[string]any{"handle": "ad", "displayName": "Ada", "ageConfirmed": true}), 400, "BAD_USER_INPUT", "HANDLE_INVALID")
	expectReason(t, b.post("/auth/signup/complete", map[string]any{"handle": "Support", "displayName": "Ada", "ageConfirmed": true}), 400, "BAD_USER_INPUT", "HANDLE_INVALID")
	expectReason(t, b.post("/auth/signup/complete", map[string]any{"handle": "Ada_Cubes", "displayName": "  ", "ageConfirmed": true}), 400, "BAD_USER_INPUT", "DISPLAY_NAME_INVALID")
	expectReason(t, b.post("/auth/signup/complete", map[string]any{"handle": "Ada_Cubes", "displayName": "Ada"}), 400, "BAD_USER_INPUT", "AGE_REQUIRED")

	r = b.post("/auth/signup/complete", map[string]any{"handle": "Ada_Cubes", "displayName": "Ada Cuber", "ageConfirmed": true})
	expect(t, r, http.StatusOK, "")
	if r.str("step") != "SIGNED_IN" || b.cookie(httpapi.AccessCookie) == "" || b.cookie(httpapi.LoginCookie) != "" {
		t.Fatalf("signup did not sign in: %s", r.Raw)
	}
	me := b.me()
	expect(t, me, http.StatusOK, "")
	if me.str("me", "handle") != "Ada_Cubes" || me.str("me", "displayName") != "Ada Cuber" {
		t.Fatalf("me = %s", me.Raw)
	}

	// Replaying either callback with the same browser fails.
	expectReason(t, b.post("/auth/signup/complete", map[string]any{"handle": "Ada_Again", "displayName": "Ada", "ageConfirmed": true}), 400, "BAD_USER_INPUT", "LOGIN_EXPIRED")
	expectReason(t, b.verify("/auth/signup/verify", signupChallenge, code), 400, "BAD_USER_INPUT", "LOGIN_EXPIRED")
	if n := e.count(`SELECT count(*) FROM members WHERE email_normalized = $1`, adaUser.email); n != 1 {
		t.Fatalf("members = %d, want 1", n)
	}
	if n := e.count(`SELECT count(*) FROM auth_identities WHERE subject = $1`, adaUser.subject); n != 1 {
		t.Fatalf("identities = %d, want 1", n)
	}
}

// PROFILE-01 and AUTH-01: concurrent handles differing only in case.
func TestProfile01ConcurrentHandleRace(t *testing.T) {
	e := newEnv(t)
	ready := func(u user) *browser {
		b := e.browser()
		b.start()
		r := b.exchange("PASSWORD", e.fresh(u))
		r = b.verify("/auth/signup/verify", r.str("challenge", "id"), e.mail.last(t, u.email).Code)
		if r.str("step") != "CHOOSE_HANDLE" {
			t.Fatalf("step = %s", r.Raw)
		}
		return b
	}
	for round := 0; round < 5; round++ {
		handle := []string{"Racer", "racer"}
		users := []user{
			{subject: "sub-r1-" + string(rune('a'+round)), provider: identity.ProviderPassword, email: "r1" + string(rune('a'+round)) + "@example.test"},
			{subject: "sub-r2-" + string(rune('a'+round)), provider: identity.ProviderPassword, email: "r2" + string(rune('a'+round)) + "@example.test"},
		}
		bs := []*browser{ready(users[0]), ready(users[1])}
		name := handle[0] + string(rune('a'+round))
		results := make([]resp, 2)
		var wg sync.WaitGroup
		for i := range bs {
			wg.Add(1)
			go func(i int) {
				defer wg.Done()
				h := name
				if i == 1 {
					h = strings.ToLower(name)
				}
				results[i] = bs[i].post("/auth/signup/complete", map[string]any{"handle": h, "displayName": "Racer", "ageConfirmed": true})
			}(i)
		}
		wg.Wait()
		won, lost := -1, -1
		for i, r := range results {
			switch {
			case r.Status == 200:
				won = i
			case r.Status == 409 && r.reason() == "HANDLE_TAKEN":
				lost = i
			}
		}
		if won < 0 || lost < 0 {
			t.Fatalf("round %d: want one winner and one HANDLE_TAKEN, got %s | %s", round, results[0].Raw, results[1].Raw)
		}
		if n := e.count(`SELECT count(*) FROM members WHERE handle_normalized = lower($1)`, name); n != 1 {
			t.Fatalf("round %d: %d members with the handle", round, n)
		}
		if n := e.count(`SELECT count(*) FROM members WHERE email_normalized = $1`, users[lost].email); n != 0 {
			t.Fatal("partial account for the loser")
		}
		// The loser keeps its verified transaction and picks another handle.
		r := bs[lost].post("/auth/signup/complete", map[string]any{"handle": name + "_2", "displayName": "Racer", "ageConfirmed": true})
		expect(t, r, http.StatusOK, "")
	}
	if n := e.count(`SELECT count(*) FROM members m WHERE NOT EXISTS (SELECT 1 FROM auth_identities i WHERE i.member_id = m.id) AND email_normalized IS NOT NULL`); n != 0 {
		t.Fatalf("%d members without identity", n)
	}
}

// AUTH-02: a correct password, a provider token, a refreshed token or a
// copied challenge handle gives nothing before the bound code succeeds.
func TestAuth02NothingBeforeTheBoundChallenge(t *testing.T) {
	e := newEnv(t)
	e.signup(adaUser, "Ada_Cubes")

	a := e.browser()
	a.start()
	e.clock.Advance(time.Second)
	auth := e.clock.Now()
	proof := e.provider.proof(adaUser, auth)
	r := a.exchange("PASSWORD", proof)
	expect(t, r, http.StatusOK, "")
	if r.str("step") != "SIGN_IN_CODE" || a.cookie(httpapi.AccessCookie) != "" {
		t.Fatalf("password alone must not sign in: %s", r.Raw)
	}
	challenge := r.str("challenge", "id")
	code := e.mail.last(t, adaUser.email).Code
	expect(t, a.me(), http.StatusOK, "UNAUTHENTICATED")
	expect(t, a.post("/auth/offline/nonce", map[string]any{}), http.StatusUnauthorized, "UNAUTHENTICATED")

	// The provider token as a credential: ignored as bearer, rejected as cookie.
	expect(t, a.request("/graphql", map[string]any{"query": "{ me { id } }"}, map[string]string{"Authorization": "Bearer " + proof}), http.StatusOK, "UNAUTHENTICATED")
	c := e.browser()
	c.setCookie(httpapi.AccessCookie, proof)
	expect(t, c.me(), http.StatusUnauthorized, "UNAUTHENTICATED")

	// A refreshed copy of the same authentication in another browser.
	refreshed := e.provider.proof(adaUser, auth)
	b := e.browser()
	b.start()
	expectReason(t, b.exchange("PASSWORD", refreshed), http.StatusUnauthorized, "UNAUTHENTICATED", "PROOF_REJECTED")
	// The copied challenge handle and the right code from another browser.
	expectReason(t, b.verify("/auth/login/verify", challenge, code), http.StatusBadRequest, "BAD_USER_INPUT", "CODE_REJECTED")
	if b.cookie(httpapi.AccessCookie) != "" {
		t.Fatal("other browser got a session")
	}
	// The refreshed copy may resume only the original transaction.
	r = a.exchange("PASSWORD", refreshed)
	expect(t, r, http.StatusOK, "")
	if r.str("step") != "SIGN_IN_CODE" {
		t.Fatalf("resume = %s", r.Raw)
	}
	// A stale proof (authenticated more than 300 s ago) is rejected.
	s := e.browser()
	s.start()
	expectReason(t, s.exchange("PASSWORD", e.provider.proof(adaUser, e.clock.Now().Add(-301*time.Second))), 401, "UNAUTHENTICATED", "PROOF_REJECTED")
	// An unknown token is rejected the same way.
	expectReason(t, s.exchange("PASSWORD", "not-a-provider-token"), 401, "UNAUTHENTICATED", "PROOF_REJECTED")

	// The bound browser still succeeds with the original code.
	r = a.verify("/auth/login/verify", challenge, code)
	expect(t, r, http.StatusOK, "")
	expect(t, a.me(), http.StatusOK, "")
}

// AUTH-03: expiry boundary, purpose, resend, expired transaction, five
// failures, mail outage and parallel redemption.
func TestAuth03ChallengeRules(t *testing.T) {
	e := newEnv(t)
	e.signup(adaUser, "Ada_Cubes")
	begin := func() (*browser, string, string) {
		b := e.browser()
		b.start()
		r := b.exchange("PASSWORD", e.fresh(adaUser))
		expect(t, r, http.StatusOK, "")
		return b, r.str("challenge", "id"), e.mail.last(t, adaUser.email).Code
	}

	t.Run("299 seconds accepted", func(t *testing.T) {
		b, id, code := begin()
		e.clock.Advance(299 * time.Second)
		expect(t, b.verify("/auth/login/verify", id, code), http.StatusOK, "")
	})
	t.Run("300 seconds rejected", func(t *testing.T) {
		e.clock.Advance(16 * time.Minute) // fresh throttle window
		b, id, code := begin()
		e.clock.Advance(300 * time.Second)
		expectReason(t, b.verify("/auth/login/verify", id, code), 400, "BAD_USER_INPUT", "CODE_REJECTED")
	})
	t.Run("wrong purpose", func(t *testing.T) {
		e.clock.Advance(16 * time.Minute)
		b, id, code := begin()
		expectReason(t, b.verify("/auth/signup/verify", id, code), 400, "BAD_USER_INPUT", "CODE_REJECTED")
		expect(t, b.verify("/auth/login/verify", id, code), http.StatusOK, "")
	})
	t.Run("stale resend", func(t *testing.T) {
		e.clock.Advance(16 * time.Minute)
		b, id, code := begin()
		r := b.post("/auth/challenge/resend", map[string]any{})
		expect(t, r, http.StatusTooManyRequests, "RATE_LIMITED")
		if r.Header.Get("Retry-After") != "60" {
			t.Fatalf("Retry-After = %q", r.Header.Get("Retry-After"))
		}
		e.clock.Advance(60 * time.Second)
		r = b.post("/auth/challenge/resend", map[string]any{})
		expect(t, r, http.StatusOK, "")
		newID, newCode := r.str("challenge", "id"), e.mail.last(t, adaUser.email).Code
		expectReason(t, b.verify("/auth/login/verify", id, code), 400, "BAD_USER_INPUT", "CODE_REJECTED")
		expect(t, b.verify("/auth/login/verify", newID, newCode), http.StatusOK, "")
	})
	t.Run("expired transaction", func(t *testing.T) {
		e.clock.Advance(16 * time.Minute)
		b, id, code := begin()
		e.clock.Advance(identity.LoginTTL)
		expectReason(t, b.verify("/auth/login/verify", id, code), 400, "BAD_USER_INPUT", "LOGIN_EXPIRED")
	})
	t.Run("five failures end the challenge durably", func(t *testing.T) {
		e.clock.Advance(16 * time.Minute)
		b, id, code := begin()
		for i := 1; i <= identity.MaxCodeFailures; i++ {
			expectReason(t, b.verify("/auth/login/verify", id, wrongCode(code)), 400, "BAD_USER_INPUT", "CODE_REJECTED")
			// Each failure is committed although the request failed.
			if n := e.count(`SELECT failed_attempts FROM auth_challenges WHERE id = $1`, id); n != i {
				t.Fatalf("failed_attempts = %d after %d failures", n, i)
			}
		}
		expectReason(t, b.verify("/auth/login/verify", id, code), 400, "BAD_USER_INPUT", "CODE_REJECTED")
		if b.cookie(httpapi.AccessCookie) != "" {
			t.Fatal("session after exhausted challenge")
		}
	})
	t.Run("mail outage", func(t *testing.T) {
		e.clock.Advance(16 * time.Minute)
		e.mail.setDown(true)
		b := e.browser()
		b.start()
		before := e.mail.count()
		r := b.exchange("PASSWORD", e.fresh(adaUser))
		expect(t, r, http.StatusServiceUnavailable, "UNAVAILABLE")
		if r.Errors[0].Extensions["requestId"] == "" {
			t.Fatal("UNAVAILABLE without requestId")
		}
		if n := e.count(`SELECT count(*) FROM auth_challenges WHERE superseded_at IS NULL AND consumed_at IS NULL AND issued_at = $1`, e.clock.Now()); n != 0 {
			t.Fatalf("%d undeliverable challenges stay valid", n)
		}
		e.mail.setDown(false)
		e.clock.Advance(60 * time.Second)
		r = b.post("/auth/challenge/resend", map[string]any{})
		expect(t, r, http.StatusOK, "")
		if e.mail.count() != before+1 {
			t.Fatal("resend did not deliver")
		}
		expect(t, b.verify("/auth/login/verify", r.str("challenge", "id"), e.mail.last(t, adaUser.email).Code), http.StatusOK, "")
	})
	t.Run("parallel valid submissions", func(t *testing.T) {
		e.clock.Advance(16 * time.Minute)
		b, id, code := begin()
		families := e.count(`SELECT count(*) FROM session_families`)
		const n = 6
		results := make([]resp, n)
		var wg sync.WaitGroup
		for i := 0; i < n; i++ {
			tab := b.clone()
			wg.Add(1)
			go func(i int) {
				defer wg.Done()
				results[i] = tab.verify("/auth/login/verify", id, code)
			}(i)
		}
		wg.Wait()
		ok := 0
		for _, r := range results {
			if r.Status == 200 {
				ok++
			} else if r.Status != 400 {
				t.Fatalf("unexpected %s", r.Raw)
			}
		}
		if ok != 1 {
			t.Fatalf("%d redemptions succeeded, want 1", ok)
		}
		if got := e.count(`SELECT count(*) FROM session_families`); got != families+1 {
			t.Fatalf("families %d -> %d, want exactly one more", families, got)
		}
	})
}

// AUTH-03: durable throttles survive a restart and reopen after the window.
func TestAuth03DurableSendThrottle(t *testing.T) {
	e := newEnv(t)
	e.signup(adaUser, "Ada_Cubes")
	e.clock.Advance(16 * time.Minute)
	b := e.browser()
	b.start()
	expect(t, b.exchange("PASSWORD", e.fresh(adaUser)), http.StatusOK, "")
	for i := 0; i < 2; i++ {
		e.clock.Advance(61 * time.Second)
		expect(t, b.post("/auth/challenge/resend", map[string]any{}), http.StatusOK, "")
	}
	e.clock.Advance(61 * time.Second)
	expect(t, b.post("/auth/challenge/resend", map[string]any{}), http.StatusTooManyRequests, "RATE_LIMITED")

	// A second instance over the same database sees the same counters.
	other := &browser{e: e, srv: e.start(authConfig(e.dbURL)), cookies: map[string]string{}}
	other.start()
	r := other.exchange("PASSWORD", e.fresh(adaUser))
	expect(t, r, http.StatusTooManyRequests, "RATE_LIMITED")
	if r.Header.Get("Retry-After") == "" {
		t.Fatal("missing Retry-After")
	}
	if n := e.count(`SELECT count(*) FROM auth_rate_events WHERE action = 'send:account'`); n < 3 {
		t.Fatalf("send events = %d", n)
	}
	// The window rolls; nothing is locked permanently.
	e.clock.Advance(identity.ThrottleWindow)
	other.start()
	expect(t, other.exchange("PASSWORD", e.fresh(adaUser)), http.StatusOK, "")
}

// AUTH-04: Google never merges on email, linking is explicit and cannot
// promote a pending password transaction.
func TestAuth04GoogleLinking(t *testing.T) {
	e := newEnv(t)
	ada := e.signup(adaUser, "Ada_Cubes")
	adaID := ada.memberID(t)
	google := user{subject: "google-ada", provider: identity.ProviderGoogle, email: adaUser.email, verified: true}

	// Matching email, unlinked subject: signup path, never a merge.
	b := e.browser()
	b.start()
	r := b.exchange("GOOGLE", e.fresh(google))
	expect(t, r, http.StatusOK, "")
	if r.str("step") != "VERIFY_EMAIL" || b.cookie(httpapi.AccessCookie) != "" {
		t.Fatalf("unlinked Google signed in: %s", r.Raw)
	}
	expectReason(t, b.verify("/auth/signup/verify", r.str("challenge", "id"), e.mail.last(t, adaUser.email).Code), 409, "CONFLICT", "ACCOUNT_EXISTS")
	if n := e.count(`SELECT count(*) FROM auth_identities WHERE member_id = $1`, adaID); n != 1 {
		t.Fatalf("identities for Ada = %d", n)
	}

	// Explicit linking needs a recent primary sign-in.
	e.clock.Advance(identity.ReauthWindow + time.Second)
	expectReason(t, ada.post("/auth/link/google", map[string]any{"proof": e.fresh(google)}), 403, "FORBIDDEN", "REAUTH_REQUIRED")
	e.clock.Advance(16 * time.Minute)
	ada = e.browser()
	e.signIn(ada, adaUser)
	expect(t, ada.post("/auth/link/google", map[string]any{"proof": e.fresh(google)}), http.StatusOK, "")

	// Linked Google signs in without a code.
	g := e.browser()
	r = e.signIn(g, google)
	if r.str("step") != "SIGNED_IN" || g.memberID(t) != adaID {
		t.Fatalf("linked Google sign-in = %s", r.Raw)
	}

	// The same subject cannot be linked to another member.
	grace := e.signup(graceUser, "Grace_H")
	expectReason(t, grace.post("/auth/link/google", map[string]any{"proof": e.fresh(google)}), 409, "CONFLICT", "IDENTITY_IN_USE")

	// A Google proof cannot promote a pending password transaction.
	e.clock.Advance(16 * time.Minute)
	p := e.browser()
	p.start()
	r = p.exchange("PASSWORD", e.fresh(adaUser))
	if r.str("step") != "SIGN_IN_CODE" {
		t.Fatalf("step = %s", r.Raw)
	}
	expectReason(t, p.exchange("GOOGLE", e.fresh(google)), 401, "UNAUTHENTICATED", "PROOF_REJECTED")
	if p.cookie(httpapi.AccessCookie) != "" {
		t.Fatal("Google promoted the pending transaction")
	}

	// A bound Google identity whose address changed is rejected.
	changed := google
	changed.email = "ada.new@example.test"
	c := e.browser()
	c.start()
	expectReason(t, c.exchange("GOOGLE", e.fresh(changed)), 401, "UNAUTHENTICATED", "PROOF_REJECTED")
	// An unverified Google address is rejected.
	unverified := google
	unverified.verified = false
	c.start()
	expectReason(t, c.exchange("GOOGLE", e.fresh(unverified)), 401, "UNAUTHENTICATED", "PROOF_REJECTED")
}

// AUTH-05: neutral recovery, provider reset and disable, suspension.
func TestAuth05RecoveryRevocationAndSuspension(t *testing.T) {
	e := newEnv(t)
	ada := e.signup(adaUser, "Ada_Cubes")

	t.Run("neutral recovery", func(t *testing.T) {
		var bodies []string
		for _, email := range []string{adaUser.email, "nobody@example.test", "not an address", adaUser.email, adaUser.email, adaUser.email} {
			r := e.browser().post("/auth/recovery", map[string]any{"email": email})
			if r.Status != http.StatusAccepted {
				t.Fatalf("recovery %q = %d", email, r.Status)
			}
			bodies = append(bodies, r.Raw)
		}
		for _, b := range bodies {
			if b != bodies[0] {
				t.Fatalf("recovery responses differ: %q vs %q", b, bodies[0])
			}
		}
		e.provider.mu.Lock()
		resets := append([]string(nil), e.provider.resets...)
		e.provider.mu.Unlock()
		// Ada's address hit the per-address limit of 3; the rest were silent.
		if len(resets) != 4 || strings.Count(strings.Join(resets, ","), adaUser.email) != 3 {
			t.Fatalf("resets forwarded = %v", resets)
		}
	})

	t.Run("provider password change revokes old families", func(t *testing.T) {
		old := ada.clone()
		e.provider.setState(adaUser.subject, identity.ProviderState{Exists: true, CredentialVersion: "v2"})
		expect(t, old.post("/auth/refresh", map[string]any{}), http.StatusUnauthorized, "UNAUTHENTICATED")
		if old.cookie(httpapi.RefreshCookie) != "" {
			t.Fatal("cookies not cleared")
		}
		expect(t, ada.me(), http.StatusUnauthorized, "UNAUTHENTICATED")
		// A fresh sign-in with the new credential works.
		e.clock.Advance(16 * time.Minute)
		ada = e.browser()
		newCred := adaUser
		newCred.credential = "v2"
		e.signIn(ada, newCred)
		expect(t, ada.post("/auth/refresh", map[string]any{}), http.StatusOK, "")
	})

	t.Run("provider outage fails renewal closed", func(t *testing.T) {
		e.provider.setDown(true)
		expect(t, ada.clone().post("/auth/refresh", map[string]any{}), http.StatusServiceUnavailable, "UNAVAILABLE")
		e.provider.setDown(false)
		expect(t, ada.me(), http.StatusOK, "") // existing access keeps its remaining lifetime
	})

	t.Run("suspension", func(t *testing.T) {
		e.exec(`UPDATE members SET status = 'suspended' WHERE email_normalized = $1`, adaUser.email)
		expect(t, ada.me(), http.StatusUnauthorized, "UNAUTHENTICATED")
		expect(t, ada.clone().post("/auth/refresh", map[string]any{}), http.StatusUnauthorized, "UNAUTHENTICATED")
		b := e.browser()
		b.start()
		expectReason(t, b.exchange("PASSWORD", e.fresh(user{subject: adaUser.subject, provider: "password", email: adaUser.email, credential: "v2"})), 401, "UNAUTHENTICATED", "PROOF_REJECTED")
		e.exec(`UPDATE members SET status = 'active' WHERE email_normalized = $1`, adaUser.email)
	})

	t.Run("provider deletion revokes everything", func(t *testing.T) {
		grace := e.signup(graceUser, "Grace_H")
		e.provider.setState(graceUser.subject, identity.ProviderState{Exists: false})
		expect(t, grace.clone().post("/auth/refresh", map[string]any{}), http.StatusUnauthorized, "UNAUTHENTICATED")
		if n := e.count(`SELECT count(*) FROM session_families f JOIN members m ON m.id = f.member_id WHERE m.email_normalized = $1 AND f.revoked_at IS NULL`, graceUser.email); n != 0 {
			t.Fatalf("%d live families after deletion", n)
		}
	})
}

// AUTH-06: CSRF, redirects, cookie attributes and secret-free diagnostics.
func TestAuth06TransportProtections(t *testing.T) {
	e := newEnv(t)
	txs := func() int { return e.count(`SELECT count(*) FROM auth_transactions`) }
	before := txs()
	for name, h := range map[string]map[string]string{
		"no origin":        {"Origin": ""},
		"foreign origin":   {"Origin": "https://evil.test"},
		"no csrf header":   {"X-CubeCore-CSRF": ""},
		"form encoding":    {"Content-Type": "application/x-www-form-urlencoded"},
		"cross-site fetch": {"Origin": "", "Sec-Fetch-Site": "cross-site"},
	} {
		r := e.browser().request("/auth/login/start", map[string]any{}, h)
		if r.Status != http.StatusForbidden || r.reason() != "CSRF" {
			t.Fatalf("%s: %s", name, r.Raw)
		}
	}
	if txs() != before {
		t.Fatal("rejected requests created transactions")
	}
	// Same-origin fetch without Origin is accepted.
	expect(t, e.browser().request("/auth/login/start", map[string]any{}, map[string]string{"Origin": "", "Sec-Fetch-Site": "same-origin"}), http.StatusOK, "")

	ada := e.signup(adaUser, "Ada_Cubes")
	// Cookie-bearing GraphQL needs the same checks.
	r := ada.request("/graphql", map[string]any{"query": "{ me { id } }"}, map[string]string{"Origin": "https://evil.test"})
	if r.Status != http.StatusForbidden {
		t.Fatalf("cross-site GraphQL with cookies = %s", r.Raw)
	}
	r = ada.request("/auth/logout", map[string]any{}, map[string]string{"X-CubeCore-CSRF": ""})
	if r.Status != http.StatusForbidden {
		t.Fatalf("logout without CSRF header = %s", r.Raw)
	}
	expect(t, ada.me(), http.StatusOK, "")

	// Cookie attributes.
	for _, c := range ada.set {
		if !strings.HasPrefix(c, "__Host-cubecore_") || !strings.Contains(c, "; Path=/") || !strings.Contains(c, "; HttpOnly") ||
			!strings.Contains(c, "; Secure") || !strings.Contains(c, "; SameSite=Lax") || strings.Contains(strings.ToLower(c), "domain=") {
			t.Fatalf("cookie attributes: %s", c)
		}
	}

	// Redirect targets stay local.
	for in, want := range map[string]string{
		"/u/ada?tab=stats":       "/u/ada?tab=stats",
		"https://evil.test/x":    "/",
		"//evil.test":            "/",
		"/\\evil.test":           "/",
		"javascript:alert(1)":    "/",
		"/redirect:https://evil": "/",
		"/ok\n":                  "/",
	} {
		r := e.browser().post("/auth/login/start", map[string]any{"returnTo": in})
		if r.str("returnTo") != want {
			t.Fatalf("returnTo %q -> %q, want %q", in, r.str("returnTo"), want)
		}
	}

	// Unknown fields and wrong methods.
	expect(t, e.browser().post("/auth/login/start", map[string]any{"returnTo": "/", "extra": 1}), http.StatusBadRequest, "BAD_REQUEST")
	res, err := http.Get(e.srv.URL + "/auth/refresh")
	if err != nil || res.StatusCode != http.StatusMethodNotAllowed || res.Header.Get("Allow") != "POST" {
		t.Fatalf("GET /auth/refresh = %v %v", res, err)
	}
	res.Body.Close()

	// Diagnostics never contain secrets, codes, proofs or addresses.
	logs := e.logs.String()
	e.mail.mu.Lock()
	var secrets []string
	for _, m := range e.mail.msgs {
		secrets = append(secrets, m.Code, m.To)
	}
	e.mail.mu.Unlock()
	e.provider.mu.Lock()
	for token := range e.provider.proofs {
		secrets = append(secrets, token)
	}
	e.provider.mu.Unlock()
	for _, v := range []string{ada.cookie(httpapi.AccessCookie), ada.cookie(httpapi.RefreshCookie)} {
		secrets = append(secrets, v)
	}
	for _, s := range secrets {
		if s != "" && strings.Contains(logs, s) {
			t.Fatalf("logs contain a secret or address: %q", s)
		}
	}
	if !strings.Contains(logs, `"path":"/auth/login/verify"`) && !strings.Contains(logs, `"path":"/auth/signup/complete"`) {
		t.Fatal("access log missing; the secret check would be vacuous")
	}
}

// AUTH-07: rotation races, replay and logout.
func TestAuth07RotationReplayAndLogout(t *testing.T) {
	e := newEnv(t)
	ada := e.signup(adaUser, "Ada_Cubes")

	t.Run("access expiry and one renewal", func(t *testing.T) {
		e.clock.Advance(identity.AccessTTL)
		expect(t, ada.me(), http.StatusUnauthorized, "UNAUTHENTICATED")
		old := ada.cookie(httpapi.RefreshCookie)
		r := ada.post("/auth/refresh", map[string]any{})
		expect(t, r, http.StatusOK, "")
		if ada.cookie(httpapi.RefreshCookie) == old {
			t.Fatal("refresh secret not rotated")
		}
		expect(t, ada.me(), http.StatusOK, "")
	})

	t.Run("race two renewals", func(t *testing.T) {
		tabs := []*browser{ada.clone(), ada.clone()}
		results := make([]resp, 2)
		var wg sync.WaitGroup
		for i := range tabs {
			wg.Add(1)
			go func(i int) {
				defer wg.Done()
				results[i] = tabs[i].post("/auth/refresh", map[string]any{})
			}(i)
		}
		wg.Wait()
		winner := -1
		for i, r := range results {
			if r.Status == 200 {
				if winner >= 0 {
					t.Fatalf("two renewals succeeded: %s | %s", results[0].Raw, results[1].Raw)
				}
				winner = i
			} else {
				expect(t, r, http.StatusUnauthorized, "UNAUTHENTICATED")
			}
		}
		if winner < 0 {
			t.Fatalf("no renewal succeeded: %s | %s", results[0].Raw, results[1].Raw)
		}
		// The loser replayed a spent secret, which revokes the family: the
		// winner's new access stops working too, and the loser's cookies
		// were cleared.
		expect(t, tabs[winner].me(), http.StatusUnauthorized, "UNAUTHENTICATED")
		if tabs[1-winner].cookie(httpapi.AccessCookie) != "" {
			t.Fatal("loser kept its cookies")
		}
	})

	t.Run("sequential replay revokes the family", func(t *testing.T) {
		e.clock.Advance(16 * time.Minute)
		b := e.browser()
		e.signIn(b, adaUser)
		spent := b.cookie(httpapi.RefreshCookie)
		expect(t, b.post("/auth/refresh", map[string]any{}), http.StatusOK, "")
		expect(t, b.me(), http.StatusOK, "")
		attacker := e.browser()
		attacker.setCookie(httpapi.RefreshCookie, spent)
		expect(t, attacker.post("/auth/refresh", map[string]any{}), http.StatusUnauthorized, "UNAUTHENTICATED")
		expect(t, b.me(), http.StatusUnauthorized, "UNAUTHENTICATED")
		expect(t, b.post("/auth/refresh", map[string]any{}), http.StatusUnauthorized, "UNAUTHENTICATED")
	})

	t.Run("logout", func(t *testing.T) {
		e.clock.Advance(16 * time.Minute)
		b := e.browser()
		e.signIn(b, adaUser)
		other := b.clone()
		r := b.post("/auth/logout", map[string]any{})
		expect(t, r, http.StatusOK, "")
		if b.cookie(httpapi.AccessCookie) != "" || b.cookie(httpapi.RefreshCookie) != "" {
			t.Fatal("cookies not cleared")
		}
		expect(t, other.me(), http.StatusUnauthorized, "UNAUTHENTICATED")
		expect(t, other.post("/auth/refresh", map[string]any{}), http.StatusUnauthorized, "UNAUTHENTICATED")
		expect(t, e.browser().post("/auth/logout", map[string]any{}), http.StatusOK, "")
	})

	t.Run("absolute family expiry", func(t *testing.T) {
		e.clock.Advance(16 * time.Minute)
		b := e.browser()
		e.signIn(b, adaUser)
		for i := 0; i < 4; i++ {
			e.clock.Advance(7 * 24 * time.Hour)
			expect(t, b.post("/auth/refresh", map[string]any{}), http.StatusOK, "")
		}
		e.clock.Advance(2 * 24 * time.Hour) // 30 days after sign-in
		expect(t, b.post("/auth/refresh", map[string]any{}), http.StatusUnauthorized, "UNAUTHENTICATED")
	})

	t.Run("account switch revokes the previous family", func(t *testing.T) {
		e.clock.Advance(16 * time.Minute)
		b := e.browser()
		e.signIn(b, adaUser)
		previous := b.clone()
		e.signup(graceUser, "Grace_H") // registers Grace elsewhere
		e.clock.Advance(16 * time.Minute)
		e.signIn(b, graceUser)
		if b.me().str("me", "handle") != "Grace_H" {
			t.Fatal("switch did not sign in Grace")
		}
		expect(t, previous.me(), http.StatusUnauthorized, "UNAUTHENTICATED")
		expect(t, previous.post("/auth/refresh", map[string]any{}), http.StatusUnauthorized, "UNAUTHENTICATED")
	})

	t.Run("at most ten live families", func(t *testing.T) {
		e.clock.Advance(16 * time.Minute)
		first := e.browser()
		e.signIn(first, linusUserAfterSignup(t, e))
		for i := 0; i < identity.MaxLiveFamilies; i++ {
			e.clock.Advance(16 * time.Minute)
			e.signIn(e.browser(), linusUser)
		}
		expect(t, first.me(), http.StatusUnauthorized, "UNAUTHENTICATED")
		if n := e.count(`SELECT count(*) FROM session_families f JOIN members m ON m.id = f.member_id WHERE m.email_normalized = $1 AND f.revoked_at IS NULL`, linusUser.email); n != identity.MaxLiveFamilies {
			t.Fatalf("live families = %d", n)
		}
	})
}

func linusUserAfterSignup(t *testing.T, e *env) user {
	t.Helper()
	e.signup(linusUser, "Linus_T").post("/auth/logout", map[string]any{})
	e.clock.Advance(16 * time.Minute)
	return linusUser
}

// Production wiring stays closed without a provider, mailer, origin or
// secret: cmd/api passes app.Options{}.
func TestClosedProductionDefaults(t *testing.T) {
	dbURL := migratedDB(t)
	e := &env{t: t, dbURL: dbURL, clock: &clock{t: epoch}}

	// No public origin: every unsafe auth request is refused.
	e.srv = startServer(t, dbURL, nil)
	r := e.browser().post("/auth/login/start", map[string]any{})
	expectReason(t, r, http.StatusForbidden, "FORBIDDEN", "CSRF")

	// Origin and secret configured, but the closed provider and mailer.
	cfg := authConfig(dbURL)
	cfg.GrantSigningKey = nil
	a, err := app.New(context.Background(), cfg, quietLogger(), app.Options{})
	if err != nil {
		t.Fatal(err)
	}
	e.srv = httptest.NewServer(a.Handler())
	t.Cleanup(e.srv.Close)
	b := e.browser()
	b.start()
	expect(t, b.exchange("PASSWORD", "anything"), http.StatusServiceUnavailable, "UNAVAILABLE")
	expect(t, b.post("/auth/challenge/resend", map[string]any{}), http.StatusBadRequest, "BAD_USER_INPUT")
	// No keys are published without a signing key.
	res, err := http.Get(e.srv.URL + "/auth/offline/keys")
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	raw, _ := io.ReadAll(res.Body)
	if res.StatusCode != 200 || strings.TrimSpace(string(raw)) != `{"keys":[]}` {
		t.Fatalf("keys = %d %s", res.StatusCode, raw)
	}
}
