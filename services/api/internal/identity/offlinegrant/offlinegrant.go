// Package offlinegrant signs and verifies training-v1 offline grants.
//
// A grant is a compact JWS (ES256) that lets one enrolled installation keep
// training locally for a bounded time. It is never an API credential: no
// network endpoint accepts it. Verify is the reference for the checks the
// web client performs on the device; the server itself only issues grants.
package offlinegrant

import (
	"crypto"
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/sha256"
	"crypto/subtle"
	"crypto/x509"
	"encoding/asn1"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"math/big"
	"strings"
	"time"
)

// Contract constants from docs/harness/training-v1/README.md.
const (
	Version  = "training-v1"
	Issuer   = "cubecore-api"
	Audience = "cubecore-offline"
	Scope    = "training:local"
	Type     = "cubecore-offline+jwt"
	Alg      = "ES256"
	// MaxLifetime is the longest grant: seven days from issuance.
	MaxLifetime = 7 * 24 * time.Hour
	// EnrollmentPrefix starts the message an installation signs to prove
	// possession of its key during enrollment.
	EnrollmentPrefix = "cubecore-offline-enrollment.v1"
)

// Modes returned by Verify.
const (
	LocalOnly = "LOCAL_ONLY"
	Locked    = "LOCKED"
)

// Claims is the grant payload.
type Claims struct {
	V     string       `json:"v"`
	Iss   string       `json:"iss"`
	Aud   string       `json:"aud"`
	Scope string       `json:"scope"`
	Sub   string       `json:"sub"`
	Ins   string       `json:"ins"`
	Cnf   Confirmation `json:"cnf"`
	Jti   string       `json:"jti"`
	Iat   int64        `json:"iat"`
	Exp   int64        `json:"exp"`
}

// Confirmation binds the grant to an installation key (RFC 7800 style).
type Confirmation struct {
	Jkt string `json:"jkt"`
}

type header struct {
	Alg string `json:"alg"`
	Kid string `json:"kid"`
	Typ string `json:"typ"`
}

// NewClaims returns the standard claims for a grant issued at iat. The
// expiry is the earlier of iat+MaxLifetime and familyExpiry, in whole
// seconds, so the grant never outlives the session family that enrolled it.
func NewClaims(member, installation, jkt, grantID string, iat, familyExpiry time.Time) Claims {
	exp := iat.Add(MaxLifetime)
	if familyExpiry.Before(exp) {
		exp = familyExpiry
	}
	return Claims{
		V: Version, Iss: Issuer, Aud: Audience, Scope: Scope,
		Sub: member, Ins: installation, Cnf: Confirmation{Jkt: jkt}, Jti: grantID,
		Iat: iat.Unix(), Exp: exp.Unix(),
	}
}

// Signer holds the private signing key. It is separate from every session
// secret.
type Signer struct {
	KeyID string
	Key   *ecdsa.PrivateKey
}

// Sign encodes and signs c. Signatures are deterministic (RFC 6979), which
// keeps the published test vectors reproducible.
func (s Signer) Sign(c Claims) (string, error) {
	if s.Key == nil || s.Key.Curve != elliptic.P256() {
		return "", errors.New("offlinegrant: P-256 signing key required")
	}
	h, err := json.Marshal(header{Alg: Alg, Kid: s.KeyID, Typ: Type})
	if err != nil {
		return "", err
	}
	p, err := json.Marshal(c)
	if err != nil {
		return "", err
	}
	input := b64(h) + "." + b64(p)
	sig, err := SignES256(s.Key, []byte(input))
	if err != nil {
		return "", err
	}
	return input + "." + b64(sig), nil
}

// SignES256 returns the 64-byte r||s signature over SHA-256(msg), the JWS and
// WebCrypto encoding.
func SignES256(key *ecdsa.PrivateKey, msg []byte) ([]byte, error) {
	digest := sha256.Sum256(msg)
	der, err := key.Sign(nil, digest[:], crypto.SHA256)
	if err != nil {
		return nil, err
	}
	var parsed struct{ R, S *big.Int }
	if _, err := asn1.Unmarshal(der, &parsed); err != nil {
		return nil, err
	}
	out := make([]byte, 64)
	parsed.R.FillBytes(out[:32])
	parsed.S.FillBytes(out[32:])
	return out, nil
}

