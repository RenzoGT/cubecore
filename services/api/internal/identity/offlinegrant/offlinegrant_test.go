package offlinegrant_test

import (
	"bytes"
	"crypto/ecdsa"
	"encoding/base64"
	"encoding/json"
	"flag"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/RenzoGT/cubecore/services/api/internal/identity/offlinegrant"
	"github.com/RenzoGT/cubecore/services/api/internal/testsupport/testkeys"
)

var update = flag.Bool("update", false, "rewrite docs/offline-grant-vectors.json")

const (
	vectorsPath    = "../../../docs/offline-grant-vectors.json"
	enrollmentPath = "../../../../../docs/harness/training-v1/enrollment.json"
	memberA        = "10000000-0000-4000-8000-000000000001"
	memberB        = "10000000-0000-4000-8000-000000000002"
	grantID        = "3c000000-0000-4000-8000-000000000001"
)

var issuedAt = time.Date(2026, 12, 19, 12, 0, 0, 0, time.UTC)

type device struct {
	ID        string            `json:"id"`
	JKT       string            `json:"jkt"`
	PublicKey offlinegrant.JWK  `json:"publicKey"`
	key       *ecdsa.PrivateKey `json:"-"`
}

func devices() map[string]device {
	out := map[string]device{}
	for label, d := range map[string]struct{ seed, id string }{
		"device-A": {testkeys.DeviceASeed, testkeys.DeviceAID},
		"device-B": {testkeys.DeviceBSeed, testkeys.DeviceBID},
	} {
		k := testkeys.Derive(d.seed)
		out[label] = device{ID: d.id, JKT: offlinegrant.Thumbprint(&k.PublicKey), PublicKey: offlinegrant.PublicJWK("", &k.PublicKey), key: k}
	}
	return out
}

func signer() offlinegrant.Signer {
	return offlinegrant.Signer{KeyID: testkeys.GrantKeyID, Key: testkeys.GrantKey()}
}

func keys() []offlinegrant.Key {
	return []offlinegrant.Key{{KeyID: testkeys.GrantKeyID, Public: &testkeys.GrantKey().PublicKey}}
}

func mustSign(t *testing.T, s offlinegrant.Signer, c offlinegrant.Claims) string {
	t.Helper()
	g, err := s.Sign(c)
	if err != nil {
		t.Fatal(err)
	}
	return g
}

func tamper(grant string) string {
	parts := strings.Split(grant, ".")
	sig, _ := base64.RawURLEncoding.DecodeString(parts[2])
	sig[10] ^= 0x01
	parts[2] = base64.RawURLEncoding.EncodeToString(sig)
	return strings.Join(parts, ".")
}

// TestSharedEnrollmentVectors runs docs/harness/training-v1/enrollment.json
// against real signing and verification with the test-only key.
func TestSharedEnrollmentVectors(t *testing.T) {
	raw, err := os.ReadFile(enrollmentPath)
	if err != nil {
		t.Fatalf("read shared vectors: %v", err)
	}
	var v struct {
		Contract     string    `json:"contract"`
		Subject      string    `json:"subject"`
		Installation string    `json:"installation"`
		Audience     string    `json:"audience"`
		Scope        string    `json:"scope"`
		IssuedAt     time.Time `json:"issuedAt"`
		Cases        []struct {
			ID                  string `json:"id"`
			FamilyDaysRemaining int    `json:"familyDaysRemaining"`
			ElapsedSeconds      int64  `json:"elapsedSeconds"`
			Overrides           struct {
				Member         *string `json:"member"`
				Installation   *string `json:"installation"`
				SignatureValid *bool   `json:"signatureValid"`
				Audience       *string `json:"audience"`
				LoggedOut      *bool   `json:"loggedOut"`
			} `json:"overrides"`
			Expected      string `json:"expected"`
			APIAuthorized bool   `json:"apiAuthorized"`
		} `json:"cases"`
	}
	dec := json.NewDecoder(bytes.NewReader(raw))
	dec.DisallowUnknownFields()
	if err := dec.Decode(&v); err != nil {
		t.Fatalf("decode shared vectors: %v", err)
	}
	if v.Contract != offlinegrant.Version || v.Audience != offlinegrant.Audience || v.Scope != offlinegrant.Scope {
		t.Fatalf("contract mismatch: %s %s %s", v.Contract, v.Audience, v.Scope)
	}
	devs := devices()
	if len(v.Cases) == 0 {
		t.Fatal("no cases")
	}
	for _, c := range v.Cases {
		t.Run(c.ID, func(t *testing.T) {
			familyExpiry := v.IssuedAt.Add(time.Duration(c.FamilyDaysRemaining) * 24 * time.Hour)
			dev := devs[v.Installation]
			claims := offlinegrant.NewClaims(v.Subject, dev.ID, dev.JKT, grantID, v.IssuedAt, familyExpiry)
			if c.Overrides.Audience != nil {
				claims.Aud = *c.Overrides.Audience
			}
			grant := mustSign(t, signer(), claims)
			if c.Overrides.SignatureValid != nil && !*c.Overrides.SignatureValid {
				grant = tamper(grant)
			}
			st := offlinegrant.LocalState{
				Member: v.Subject, InstallationID: dev.ID, InstallationJKT: dev.JKT,
				Now: v.IssuedAt.Add(time.Duration(c.ElapsedSeconds) * time.Second),
			}
			if c.Overrides.Member != nil {
				st.Member = *c.Overrides.Member
			}
			if c.Overrides.Installation != nil {
				other := devs[*c.Overrides.Installation]
				st.InstallationID, st.InstallationJKT = other.ID, other.JKT
			}
			if c.Overrides.LoggedOut != nil {
				st.LoggedOut = *c.Overrides.LoggedOut
			}
			got := offlinegrant.Verify(grant, keys(), st)
			if got.Mode != c.Expected {
				t.Fatalf("mode = %s (%s), want %s", got.Mode, got.Reason, c.Expected)
			}
			if got.APIAuthorized != c.APIAuthorized || got.APIAuthorized {
				t.Fatalf("apiAuthorized = %v", got.APIAuthorized)
			}
		})
	}
}

