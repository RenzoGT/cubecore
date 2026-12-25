package dm

import "github.com/RenzoGT/cubecore/services/api/internal/platform/database"

// RequiredSchema lists the messaging columns that the block transaction and
// the closed commands read.
var RequiredSchema = []database.TableRequirement{
	{Name: "dm_mailboxes", Columns: map[string]database.Column{
		"member_id": {Type: "uuid", NotNull: true}, "request_policy": {Type: "text", NotNull: true},
		"revision": {Type: "bigint", NotNull: true},
	}},
	{Name: "dm_requests", Columns: map[string]database.Column{
		"id": {Type: "uuid", NotNull: true}, "member_low": {Type: "uuid", NotNull: true}, "member_high": {Type: "uuid", NotNull: true},
		"sender_id": {Type: "uuid", NotNull: true}, "body": {Type: "text", NotNull: true}, "state": {Type: "text", NotNull: true},
		"sent_at": {Type: "timestamp with time zone", NotNull: true},
	}},
	{Name: "dm_contact_pauses", Columns: map[string]database.Column{
		"member_id": {Type: "uuid", NotNull: true}, "paused_for_id": {Type: "uuid", NotNull: true},
	}},
	{Name: "dm_budget_events", Columns: map[string]database.Column{
		"member_id": {Type: "uuid", NotNull: true}, "budget": {Type: "text", NotNull: true},
		"occurred_at": {Type: "timestamp with time zone", NotNull: true},
	}},
	{Name: "dm_conversations", Columns: map[string]database.Column{
		"id": {Type: "uuid", NotNull: true}, "member_low": {Type: "uuid", NotNull: true}, "member_high": {Type: "uuid", NotNull: true},
		"state": {Type: "text", NotNull: true}, "last_position": {Type: "integer", NotNull: true},
	}},
	{Name: "dm_participants", Columns: map[string]database.Column{
		"conversation_id": {Type: "uuid", NotNull: true}, "member_id": {Type: "uuid", NotNull: true},
		"last_read_position": {Type: "integer", NotNull: true}, "last_activity_at": {Type: "timestamp with time zone", NotNull: true},
	}},
	{Name: "dm_messages", Columns: map[string]database.Column{
		"conversation_id": {Type: "uuid", NotNull: true}, "position": {Type: "integer", NotNull: true},
		"id": {Type: "uuid", NotNull: true}, "sender_id": {Type: "uuid", NotNull: true}, "body": {Type: "text", NotNull: true},
	}},
}