// VerifyES256 checks a 64-byte r||s signature over SHA-256(msg).
func VerifyES256(pub *ecdsa.PublicKey, msg, sig []byte) bool {
	if pub == nil || pub.Curve != elliptic.P256() || len(sig) != 64 {
		return false
	}
	digest := sha256.Sum256(msg)
	r := new(big.Int).SetBytes(sig[:32])
	s := new(big.Int).SetBytes(sig[32:])
	return ecdsa.Verify(pub, digest[:], r, s)
}

// Key is an allowlisted verification key.
type Key struct {
	KeyID  string
	Public *ecdsa.PublicKey
}

// LocalState is what the device knows when it evaluates a grant.
type LocalState struct {
	// Member is the member of the current local session generation.
	Member string
	// InstallationID and InstallationKey identify this device's enrolled key.
	InstallationID  string
	InstallationJKT string
	// Now is the device clock. LastSeen is the latest time the device has
	// observed; Now before LastSeen means the clock was rolled back.
	Now      time.Time
	LastSeen time.Time
	// LoggedOut is true after a local logout since issuance.
	LoggedOut bool
}

// Result is the local access decision. APIAuthorized is always false: a
// grant never authorizes a network request.
type Result struct {
	Mode          string `json:"mode"`
	Reason        string `json:"reason"`
	APIAuthorized bool   `json:"apiAuthorized"`
}

// Reasons for a LOCKED result, in the order Verify checks them.
const (
	ReasonOK            = "OK"
	ReasonMalformed     = "MALFORMED"
	ReasonUnknownKey    = "UNKNOWN_KEY"
	ReasonBadSignature  = "INVALID_SIGNATURE"
	ReasonWrongContract = "WRONG_CONTRACT"
	ReasonWrongAudience = "WRONG_AUDIENCE"
	ReasonWrongMember   = "WRONG_MEMBER"
	ReasonWrongDevice   = "WRONG_INSTALLATION"
	ReasonNotYetValid   = "NOT_YET_VALID"
	ReasonExpired       = "EXPIRED"
	ReasonClockRollback = "CLOCK_ROLLBACK"
	ReasonLoggedOut     = "LOGGED_OUT"
	ReasonMissingProof  = "MISSING_PROOF"
)

func locked(reason string) Result { return Result{Mode: Locked, Reason: reason} }

// Verify evaluates grant on the device. Every check must pass for
// LOCAL_ONLY. The expiry is exclusive: at exactly exp the grant is locked.
func Verify(grant string, keys []Key, st LocalState) Result {
	parts := strings.Split(grant, ".")
	if len(parts) != 3 {
		return locked(ReasonMalformed)
	}
	var h header
	if err := decodeJSON(parts[0], &h); err != nil || h.Alg != Alg || h.Typ != Type || h.Kid == "" {
		return locked(ReasonMalformed)
	}
	var key *ecdsa.PublicKey
	for _, k := range keys {
		if k.KeyID == h.Kid {
			key = k.Public
			break
		}
	}
	if key == nil {
		return locked(ReasonUnknownKey)
	}
	sig, err := base64.RawURLEncoding.DecodeString(parts[2])
	if err != nil || !VerifyES256(key, []byte(parts[0]+"."+parts[1]), sig) {
		return locked(ReasonBadSignature)
	}
	var c Claims
	if err := decodeJSON(parts[1], &c); err != nil {
		return locked(ReasonMalformed)
	}
	switch {
	case c.V != Version || c.Iss != Issuer || c.Scope != Scope:
		return locked(ReasonWrongContract)
	case c.Aud != Audience:
		return locked(ReasonWrongAudience)
	case !equal(c.Sub, st.Member):
		return locked(ReasonWrongMember)
	case st.InstallationJKT == "" || st.InstallationID == "":
		return locked(ReasonMissingProof)
	case !equal(c.Cnf.Jkt, st.InstallationJKT) || !equal(c.Ins, st.InstallationID):
		return locked(ReasonWrongDevice)
	case st.Now.Unix() < c.Iat:
		return locked(ReasonNotYetValid)
	case st.Now.Unix() >= c.Exp:
		return locked(ReasonExpired)
	case !st.LastSeen.IsZero() && st.Now.Before(st.LastSeen):
		return locked(ReasonClockRollback)
	case st.LoggedOut:
		return locked(ReasonLoggedOut)
	}
	return Result{Mode: LocalOnly, Reason: ReasonOK}
}

