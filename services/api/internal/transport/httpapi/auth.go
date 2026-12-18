package httpapi

import (
	"errors"
	"net/http"

	"github.com/RenzoGT/cubecore/services/api/internal/identity"
)

// ErrInvalidCredential means the request presented a credential that is
// malformed, expired or revoked. The gate answers HTTP 401.
var ErrInvalidCredential = errors.New("invalid credential")

// Authenticator resolves the principal of a request from its application
// session. It returns ok=false when the request carries no credential.
type Authenticator interface {
	Authenticate(r *http.Request) (p identity.Principal, ok bool, err error)
}

// ClosedAuthenticator is the production authenticator until BE2 delivers
// application sessions. It never yields a principal, so every protected
// field answers UNAUTHENTICATED. There is no development header or default
// member: tests inject their own Authenticator instead.
type ClosedAuthenticator struct{}

// Authenticate always reports an anonymous request.
func (ClosedAuthenticator) Authenticate(*http.Request) (identity.Principal, bool, error) {
	return identity.Principal{}, false, nil
}
