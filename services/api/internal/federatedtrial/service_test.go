package federatedtrial

import (
	"context"
	"encoding/json"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/RenzoGT/cubecore/services/api/internal/identity"
)

const google, apple = identity.ProviderGoogle, ProviderApple

func TestNewAndReturningMember(t *testing.T) {
	for _, tc := range []struct {
		provider string
		person   person
	}{{google, ada}, {apple, adaApple}} {
		t.Run(tc.provider, func(t *testing.T) {
			e := newEnv(t)
			b := &tab{}
			r, err := e.visit(b, tc.provider, PurposeSignIn, tc.person)
			e.step(r, err, identity.StepChooseHandle)
			if r.Session != nil || len(e.svc.members) != 0 {
				t.Fatal("a provider sign-in alone must not create a member or session")
			}
			r, err = e.complete(b, "Ada", "Ada Cuber")
			e.step(r, err, identity.StepSignedIn)
			if r.ReturnTo != "/u/ada" {
				t.Fatalf("returnTo %q", r.ReturnTo)
			}
			first := e.signedIn(b)

			// Weeks later, on a new device: one round trip, nothing to type.
			e.clock.advance(40 * 24 * time.Hour)
			other := &tab{}
			r, err = e.visit(other, tc.provider, PurposeSignIn, tc.person)
			e.step(r, err, identity.StepSignedIn)
			if e.signedIn(other) != first || len(e.svc.members) != 1 {
				t.Fatal("the returning person must reach the same member")
			}
		})
	}
}

func TestOnboardingConsentIsMinimalAndRequired(t *testing.T) {
	e := newEnv(t)
	b := &tab{}
	r, err := e.visit(b, google, PurposeSignIn, ada)
	e.step(r, err, identity.StepChooseHandle)
	if r.SuggestedName != "Ada Cuber" {
		t.Fatalf("suggestion %q", r.SuggestedName)
	}
	for want, in := range map[string]identity.SignupInput{
		"AGE_REQUIRED":         {Handle: "ada", DisplayName: "Ada"},
		"HANDLE_INVALID":       {Handle: "a!", DisplayName: "Ada", AgeConfirmed: true},
		"DISPLAY_NAME_INVALID": {Handle: "ada", DisplayName: " ", AgeConfirmed: true},
	} {
		_, err := e.svc.CompleteSignup(context.Background(), b.binding, b.Browser, in)
		e.reason(err, want)
	}
	if len(e.svc.members) != 0 {
		t.Fatal("rejected input created a member")
	}
	e.join(google, grace, "taken")
	_, err = e.complete(b, "TAKEN", "Ada")
	e.reason(err, "HANDLE_TAKEN")
	r, err = e.complete(b, "ada", "Ada")
	e.step(r, err, identity.StepSignedIn)
	_, err = e.complete(b, "ada2", "Ada")
	e.reason(err, "LOGIN_EXPIRED")
}

func TestCancellation(t *testing.T) {
	for provider, code := range map[string]string{google: "access_denied", apple: "user_cancelled_authorize"} {
		t.Run(provider, func(t *testing.T) {
			e := newEnv(t)
			b := e.join(google, grace, "grace")
			st, err := e.start(b, provider, PurposeSignIn)
			if err != nil {
				t.Fatal(err)
			}
			cb := e.provider(provider).approve(st.RedirectURL, ada)
			cb.Code, cb.Error = "", code
			if err := e.svc.Park(context.Background(), cb); err != nil {
				t.Fatal(err)
			}
			r, err := e.finish(b)
			e.step(r, err, StepCancelled)
			e.signedIn(b) // the existing session is untouched
			if len(e.svc.members) != 1 {
				t.Fatal("cancelling created a member")
			}
			_, err = e.finish(b)
			e.reason(err, "LOGIN_EXPIRED")
		})
	}
}

