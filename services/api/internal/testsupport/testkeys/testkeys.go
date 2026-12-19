// Package testkeys derives fixed P-256 keys for tests and published test
// vectors. The keys are public knowledge: anyone can derive them from the
// seeds below. Never configure them in a running service. Only tests import
// this package.
package testkeys

import (
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/sha256"
	"crypto/x509"
	"encoding/base64"
	"fmt"
)

// GrantKeyID labels the test-only grant signing key.
const GrantKeyID = "test-only-2026-12"

// Seeds. Changing one changes every published vector.
const (
	GrantSeed   = "cubecore test-only offline grant signing key v1"
	DeviceASeed = "cubecore test-only installation device-A v1"
	DeviceBSeed = "cubecore test-only installation device-B v1"
)

// Installation IDs for the training-v1 labels device-A and device-B.
const (
	DeviceAID = "2a000000-0000-4000-8000-00000000000a"
	DeviceBID = "2b000000-0000-4000-8000-00000000000b"
)

// Derive returns the P-256 key whose scalar is SHA-256(seed).
func Derive(seed string) *ecdsa.PrivateKey {
	for i := 0; ; i++ {
		sum := sha256.Sum256(fmt.Appendf(nil, "%s#%d", seed, i))
		k, err := ecdsa.ParseRawPrivateKey(elliptic.P256(), sum[:])
		if err == nil {
			return k
		}
	}
}

// GrantKey is the test-only grant signing key.
func GrantKey() *ecdsa.PrivateKey { return Derive(GrantSeed) }

// GrantKeyConfig encodes GrantKey in the CUBECORE_API_GRANT_SIGNING_KEY form.
func GrantKeyConfig() string {
	der, err := x509.MarshalPKCS8PrivateKey(GrantKey())
	if err != nil {
		panic(err)
	}
	return GrantKeyID + ":" + base64.StdEncoding.EncodeToString(der)
}