type vectorLocal struct {
	Member          string    `json:"member"`
	InstallationID  string    `json:"installationId"`
	InstallationJKT string    `json:"installationJkt"`
	Now             time.Time `json:"now"`
	LastSeen        time.Time `json:"lastSeen"`
	LoggedOut       bool      `json:"loggedOut"`
}

type vectorCase struct {
	ID       string              `json:"id"`
	Note     string              `json:"note"`
	Grant    string              `json:"grant"`
	Local    vectorLocal         `json:"local"`
	Expected offlinegrant.Result `json:"expected"`
}

type vectorFile struct {
	Warning       string             `json:"warning"`
	Contract      string             `json:"contract"`
	Keys          []offlinegrant.JWK `json:"keys"`
	Installations map[string]device  `json:"installations"`
	Cases         []vectorCase       `json:"cases"`
}

func buildVectors(t *testing.T) vectorFile {
	devs := devices()
	a, b := devs["device-A"], devs["device-B"]
	family := issuedAt.Add(30 * 24 * time.Hour)
	base := offlinegrant.NewClaims(memberA, a.ID, a.JKT, grantID, issuedAt, family)
	valid := mustSign(t, signer(), base)
	exp := time.Unix(base.Exp, 0).UTC()

	wrongAud := base
	wrongAud.Aud = "other"
	capped := offlinegrant.NewClaims(memberA, a.ID, a.JKT, grantID, issuedAt, issuedAt.Add(2*24*time.Hour))
	unknown := offlinegrant.Signer{KeyID: "unknown-key", Key: testkeys.Derive("cubecore test-only unknown signer v1")}

	local := func(now time.Time) vectorLocal {
		return vectorLocal{Member: memberA, InstallationID: a.ID, InstallationJKT: a.JKT, Now: now, LastSeen: issuedAt}
	}
	at := func(d time.Duration) time.Time { return issuedAt.Add(d) }
	cases := []vectorCase{
		{ID: "valid", Note: "15 minutes after issuance; web access has expired, local training continues", Grant: valid, Local: local(at(15 * time.Minute))},
		{ID: "last-valid-second", Grant: valid, Local: local(exp.Add(-time.Second))},
		{ID: "expired", Note: "exactly at exp", Grant: valid, Local: local(exp)},
		{ID: "family-capped", Note: "family had 2 days left, so exp is 2 days after issuance", Grant: mustSign(t, signer(), capped), Local: local(at(48 * time.Hour))},
		{ID: "wrong-device", Note: "grant copied to device-B", Grant: valid, Local: vectorLocal{Member: memberA, InstallationID: b.ID, InstallationJKT: b.JKT, Now: at(time.Second), LastSeen: issuedAt}},
		{ID: "wrong-audience", Grant: mustSign(t, signer(), wrongAud), Local: local(at(time.Second))},
		{ID: "wrong-member", Note: "member B is signed in locally", Grant: valid, Local: vectorLocal{Member: memberB, InstallationID: a.ID, InstallationJKT: a.JKT, Now: at(time.Second), LastSeen: issuedAt}},
		{ID: "invalid-signature", Grant: tamper(valid), Local: local(at(time.Second))},
		{ID: "unknown-key", Grant: mustSign(t, unknown, base), Local: local(at(time.Second))},
		{ID: "clock-rollback", Note: "device clock earlier than the latest observed time", Grant: valid, Local: vectorLocal{Member: memberA, InstallationID: a.ID, InstallationJKT: a.JKT, Now: at(time.Hour), LastSeen: at(2 * time.Hour)}},
		{ID: "not-yet-valid", Grant: valid, Local: local(at(-time.Second))},
		{ID: "logged-out", Grant: valid, Local: vectorLocal{Member: memberA, InstallationID: a.ID, InstallationJKT: a.JKT, Now: at(time.Second), LastSeen: issuedAt, LoggedOut: true}},
	}
	for i := range cases {
		l := cases[i].Local
		cases[i].Expected = offlinegrant.Verify(cases[i].Grant, keys(), offlinegrant.LocalState{
			Member: l.Member, InstallationID: l.InstallationID, InstallationJKT: l.InstallationJKT,
			Now: l.Now, LastSeen: l.LastSeen, LoggedOut: l.LoggedOut,
		})
	}
	return vectorFile{
		Warning:       "TEST ONLY. The signing and device keys are derived from public seeds in internal/testsupport/testkeys. Never configure them in a running service.",
		Contract:      offlinegrant.Version,
		Keys:          []offlinegrant.JWK{offlinegrant.PublicJWK(testkeys.GrantKeyID, &testkeys.GrantKey().PublicKey)},
		Installations: map[string]device{"device-A": a, "device-B": b},
		Cases:         cases,
	}
}