func TestProviderErrorsFailClosed(t *testing.T) {
	e := newEnv(t)
	b := &tab{}
	st, _ := e.start(b, google, PurposeSignIn)
	cb := e.google.approve(st.RedirectURL, ada)
	_ = e.svc.Park(context.Background(), cb)
	e.google.down = true
	_, err := e.finish(b)
	e.reason(err, "UNAVAILABLE")
	e.google.down = false
	_, err = e.finish(b)
	e.reason(err, "LOGIN_EXPIRED")

	// WCA is a link after sign-in, never a primary method.
	_, err = e.start(b, "wca", PurposeSignIn)
	e.reason(err, "PROVIDER_UNSUPPORTED")
}

func TestExpiry(t *testing.T) {
	ctx := context.Background()
	t.Run("before the callback", func(t *testing.T) {
		e := newEnv(t)
		b := &tab{}
		st, _ := e.start(b, google, PurposeSignIn)
		cb := e.google.approve(st.RedirectURL, ada)
		e.clock.advance(identity.LoginTTL)
		e.reason(e.svc.Park(ctx, cb), "LOGIN_EXPIRED")
	})
	t.Run("between callback and finish", func(t *testing.T) {
		e := newEnv(t)
		b := &tab{}
		st, _ := e.start(b, google, PurposeSignIn)
		_ = e.svc.Park(ctx, e.google.approve(st.RedirectURL, ada))
		e.clock.advance(identity.LoginTTL)
		_, err := e.finish(b)
		e.reason(err, "LOGIN_EXPIRED")
	})
	t.Run("during onboarding", func(t *testing.T) {
		e := newEnv(t)
		b := &tab{}
		r, err := e.visit(b, google, PurposeSignIn, ada)
		e.step(r, err, identity.StepChooseHandle)
		e.clock.advance(identity.LoginTTL)
		_, err = e.complete(b, "ada", "Ada")
		e.reason(err, "LOGIN_EXPIRED")
	})
	t.Run("session", func(t *testing.T) {
		e := newEnv(t)
		b := e.join(google, ada, "ada")
		old := *b
		e.clock.advance(identity.AccessTTL)
		if _, err := e.svc.Authenticate(b.Access); err == nil {
			t.Fatal("access lives past 15 minutes")
		}
		s, err := e.svc.Refresh(ctx, b.Refresh)
		if err != nil {
			t.Fatal(err)
		}
		b.adopt(Result{Session: s})
		e.signedIn(b)
		// Replaying the spent secret ends the whole family.
		if _, err := e.svc.Refresh(ctx, old.Refresh); err == nil {
			t.Fatal("spent refresh accepted")
		}
		e.signedOut(b)
	})
	t.Run("family", func(t *testing.T) {
		e := newEnv(t)
		b := e.join(google, ada, "ada")
		e.clock.advance(identity.FamilyTTL)
		e.signedOut(b)
	})
}

func TestStateNonceAndCodeInjection(t *testing.T) {
	ctx := context.Background()
	e := newEnv(t)
	victim, attacker := &tab{}, &tab{}
	vs, _ := e.start(victim, google, PurposeSignIn)
	as, _ := e.start(attacker, google, PurposeSignIn)
	mine := e.google.approve(as.RedirectURL, ada)
	theirs := e.google.approve(vs.RedirectURL, grace)

	// Login CSRF: the attacker's callback lands on the attacker's own
	// transaction, so the victim's browser has nothing to finish.
	if err := e.svc.Park(ctx, mine); err != nil {
		t.Fatal(err)
	}
	_, err := e.finish(victim)
	e.reason(err, "LOGIN_EXPIRED")

	// Replayed state, wrong provider path, wrong issuer, forged state.
	e.reason(e.svc.Park(ctx, mine), "LOGIN_EXPIRED")
	wrong := theirs
	wrong.Provider = apple
	e.reason(e.svc.Park(ctx, wrong), "LOGIN_EXPIRED")
	wrong = theirs
	wrong.Issuer = "https://evil.test"
	e.reason(e.svc.Park(ctx, wrong), "LOGIN_EXPIRED")
	e.reason(e.svc.Park(ctx, Callback{Provider: google, State: "guess", Code: "x"}), "LOGIN_EXPIRED")

	// Code injection: a code from another transaction fails its nonce.
	injected := theirs
	injected.Code = e.google.approve(as.RedirectURL, ada).Code
	if err := e.svc.Park(ctx, injected); err != nil {
		t.Fatal(err)
	}
	_, err = e.finish(victim)
	e.reason(err, "PROOF_REJECTED")
	if len(e.svc.members) != 0 {
		t.Fatal("member created")
	}
}

