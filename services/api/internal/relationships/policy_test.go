package relationships_test

import (
	"testing"

	"github.com/google/uuid"

	"github.com/RenzoGT/cubecore/services/api/internal/relationships"
)

// The audience decision every BE4 surface (posts, media, feed, saves) must
// call. These cases are the authorization tests for those future surfaces.
func TestDecide(t *testing.T) {
	owner, viewer := uuid.New(), uuid.New()
	type c struct {
		vis, stats string
		follow     relationships.FollowState
		content    bool
		statistics bool
	}
	for name, tc := range map[string]c{
		"public stranger":               {"public", "only_me", relationships.FollowNone, true, false},
		"public stranger audience":      {"public", "audience", relationships.FollowNone, true, true},
		"private stranger":              {"private", "audience", relationships.FollowNone, false, false},
		"private pending":               {"private", "audience", relationships.FollowPending, false, false},
		"private accepted":              {"private", "audience", relationships.FollowAccepted, true, true},
		"private accepted stats hidden": {"private", "only_me", relationships.FollowAccepted, true, false},
		"removed follower":              {"private", "audience", relationships.FollowNone, false, false},
	} {
		got := relationships.Decide(viewer, owner, tc.vis, tc.stats, tc.follow)
		if got.CanViewContent != tc.content || got.CanViewStatistics != tc.statistics || got.IsOwner {
			t.Errorf("%s: %+v", name, got)
		}
	}
	self := relationships.Decide(owner, owner, "private", "only_me", relationships.FollowNone)
	if !self.IsOwner || !self.CanViewContent || !self.CanViewStatistics {
		t.Errorf("owner: %+v", self)
	}
}
