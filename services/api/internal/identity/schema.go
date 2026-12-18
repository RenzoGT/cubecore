package identity

import "github.com/RenzoGT/cubecore/services/api/internal/platform/database"

// RequiredSchema lists the tables and columns the identity queries read.
// Readiness fails unless the database matches, whatever its version says.
// Keep it in step with store/queries.sql and the migrations.
var RequiredSchema = []database.TableRequirement{{
	Name: "members",
	Columns: map[string]string{
		"id":           "uuid",
		"handle":       "text",
		"display_name": "text",
		"status":       "text",
		"created_at":   "timestamp with time zone",
	},
}}