func TestConcurrentFinishAndSignup(t *testing.T) {
	e := newEnv(t)
	b := &tab{}
	st, _ := e.start(b, google, PurposeSignIn)
	_ = e.svc.Park(context.Background(), e.google.approve(st.RedirectURL, ada))
	won := parallel(8, func(int) bool {
		_, err := e.svc.Finish(context.Background(), b.binding, Browser{})
		return err == nil
	})
	if won != 1 {
		t.Fatalf("%d finishes succeeded", won)
	}

	// The same person onboarding in eight browsers becomes one member.
	tabs := make([]*tab, 8)
	for i := range tabs {
		tabs[i] = &tab{}
		r, err := e.visit(tabs[i], google, PurposeSignIn, grace)
		e.step(r, err, identity.StepChooseHandle)
	}
	won = parallel(8, func(i int) bool {
		_, err := e.svc.CompleteSignup(context.Background(), tabs[i].binding, Browser{},
			identity.SignupInput{Handle: "grace" + string(rune('a'+i)), DisplayName: "Grace", AgeConfirmed: true})
		return err == nil
	})
	if won != 1 || len(e.svc.members) != 1 {
		t.Fatalf("%d signups, %d members", won, len(e.svc.members))
	}
}

// A second finish while the provider is still answering changes nothing.
func TestFinishDuringRedemption(t *testing.T) {
	e := newEnv(t)
	b := &tab{}
	st, _ := e.start(b, google, PurposeSignIn)
	_ = e.svc.Park(context.Background(), e.google.approve(st.RedirectURL, ada))
	e.google.hold = make(chan struct{})
	type out struct {
		r   Result
		err error
	}
	first := make(chan out)
	go func() {
		r, err := e.svc.Finish(context.Background(), b.binding, Browser{})
		first <- out{r, err}
	}()
	for range 2000 {
		e.svc.mu.Lock()
		redeeming := e.svc.byBinding[sum(b.binding)].state == txRedeeming
		e.svc.mu.Unlock()
		if redeeming {
			break
		}
		time.Sleep(time.Millisecond)
	}
	if _, err := e.svc.Pending(b.binding); err == nil {
		t.Fatal("onboarding opened before the provider answered")
	}
	e.svc.mu.Lock()
	state := e.svc.byBinding[sum(b.binding)].state
	e.svc.mu.Unlock()
	if state != txRedeeming {
		t.Fatal("the parked code is still available")
	}
	_, err := e.svc.Finish(context.Background(), b.binding, Browser{})
	e.reason(err, "LOGIN_EXPIRED")
	close(e.google.hold)
	o := <-first
	e.step(o.r, o.err, identity.StepChooseHandle)
	r, err := e.complete(b, "ada", "Ada")
	e.step(r, err, identity.StepSignedIn)
}

func TestAssertionMustBelongToThisAttempt(t *testing.T) {
	e := newEnv(t)
	for _, at := range []time.Duration{-2 * time.Minute, 2 * time.Minute} {
		p := ada
		p.issuedAt = e.clock.Now().Add(at)
		_, err := e.visit(&tab{}, google, PurposeSignIn, p)
		e.reason(err, "PROOF_REJECTED")
	}
}

func TestSameSubjectOnboardingTwice(t *testing.T) {
	e := newEnv(t)
	slow := &tab{}
	r, err := e.visit(slow, google, PurposeSignIn, ada)
	e.step(r, err, identity.StepChooseHandle)
	moved := ada
	moved.email = "ada.new@gmail.test"
	e.join(google, moved, "ada")
	_, err = e.complete(slow, "ada2", "Ada")
	e.reason(err, "IDENTITY_IN_USE")
}

