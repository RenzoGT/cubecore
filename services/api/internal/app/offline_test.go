package app_test

import (
	"crypto/ecdsa"
	"encoding/base64"
	"encoding/json"
	"io"
	"net/http"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/RenzoGT/cubecore/services/api/internal/identity"
	"github.com/RenzoGT/cubecore/services/api/internal/identity/offlinegrant"
	"github.com/RenzoGT/cubecore/services/api/internal/testsupport/testkeys"
	"github.com/RenzoGT/cubecore/services/api/internal/transport/httpapi"
)

type installation struct {
	id  string
	key *ecdsa.PrivateKey
	jwk offlinegrant.JWK
	jkt string
}

func newInstallation(seed string) installation {
	k := testkeys.Derive(seed)
	return installation{id: uuid.NewString(), key: k, jwk: offlinegrant.PublicJWK("", &k.PublicKey), jkt: offlinegrant.Thumbprint(&k.PublicKey)}
}

// enroll runs the explicit enrollment from b and returns the response.
func (in installation) enroll(t *testing.T, b *browser, member string) resp {
	t.Helper()
	n := b.post("/auth/offline/nonce", map[string]any{})
	if n.Status != http.StatusOK {
		return n
	}
	return in.enrollWith(t, b, member, n.str("nonce"))
}

func (in installation) enrollWith(t *testing.T, b *browser, member, nonce string) resp {
	t.Helper()
	sig, err := offlinegrant.SignES256(in.key, offlinegrant.EnrollmentMessage(nonce, in.id, member, in.jkt))
	if err != nil {
		t.Fatal(err)
	}
	return b.post("/auth/offline/enroll", map[string]any{
		"installationId": in.id, "publicKey": in.jwk, "nonce": nonce,
		"signature": base64.RawURLEncoding.EncodeToString(sig),
	})
}

func publishedKeys(t *testing.T, e *env) []offlinegrant.Key {
	t.Helper()
	res, err := http.Get(e.srv.URL + "/auth/offline/keys")
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	raw, _ := io.ReadAll(res.Body)
	if res.Header.Get("Cache-Control") != "no-store" {
		t.Fatal("keys response cacheable")
	}
	var set struct {
		Keys []offlinegrant.JWK `json:"keys"`
	}
	if err := json.Unmarshal(raw, &set); err != nil || len(set.Keys) != 1 {
		t.Fatalf("keys = %s", raw)
	}
	pub, err := offlinegrant.ParseJWK(set.Keys[0])
	if err != nil {
		t.Fatal(err)
	}
	return []offlinegrant.Key{{KeyID: set.Keys[0].Kid, Public: pub}}
}

