package identity

import "github.com/RenzoGT/cubecore/services/api/internal/platform/database"

// RequiredSchema lists the tables and columns the identity queries read.
// Readiness fails unless the database matches, whatever its version says.
// Every column is scanned into a non-pointer Go value, so each must be
// NOT NULL in the catalog. Keep it in step with store/queries.sql and the
// migrations.
var RequiredSchema = []database.TableRequirement{{
	Name: "members",
	Columns: map[string]database.Column{
		"id":           {Type: "uuid", NotNull: true},
		"handle":       {Type: "text", NotNull: true},
		"display_name": {Type: "text", NotNull: true},
		"status":       {Type: "text", NotNull: true},
		"created_at":   {Type: "timestamp with time zone", NotNull: true},
	},
}}
