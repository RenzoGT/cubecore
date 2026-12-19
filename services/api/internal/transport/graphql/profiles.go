package graphql

import (
	"context"
	"strings"

	"github.com/google/uuid"

	"github.com/RenzoGT/cubecore/services/api/internal/identity"
	"github.com/RenzoGT/cubecore/services/api/internal/platform/apperror"
	"github.com/RenzoGT/cubecore/services/api/internal/relationships"
	"github.com/RenzoGT/cubecore/services/api/internal/transport/graphql/model"
)

// viewerID returns the session member. @authenticated guarantees one.
func viewerID(ctx context.Context) uuid.UUID {
	p, _ := identity.PrincipalFrom(ctx)
	return p.MemberID
}

var errInvalidID = apperror.WithReason(apperror.BadUserInput, "INVALID_ID", "invalid member ID")

func parseMemberID(id string) (uuid.UUID, error) {
	u, err := uuid.Parse(id)
	if err != nil || u.String() != id {
		return uuid.Nil, errInvalidID
	}
	return u, nil
}

func profileModel(p relationships.Profile, err error) (*model.Profile, error) {
	if err != nil {
		return nil, err
	}
	return &model.Profile{
		ID:                p.ID.String(),
		Handle:            p.Handle,
		DisplayName:       p.DisplayName,
		Visibility:        model.ProfileVisibility(strings.ToUpper(p.Visibility)),
		IsViewer:          p.IsOwner,
		ViewerFollowState: model.FollowState(p.ViewerFollow),
		FollowsViewer:     p.FollowsViewer,
		CanViewContent:    p.CanViewContent,
		CanViewStatistics: p.CanViewStatistics,
	}, nil
}