// Decode returns the unverified claims, for diagnostics in tests only.
func Decode(grant string) (Claims, error) {
	parts := strings.Split(grant, ".")
	if len(parts) != 3 {
		return Claims{}, errors.New("offlinegrant: malformed grant")
	}
	var c Claims
	return c, decodeJSON(parts[1], &c)
}

// JWK is a public P-256 key in JSON Web Key form.
type JWK struct {
	Kty string `json:"kty"`
	Crv string `json:"crv"`
	Kid string `json:"kid,omitempty"`
	Use string `json:"use,omitempty"`
	Alg string `json:"alg,omitempty"`
	X   string `json:"x"`
	Y   string `json:"y"`
}

// PublicJWK encodes pub. kid, use and alg are set when kid is not empty.
func PublicJWK(kid string, pub *ecdsa.PublicKey) JWK {
	raw, err := pub.Bytes()
	if err != nil || len(raw) != 65 {
		return JWK{}
	}
	j := JWK{Kty: "EC", Crv: "P-256", X: b64(raw[1:33]), Y: b64(raw[33:])}
	if kid != "" {
		j.Kid, j.Use, j.Alg = kid, "sig", Alg
	}
	return j
}

// ParseJWK decodes a public P-256 JWK and rejects anything else.
func ParseJWK(j JWK) (*ecdsa.PublicKey, error) {
	if j.Kty != "EC" || j.Crv != "P-256" {
		return nil, errors.New("offlinegrant: key must be EC P-256")
	}
	x, err1 := base64.RawURLEncoding.DecodeString(j.X)
	y, err2 := base64.RawURLEncoding.DecodeString(j.Y)
	if err1 != nil || err2 != nil || len(x) != 32 || len(y) != 32 {
		return nil, errors.New("offlinegrant: invalid coordinates")
	}
	raw := append([]byte{4}, append(x, y...)...)
	pub, err := ecdsa.ParseUncompressedPublicKey(elliptic.P256(), raw)
	if err != nil {
		return nil, errors.New("offlinegrant: point not on curve")
	}
	return pub, nil
}

// Thumbprint is the RFC 7638 SHA-256 thumbprint of pub, base64url.
func Thumbprint(pub *ecdsa.PublicKey) string {
	j := PublicJWK("", pub)
	canonical := fmt.Sprintf(`{"crv":"P-256","kty":"EC","x":"%s","y":"%s"}`, j.X, j.Y)
	sum := sha256.Sum256([]byte(canonical))
	return b64(sum[:])
}

// EnrollmentMessage is the exact text an installation signs at enrollment.
func EnrollmentMessage(nonce, installationID, memberID, jkt string) []byte {
	return []byte(strings.Join([]string{EnrollmentPrefix, nonce, installationID, memberID, jkt}, "|"))
}

// ParsePrivateKey reads a PKCS#8 P-256 private key.
func ParsePrivateKey(der []byte) (*ecdsa.PrivateKey, error) {
	k, err := x509.ParsePKCS8PrivateKey(der)
	if err != nil {
		return nil, errors.New("offlinegrant: invalid PKCS#8 key")
	}
	ec, ok := k.(*ecdsa.PrivateKey)
	if !ok || ec.Curve != elliptic.P256() {
		return nil, errors.New("offlinegrant: key must be ECDSA P-256")
	}
	return ec, nil
}

// ParsePublicKey reads a PKIX (SPKI) P-256 public key.
func ParsePublicKey(der []byte) (*ecdsa.PublicKey, error) {
	k, err := x509.ParsePKIXPublicKey(der)
	if err != nil {
		return nil, errors.New("offlinegrant: invalid SPKI key")
	}
	ec, ok := k.(*ecdsa.PublicKey)
	if !ok || ec.Curve != elliptic.P256() {
		return nil, errors.New("offlinegrant: key must be ECDSA P-256")
	}
	return ec, nil
}

func equal(a, b string) bool {
	return len(a) == len(b) && subtle.ConstantTimeCompare([]byte(a), []byte(b)) == 1
}

func b64(b []byte) string { return base64.RawURLEncoding.EncodeToString(b) }

func decodeJSON(part string, v any) error {
	raw, err := base64.RawURLEncoding.DecodeString(part)
	if err != nil {
		return err
	}
	dec := json.NewDecoder(strings.NewReader(string(raw)))
	dec.DisallowUnknownFields()
	return dec.Decode(v)
}