func parallel(n int, f func(int) bool) int {
	var wg sync.WaitGroup
	var mu sync.Mutex
	won := 0
	for i := range n {
		wg.Go(func() {
			if f(i) {
				mu.Lock()
				won++
				mu.Unlock()
			}
		})
	}
	wg.Wait()
	return won
}

func TestAccountSwitch(t *testing.T) {
	e := newEnv(t)
	b := e.join(google, ada, "ada")
	adaID, adaTab := e.signedIn(b), *b
	r, err := e.visit(b, google, PurposeSignIn, grace)
	e.step(r, err, identity.StepChooseHandle)
	e.signedIn(&adaTab) // nothing changes until the new session exists
	r, err = e.complete(b, "grace", "Grace")
	e.step(r, err, identity.StepSignedIn)
	if e.signedIn(b) == adaID {
		t.Fatal("still the first member")
	}
	e.signedOut(&adaTab)

	graceTab := *b
	r, err = e.visit(b, google, PurposeSignIn, ada)
	e.step(r, err, identity.StepSignedIn)
	if e.signedIn(b) != adaID {
		t.Fatal("wrong member after switching back")
	}
	e.signedOut(&graceTab)
	e.svc.Logout(b.Browser)
	e.signedOut(b)
}

func TestEmailCollisionNeverMerges(t *testing.T) {
	e := newEnv(t)
	owner := e.passwordMember("ada", ada.email)
	id := e.signedIn(owner)

	for provider, p := range map[string]person{
		google: ada,
		apple:  {sub: "a-ada", email: strings.ToUpper(ada.email), trust: EmailAsserted},
	} {
		b := &tab{}
		r, err := e.visit(b, provider, PurposeSignIn, p)
		e.reason(err, "ACCOUNT_EXISTS")
		if r.Session != nil || strings.Contains(err.Error(), "ada") {
			t.Fatal("the collision answer leaks the account")
		}
	}
	if len(e.svc.identities) != 1 {
		t.Fatal("an identity was attached by address")
	}

	// The supported path: sign in with the known method, then link.
	r, err := e.visit(owner, google, PurposeLink, ada)
	e.step(r, err, StepLinked)
	b := &tab{}
	r, err = e.visit(b, google, PurposeSignIn, ada)
	e.step(r, err, identity.StepSignedIn)
	if e.signedIn(b) != id {
		t.Fatal("linked identity reached another member")
	}
}

func TestEmailCollisionWhileOnboarding(t *testing.T) {
	e := newEnv(t)
	b := &tab{}
	r, err := e.visit(b, google, PurposeSignIn, ada)
	e.step(r, err, identity.StepChooseHandle)
	e.passwordMember("other", ada.email)
	_, err = e.complete(b, "ada", "Ada")
	e.reason(err, "ACCOUNT_EXISTS")
}

func TestChangedProviderEmailKeepsTheMember(t *testing.T) {
	e := newEnv(t)
	id := e.signedIn(e.join(google, ada, "ada"))
	moved := ada
	moved.email = "ada.new@gmail.test"
	b := &tab{}
	r, err := e.visit(b, google, PurposeSignIn, moved)
	e.step(r, err, identity.StepSignedIn)
	if !r.EmailChanged || e.signedIn(b) != id || e.svc.members[id].email != ada.email {
		t.Fatal("subject must decide the member and the contact address must not move by itself")
	}
	// Somebody else who now holds the old address does not inherit the member.
	_, err = e.visit(&tab{}, google, PurposeSignIn, person{sub: "g-new-owner", email: ada.email})
	e.reason(err, "ACCOUNT_EXISTS")
}

