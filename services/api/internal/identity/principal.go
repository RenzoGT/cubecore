// Package identity owns members, sessions and the authenticated principal.
// BE2 adds login transactions, email challenges, rotating sessions,
// provider reconciliation and offline training enrollment.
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
	// FamilyID is the session family that authenticated the request. Zero
	// for test principals injected without a session.
	FamilyID uuid.UUID
	// AccessDigest lets sensitive writes revalidate the exact cookie inside their transaction.
	AccessDigest [32]byte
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
