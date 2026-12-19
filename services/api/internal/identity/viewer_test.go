package identity_test

import (
	"context"
	"errors"
	"testing"

	"github.com/RenzoGT/cubecore/services/api/internal/identity"
	"github.com/RenzoGT/cubecore/services/api/internal/platform/apperror"
)

func TestCurrentWithoutPrincipalNeverQueries(t *testing.T) {
	// A nil DBTX would panic if the service tried to query.
	svc := identity.NewViewerService(nil)
	_, err := svc.Current(context.Background())
	if !errors.Is(err, identity.ErrUnauthenticated) {
		t.Fatalf("err = %v, want ErrUnauthenticated", err)
	}
	if apperror.CodeOf(err) != apperror.Unauthenticated {
		t.Fatalf("code = %s", apperror.CodeOf(err))
	}
}

func TestPrincipalContextRoundTrip(t *testing.T) {
	if _, ok := identity.PrincipalFrom(context.Background()); ok {
		t.Fatal("empty context carries a principal")
	}
	p := identity.Principal{}
	got, ok := identity.PrincipalFrom(identity.WithPrincipal(context.Background(), p))
	if !ok || got != p {
		t.Fatal("principal not stored")
	}
}
