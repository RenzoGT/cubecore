package learn

import "github.com/RenzoGT/cubecore/services/api/internal/platform/database"

var RequiredSchema = []database.TableRequirement{
	{Name: "learn_lessons", Columns: map[string]database.Column{
		"id":               {Type: "uuid", NotNull: true},
		"slug":             {Type: "text", NotNull: true},
		"kind":             {Type: "text", NotNull: true},
		"event":            {Type: "text", NotNull: true},
		"category":         {Type: "text", NotNull: true},
		"category_order":   {Type: "integer"},
		"case_number":      {Type: "integer"},
		"position":         {Type: "integer", NotNull: true},
		"current_revision": {Type: "integer"},
	}},
	{Name: "learn_lesson_revisions", Columns: map[string]database.Column{
		"lesson_id":    {Type: "uuid", NotNull: true},
		"revision":     {Type: "integer", NotNull: true},
		"content":      {Type: "jsonb", NotNull: true},
		"reviewed_at":  {Type: "timestamp with time zone", NotNull: true},
		"withdrawn_at": {Type: "timestamp with time zone"},
	}},
}