func TestApplePrivateRelay(t *testing.T) {
	e := newEnv(t)
	id := e.signedIn(e.join(google, ada, "ada"))

	// A relay address matches nothing, so a first Apple sign-in looks new.
	// It must offer onboarding, not guess who this is.
	b := &tab{}
	r, err := e.visit(b, apple, PurposeSignIn, adaApple)
	e.step(r, err, identity.StepChooseHandle)

	// Forwarding turned off blocks mail and nothing else.
	r, err = e.complete(b, "ada_apple", "Ada")
	e.step(r, err, identity.StepSignedIn)
	relay := e.signedIn(b)
	if relay == id {
		t.Fatal("relay identity merged")
	}
	e.notify(apple, EventEmailDisabled, adaApple.sub, e.clock.Now())
	if m := e.svc.members[relay]; !m.mailBlocked || m.emailTrust != EmailRelay {
		t.Fatalf("relay state %+v", m)
	}
	e.signedIn(b)
	e.notify(apple, EventEmailEnabled, adaApple.sub, e.clock.Now())
	if e.svc.members[relay].mailBlocked {
		t.Fatal("mail still blocked")
	}
}

func TestAppleNameArrivesOnceAtMost(t *testing.T) {
	e := newEnv(t)
	first := func(user string) Result {
		b := &tab{}
		st, _ := e.start(b, apple, PurposeSignIn)
		cb := e.apple.approve(st.RedirectURL, adaApple)
		cb.UserJSON = user
		if err := e.svc.Park(context.Background(), cb); err != nil {
			t.Fatal(err)
		}
		r, err := e.finish(b)
		e.step(r, err, identity.StepChooseHandle)
		p, err := e.svc.Pending(b.binding)
		if err != nil || p.SuggestedName != r.SuggestedName {
			t.Fatal("a reload loses the suggestion")
		}
		return r
	}
	if r := first(`{"name":{"firstName":"Ada","lastName":"Cuber"},"email":"forged@gmail.test"}`); r.SuggestedName != "Ada Cuber" {
		t.Fatalf("suggestion %q", r.SuggestedName)
	}
	for _, tx := range e.svc.byBinding {
		if tx.pending.Email == "forged@gmail.test" {
			t.Fatal("unsigned address accepted")
		}
	}
	// The first attempt was abandoned. Apple never repeats the name, and the
	// field may be absent, malformed or hostile. Onboarding still works.
	for _, user := range []string{"", "{", `{"name":null}`, `{"name":{"firstName":"\u0000x"}}`, `{"name":{"firstName":"` + strings.Repeat("a", 60) + `"}}`} {
		if r := first(user); r.SuggestedName != "" {
			t.Fatalf("suggestion %q for %q", r.SuggestedName, user)
		}
	}
	b := e.join(apple, adaApple, "ada")
	bare := adaApple
	bare.email = "" // a later token without an address
	r, err := e.visit(&tab{}, apple, PurposeSignIn, bare)
	e.step(r, err, identity.StepSignedIn)
	if m := e.svc.members[e.signedIn(b)]; m.email != adaApple.email || m.displayName != "Cuber ada" {
		t.Fatalf("missing claims overwrote the profile: %+v", m)
	}
}

func TestUnverifiedAddressNeedsInboxCheck(t *testing.T) {
	e := newEnv(t)
	for _, p := range []person{{sub: "g-1", email: "a@corp.test", unverified: true}, {sub: "g-2"}, {sub: "g-3", email: "not an address"}} {
		b := &tab{}
		r, err := e.visit(b, google, PurposeSignIn, p)
		e.step(r, err, identity.StepVerifyEmail)
		_, err = e.complete(b, "ada", "Ada")
		e.reason(err, "LOGIN_EXPIRED")
	}
}