// AUTH-08 and training-v1 enrollment: explicit, session-bound enrollment
// issues a grant that devices verify locally and no endpoint accepts.
func TestAuth08OfflineEnrollment(t *testing.T) {
	e := newEnv(t)
	ada := e.signup(adaUser, "Ada_Cubes")
	adaID := ada.memberID(t)
	dev := newInstallation(testkeys.DeviceASeed)

	// Enrollment requires an online session.
	anon := e.browser()
	expect(t, anon.post("/auth/offline/nonce", map[string]any{}), http.StatusUnauthorized, "UNAUTHENTICATED")

	issued := e.clock.Now()
	r := dev.enroll(t, ada, adaID)
	expect(t, r, http.StatusOK, "")
	grant := r.str("grant")
	claims, err := offlinegrant.Decode(grant)
	if err != nil {
		t.Fatal(err)
	}
	if claims.Sub != adaID || claims.Aud != "cubecore-offline" || claims.Scope != "training:local" || claims.V != "training-v1" ||
		claims.Ins != dev.id || claims.Cnf.Jkt != dev.jkt || claims.Exp-claims.Iat != 604800 || claims.Iat != issued.Unix() {
		t.Fatalf("claims = %+v", claims)
	}
	keys := publishedKeys(t, e)
	local := func(member string, now time.Time) offlinegrant.Result {
		return offlinegrant.Verify(grant, keys, offlinegrant.LocalState{
			Member: member, InstallationID: dev.id, InstallationJKT: dev.jkt, Now: now, LastSeen: issued,
		})
	}

	// Training continues offline after web access expires.
	e.clock.Advance(16 * time.Minute)
	expect(t, ada.me(), http.StatusUnauthorized, "UNAUTHENTICATED")
	if got := local(adaID, e.clock.Now()); got.Mode != offlinegrant.LocalOnly {
		t.Fatalf("after 16 minutes = %+v", got)
	}
	// Seven-day boundary and account switch.
	if got := local(adaID, issued.Add(7*24*time.Hour)); got.Mode != offlinegrant.Locked || got.Reason != offlinegrant.ReasonExpired {
		t.Fatalf("at seven days = %+v", got)
	}
	grace := e.signup(graceUser, "Grace_H")
	if got := local(grace.memberID(t), e.clock.Now()); got.Mode != offlinegrant.Locked {
		t.Fatalf("other member = %+v", got)
	}

	// No endpoint accepts the grant as a credential.
	g := e.browser()
	g.setCookie(httpapi.AccessCookie, grant)
	expect(t, g.me(), http.StatusUnauthorized, "UNAUTHENTICATED")
	g = e.browser()
	g.setCookie(httpapi.RefreshCookie, grant)
	expect(t, g.post("/auth/refresh", map[string]any{}), http.StatusUnauthorized, "UNAUTHENTICATED")
	expect(t, e.browser().request("/graphql", map[string]any{"query": "{ me { id } }"}, map[string]string{"Authorization": "Bearer " + grant}), http.StatusOK, "UNAUTHENTICATED")
	expect(t, e.browser().request("/auth/offline/nonce", map[string]any{}, map[string]string{"Authorization": "Bearer " + grant}), http.StatusUnauthorized, "UNAUTHENTICATED")

	// Renewal needs a fresh online session again.
	expect(t, ada.post("/auth/refresh", map[string]any{}), http.StatusOK, "")
	r = dev.enroll(t, ada, adaID)
	expect(t, r, http.StatusOK, "")

	t.Run("proof checks", func(t *testing.T) {
		n := ada.post("/auth/offline/nonce", map[string]any{}).str("nonce")
		// Signature over another member, then replay of a consumed nonce.
		expectReason(t, dev.enrollWith(t, ada, grace.memberID(t), n), 400, "BAD_USER_INPUT", "ENROLLMENT_REJECTED")
		expect(t, dev.enrollWith(t, ada, adaID, n), http.StatusOK, "")
		expectReason(t, dev.enrollWith(t, ada, adaID, n), 400, "BAD_USER_INPUT", "ENROLLMENT_REJECTED")
		// A nonce issued to another session cannot be used here.
		gn := grace.post("/auth/offline/nonce", map[string]any{}).str("nonce")
		expectReason(t, dev.enrollWith(t, ada, adaID, gn), 400, "BAD_USER_INPUT", "ENROLLMENT_REJECTED")
		// An expired nonce.
		n = ada.post("/auth/offline/nonce", map[string]any{}).str("nonce")
		e.clock.Advance(identity.OfflineNonceTTL)
		expect(t, ada.post("/auth/refresh", map[string]any{}), http.StatusOK, "")
		expectReason(t, dev.enrollWith(t, ada, adaID, n), 400, "BAD_USER_INPUT", "ENROLLMENT_REJECTED")
		// The same installation ID with another key.
		thief := newInstallation(testkeys.DeviceBSeed)
		thief.id = dev.id
		expectReason(t, thief.enroll(t, ada, adaID), 409, "CONFLICT", "INSTALLATION_KEY_MISMATCH")
	})

	t.Run("grant capped by the family", func(t *testing.T) {
		e.clock.Advance(16 * time.Minute)
		b := e.browser()
		e.signIn(b, adaUser)
		familyStart := e.clock.Now()
		for i := 0; i < 4; i++ {
			e.clock.Advance(6*24*time.Hour + 12*time.Hour)
			expect(t, b.post("/auth/refresh", map[string]any{}), http.StatusOK, "")
		}
		r := newInstallation("cubecore test-only capped device").enroll(t, b, adaID)
		expect(t, r, http.StatusOK, "")
		c, _ := offlinegrant.Decode(r.str("grant"))
		if want := familyStart.Add(identity.FamilyTTL).Unix(); c.Exp != want {
			t.Fatalf("exp = %d, want family expiry %d", c.Exp, want)
		}
	})

	t.Run("logout revokes the installation", func(t *testing.T) {
		expect(t, ada.post("/auth/logout", map[string]any{}), http.StatusOK, "")
		if n := e.count(`SELECT count(*) FROM offline_installations WHERE id = $1 AND revoked_at IS NOT NULL`, dev.id); n != 1 {
			t.Fatal("installation not revoked at logout")
		}
		expect(t, ada.post("/auth/offline/nonce", map[string]any{}), http.StatusUnauthorized, "UNAUTHENTICATED")
	})
}

// Without a signing key, enrollment stays closed even with a session.
func TestOfflineEnrollmentClosedWithoutKey(t *testing.T) {
	e := newEnv(t)
	cfg := authConfig(e.dbURL)
	cfg.GrantSigningKey = nil
	e.srv = e.start(cfg)
	ada := e.signup(adaUser, "Ada_Cubes")
	expect(t, ada.post("/auth/offline/nonce", map[string]any{}), http.StatusServiceUnavailable, "UNAVAILABLE")
}
