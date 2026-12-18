// Package identity owns members, sessions and the authenticated principal.
// BE1 provides only the principal boundary and the viewer read. Session
// issuance and verification arrive with BE2.
package identity

import (
	"context"

	"github.com/google/uuid"

	"github.com/RenzoGT/cubecore/services/api/internal/platform/apperror"
)

// Principal is the authenticated actor of a request. Only an authenticator
// that verified an application session may create one.
type Principal struct {
	MemberID uuid.UUID
}

type principalKey struct{}

// WithPrincipal returns a context that carries p.
func WithPrincipal(ctx context.Context, p Principal) context.Context {
	return context.WithValue(ctx, principalKey{}, p)
}

// PrincipalFrom returns the principal stored in ctx, if any.
func PrincipalFrom(ctx context.Context) (Principal, bool) {
	p, ok := ctx.Value(principalKey{}).(Principal)
	return p, ok
}

// ErrUnauthenticated reports a missing, expired or unusable session.
// The message is identical in every case so callers learn nothing more.
var ErrUnauthenticated = apperror.New(apperror.Unauthenticated, "authentication required")