func TestLinkingNeedsReauthentication(t *testing.T) {
	e := newEnv(t)

	// A silent provider session is a valid sign-in and not a recent login.
	b := e.join(google, ada, "ada")
	_, err := e.visit(b, apple, PurposeLink, adaApple)
	e.reason(err, "REAUTH_REQUIRED")
	r, err := e.visit(b, google, PurposeReauth, ada)
	e.step(r, err, StepReauthCode) // undisclosed login time: use the inbox code
	stale := ada
	stale.authTime = e.clock.Now().Add(-time.Hour)
	r, err = e.visit(b, google, PurposeReauth, stale)
	e.step(r, err, StepReauthCode)
	_, err = e.visit(b, apple, PurposeLink, adaApple)
	e.reason(err, "REAUTH_REQUIRED")

	// Another person's provider account proves nothing about this member.
	other := grace
	other.authTime = e.clock.Now()
	_, err = e.visit(b, google, PurposeReauth, other)
	e.reason(err, "PROOF_REJECTED")

	fresh := ada
	fresh.authTime = e.clock.Now()
	r, err = e.visit(b, google, PurposeReauth, fresh)
	e.step(r, err, StepReauthed)
	e.clock.advance(identity.ReauthWindow + time.Second)
	_, err = e.visit(b, apple, PurposeLink, adaApple)
	e.reason(err, "REAUTH_REQUIRED") // the window closed

	fresh.authTime = e.clock.Now()
	r, err = e.visit(b, google, PurposeReauth, fresh)
	e.step(r, err, StepReauthed)
	r, err = e.visit(b, apple, PurposeLink, adaApple)
	e.step(r, err, StepLinked)

	// Signed-out browsers cannot link.
	_, err = e.visit(&tab{}, apple, PurposeLink, adaApple)
	e.reason(err, "UNAUTHENTICATED")
}

func TestLinkConflictsAndAccountSwitch(t *testing.T) {
	e := newEnv(t)
	e.join(google, grace, "grace")
	b := e.passwordMember("ada", "ada@example.test")
	_, err := e.visit(b, google, PurposeLink, grace)
	e.reason(err, "IDENTITY_IN_USE")
	r, err := e.visit(b, google, PurposeLink, ada)
	e.step(r, err, StepLinked)
	r, err = e.visit(b, google, PurposeLink, ada)
	e.step(r, err, StepLinked) // idempotent
	_, err = e.visit(b, google, PurposeLink, person{sub: "g-second", email: "second@gmail.test"})
	e.reason(err, "PROVIDER_ALREADY_LINKED")

	// The browser switches members while the provider page is open.
	st, err := e.start(b, apple, PurposeLink)
	if err != nil {
		t.Fatal(err)
	}
	_ = e.svc.Park(context.Background(), e.apple.approve(st.RedirectURL, adaApple))
	b.Browser = e.passwordMember("linus", "linus@example.test").Browser
	_, err = e.finish(b)
	e.reason(err, "PROOF_REJECTED")
	if _, bound := e.svc.identities[subjectKey{e.apple.Issuer(), adaApple.sub}]; bound {
		t.Fatal("linked to somebody")
	}
}

func TestUnlink(t *testing.T) {
	ctx := context.Background()
	e := newEnv(t)
	b := e.passwordMember("ada", "ada@example.test")
	if _, err := e.svc.Unlink(ctx, b.Browser, identity.ProviderPassword); err == nil {
		t.Fatal("removed the last method")
	}
	r, err := e.visit(b, apple, PurposeLink, adaApple)
	e.step(r, err, StepLinked)
	phone := &tab{}
	r, err = e.visit(phone, apple, PurposeSignIn, adaApple)
	e.step(r, err, identity.StepSignedIn)
	if _, err := e.svc.Unlink(ctx, phone.Browser, apple); err == nil {
		t.Fatal("unlinked without reauthentication")
	}
	ok, err := e.svc.Unlink(ctx, b.Browser, apple)
	if err != nil || !ok || len(e.apple.revoked) != 1 {
		t.Fatalf("revoked %v err %v", ok, err)
	}
	e.signedOut(phone)
	e.signedIn(b)

	// A provider outage does not keep the method linked. The caller retries.
	r, err = e.visit(b, apple, PurposeLink, adaApple)
	e.step(r, err, StepLinked)
	e.apple.down = true
	if ok, err := e.svc.Unlink(ctx, b.Browser, apple); err != nil || ok {
		t.Fatalf("revoked %v err %v", ok, err)
	}
}

