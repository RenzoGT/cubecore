package social

import "github.com/RenzoGT/cubecore/services/api/internal/platform/database"

var RequiredSchema = []database.TableRequirement{
	{Name: "social_posts", Columns: map[string]database.Column{
		"id": {Type: "uuid", NotNull: true}, "author_id": {Type: "uuid", NotNull: true},
		"snapshot": {Type: "jsonb"}, "deleted_at": {Type: "timestamp with time zone"}, "audience": {Type: "text", NotNull: true},
	}},
	{Name: "social_media", Columns: map[string]database.Column{
		"id": {Type: "uuid", NotNull: true}, "owner_id": {Type: "uuid", NotNull: true},
		"state": {Type: "text", NotNull: true}, "lease_until": {Type: "timestamp with time zone"},
	}},
	{Name: "social_local_objects", Columns: map[string]database.Column{"media_id": {Type: "uuid", NotNull: true}, "video": {Type: "bytea", NotNull: true}}},
	{Name: "social_media_events", Columns: map[string]database.Column{"id": {Type: "uuid", NotNull: true}, "digest": {Type: "bytea", NotNull: true}}},
	{Name: "social_receipts", Columns: map[string]database.Column{"operation_id": {Type: "uuid", NotNull: true}, "digest": {Type: "bytea", NotNull: true}}},
	{Name: "social_previews", Columns: map[string]database.Column{"id": {Type: "uuid", NotNull: true}, "expires_at": {Type: "timestamp with time zone", NotNull: true}}},
	{Name: "social_blocks", Columns: map[string]database.Column{"blocker_id": {Type: "uuid", NotNull: true}, "blocked_id": {Type: "uuid", NotNull: true}}},
	{Name: "social_saves", Columns: map[string]database.Column{"member_id": {Type: "uuid", NotNull: true}, "post_id": {Type: "uuid", NotNull: true}}},
	{Name: "social_comments", Columns: map[string]database.Column{"post_id": {Type: "uuid", NotNull: true}, "parent_id": {Type: "uuid"}}},
	{Name: "social_reactions", Columns: map[string]database.Column{"post_id": {Type: "uuid", NotNull: true}, "kind": {Type: "text", NotNull: true}}},
	{Name: "social_outbox", Columns: map[string]database.Column{"id": {Type: "uuid", NotNull: true}, "lease_id": {Type: "uuid"}}},
}
