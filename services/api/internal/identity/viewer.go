package identity

import (
	"context"
	"errors"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/RenzoGT/cubecore/services/api/internal/identity/store"
	"github.com/RenzoGT/cubecore/services/api/internal/platform/apperror"
	"github.com/RenzoGT/cubecore/services/api/internal/platform/database"
)

// Viewer is what a member may read about their own account.
type Viewer struct {
	ID          uuid.UUID
	Handle      string
	DisplayName string
	CreatedAt   time.Time
}

// ViewerService reads the current member for an authenticated principal.
type ViewerService struct {
	db      store.DBTX
	queries *store.Queries
}

// NewViewerService returns a service that reads through db.
func NewViewerService(db store.DBTX) *ViewerService {
	return &ViewerService{db: db, queries: store.New()}
}

// Current returns the viewer for the principal in ctx. A missing principal,
// an unknown member and a suspended member all yield ErrUnauthenticated.
func (s *ViewerService) Current(ctx context.Context) (Viewer, error) {
	p, ok := PrincipalFrom(ctx)
	if !ok {
		return Viewer{}, ErrUnauthenticated
	}
	row, err := s.queries.GetActiveMember(ctx, s.db, p.MemberID)
	switch {
	case errors.Is(err, pgx.ErrNoRows):
		return Viewer{}, ErrUnauthenticated
	case err != nil && database.IsUnavailable(err):
		return Viewer{}, apperror.Wrap(apperror.Unavailable, "service temporarily unavailable", err)
	case err != nil:
		return Viewer{}, apperror.Wrap(apperror.Internal, "internal error", err)
	}
	return Viewer{
		ID:          row.ID,
		Handle:      row.Handle,
		DisplayName: row.DisplayName,
		CreatedAt:   row.CreatedAt.UTC(),
	}, nil
}