// TestPublishedVectors checks the committed vector file: regeneration is
// byte-identical and every case has the documented outcome.
func TestPublishedVectors(t *testing.T) {
	built := buildVectors(t)
	out, err := json.MarshalIndent(built, "", "  ")
	if err != nil {
		t.Fatal(err)
	}
	out = append(out, '\n')
	if *update {
		if err := os.WriteFile(vectorsPath, out, 0o644); err != nil {
			t.Fatal(err)
		}
	}
	committed, err := os.ReadFile(vectorsPath)
	if err != nil {
		t.Fatalf("read vectors: %v (run go test ./internal/identity/offlinegrant -run TestPublishedVectors -update)", err)
	}
	if !bytes.Equal(committed, out) {
		t.Fatal("docs/offline-grant-vectors.json is stale; regenerate with -update and review the diff")
	}
	want := map[string]string{
		"valid": "OK", "last-valid-second": "OK", "expired": "EXPIRED", "family-capped": "EXPIRED",
		"wrong-device": "WRONG_INSTALLATION", "wrong-audience": "WRONG_AUDIENCE", "wrong-member": "WRONG_MEMBER",
		"invalid-signature": "INVALID_SIGNATURE", "unknown-key": "UNKNOWN_KEY", "clock-rollback": "CLOCK_ROLLBACK",
		"not-yet-valid": "NOT_YET_VALID", "logged-out": "LOGGED_OUT",
	}
	for _, c := range built.Cases {
		if c.Expected.Reason != want[c.ID] {
			t.Errorf("%s: reason %s, want %s", c.ID, c.Expected.Reason, want[c.ID])
		}
		wantMode := offlinegrant.Locked
		if want[c.ID] == "OK" {
			wantMode = offlinegrant.LocalOnly
		}
		if c.Expected.Mode != wantMode || c.Expected.APIAuthorized {
			t.Errorf("%s: %+v", c.ID, c.Expected)
		}
	}
}

func TestEnrollmentSignatureRoundTrip(t *testing.T) {
	dev := devices()["device-A"]
	msg := offlinegrant.EnrollmentMessage("nonce", dev.ID, memberA, dev.JKT)
	sig, err := offlinegrant.SignES256(dev.key, msg)
	if err != nil {
		t.Fatal(err)
	}
	pub, err := offlinegrant.ParseJWK(dev.PublicKey)
	if err != nil {
		t.Fatal(err)
	}
	if !offlinegrant.VerifyES256(pub, msg, sig) {
		t.Fatal("valid signature rejected")
	}
	if offlinegrant.VerifyES256(pub, offlinegrant.EnrollmentMessage("other", dev.ID, memberA, dev.JKT), sig) {
		t.Fatal("signature accepted for another nonce")
	}
	if _, err := offlinegrant.ParseJWK(offlinegrant.JWK{Kty: "EC", Crv: "P-256", X: dev.PublicKey.X, Y: dev.PublicKey.X}); err == nil {
		t.Fatal("point off the curve accepted")
	}
}

func TestGrantLifetimeIsCappedBySevenDaysAndFamily(t *testing.T) {
	c := offlinegrant.NewClaims(memberA, "i", "j", grantID, issuedAt, issuedAt.Add(30*24*time.Hour))
	if c.Exp-c.Iat != 604800 {
		t.Fatalf("lifetime = %d", c.Exp-c.Iat)
	}
	c = offlinegrant.NewClaims(memberA, "i", "j", grantID, issuedAt, issuedAt.Add(time.Hour))
	if c.Exp-c.Iat != 3600 {
		t.Fatalf("capped lifetime = %d", c.Exp-c.Iat)
	}
}