func TestRevocationEvents(t *testing.T) {
	ctx := context.Background()
	for _, typ := range []EventType{EventConsentRevoked, EventSessionsRevoked, EventAccountDisabled} {
		t.Run(string(typ), func(t *testing.T) {
			e := newEnv(t)
			web := e.passwordMember("ada", "ada@example.test")
			r, err := e.visit(web, apple, PurposeLink, adaApple)
			e.step(r, err, StepLinked)
			b := &tab{}
			r, err = e.visit(b, apple, PurposeSignIn, adaApple)
			e.step(r, err, identity.StepSignedIn)

			e.clock.advance(2 * time.Minute)
			body := e.notify(apple, typ, adaApple.sub, e.clock.Now())
			e.signedOut(b)
			e.signedIn(web) // the other method keeps working

			// Consenting again works with the same subject. A redelivered or
			// late event does not end the new session.
			e.clock.advance(2 * time.Minute)
			r, err = e.visit(b, apple, PurposeSignIn, adaApple)
			e.step(r, err, identity.StepSignedIn)
			if err := e.svc.HandleEvents(ctx, apple, []byte(body)); err != nil {
				t.Fatal(err)
			}
			e.notify(apple, typ, adaApple.sub, e.clock.Now().Add(-2*time.Minute))
			e.signedIn(b)
		})
	}
	t.Run("hijacked", func(t *testing.T) {
		e := newEnv(t)
		web := e.passwordMember("ada", "ada@example.test")
		r, err := e.visit(web, google, PurposeLink, ada)
		e.step(r, err, StepLinked)
		e.notify(google, EventAccountHijacked, ada.sub, e.clock.Now())
		e.signedOut(web)
	})
	t.Run("deleted", func(t *testing.T) {
		e := newEnv(t)
		b := e.join(apple, adaApple, "ada")
		e.notify(apple, EventAccountDeleted, adaApple.sub, e.clock.Now())
		e.signedOut(b)
		_, err := e.visit(&tab{}, apple, PurposeSignIn, adaApple)
		e.reason(err, "PROOF_REJECTED")
	})
	t.Run("rejects forged and ignores unknown", func(t *testing.T) {
		e := newEnv(t)
		b := e.join(apple, adaApple, "ada")
		raw, _ := json.Marshal([]Event{{ID: "1", Type: EventConsentRevoked, Issuer: e.apple.Issuer(), Subject: adaApple.sub, OccurredAt: e.clock.Now()}})
		e.reason(e.svc.HandleEvents(ctx, apple, raw), "PROOF_REJECTED")
		e.notify(apple, EventConsentRevoked, "a-stranger", e.clock.Now())
		e.signedIn(b)
	})
}

func TestAppleGrantIsCheckedAtMostDaily(t *testing.T) {
	ctx := context.Background()
	e := newEnv(t)
	b := e.join(apple, adaApple, "ada")
	renew := func() error {
		s, err := e.svc.Refresh(ctx, b.Refresh)
		if err == nil {
			b.adopt(Result{Session: s})
		}
		return err
	}
	for range 4 {
		e.clock.advance(5 * time.Hour)
		if err := renew(); err != nil {
			t.Fatal(err)
		}
	}
	if e.apple.checks != 0 {
		t.Fatalf("%d checks within a day", e.apple.checks)
	}
	e.clock.advance(5 * time.Hour)
	e.apple.down = true
	e.reason(renew(), "UNAVAILABLE") // fails closed and spends nothing
	e.apple.down = false
	if err := renew(); err != nil || e.apple.checks != 2 {
		t.Fatalf("err %v checks %d", err, e.apple.checks)
	}
	clear(e.apple.grants) // password change or revocation at Apple
	e.clock.advance(GrantCheckInterval)
	e.reason(renew(), "UNAUTHENTICATED")
	e.signedOut(b)
}

func TestSuspendedMember(t *testing.T) {
	e := newEnv(t)
	b := e.join(google, ada, "ada")
	e.svc.members[e.signedIn(b)].suspended = true
	e.signedOut(b)
	_, err := e.visit(&tab{}, google, PurposeSignIn, ada)
	e.reason(err, "PROOF_REJECTED")
}
