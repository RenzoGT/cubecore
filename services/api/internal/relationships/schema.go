package relationships

import "github.com/RenzoGT/cubecore/services/api/internal/platform/database"

// RequiredSchema lists the tables the relationship queries read besides
// members, which identity.RequiredSchema covers.
var RequiredSchema = []database.TableRequirement{
	{
		Name: "follows",
		Columns: map[string]database.Column{
			"follower_id":  {Type: "uuid", NotNull: true},
			"followed_id":  {Type: "uuid", NotNull: true},
			"state":        {Type: "text", NotNull: true},
			"requested_at": {Type: "timestamp with time zone", NotNull: true},
			"accepted_at":  {Type: "timestamp with time zone"},
		},
	},
}
