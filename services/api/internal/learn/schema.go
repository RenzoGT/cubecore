package learn

import "github.com/RenzoGT/cubecore/services/api/internal/platform/database"

var CatalogSchema = []database.TableRequirement{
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

var ProgressSchema = []database.TableRequirement{
	{Name: "learn_paths", Columns: map[string]database.Column{
		"id": {Type: "uuid", NotNull: true}, "slug": {Type: "text", NotNull: true},
		"position": {Type: "integer", NotNull: true}, "current_revision": {Type: "integer"},
	}},
	{Name: "learn_path_revisions", Columns: map[string]database.Column{
		"path_id": {Type: "uuid", NotNull: true}, "revision": {Type: "integer", NotNull: true},
		"texts": {Type: "jsonb", NotNull: true}, "step_count": {Type: "smallint", NotNull: true},
	}},
	{Name: "learn_steps", Columns: map[string]database.Column{
		"id": {Type: "uuid", NotNull: true}, "path_id": {Type: "uuid", NotNull: true},
		"lesson_id": {Type: "uuid", NotNull: true},
	}},
	{Name: "learn_path_revision_steps", Columns: map[string]database.Column{
		"path_id": {Type: "uuid", NotNull: true}, "revision": {Type: "integer", NotNull: true},
		"position": {Type: "smallint", NotNull: true}, "step_id": {Type: "uuid", NotNull: true},
		"minutes": {Type: "smallint"}, "titles": {Type: "jsonb", NotNull: true},
	}},
	{Name: "learn_path_progress", Columns: map[string]database.Column{
		"member_id": {Type: "uuid", NotNull: true}, "path_id": {Type: "uuid", NotNull: true},
		"revision": {Type: "integer", NotNull: true}, "started_at": {Type: "timestamp with time zone", NotNull: true},
		"position_step_id": {Type: "uuid"}, "position_lesson_id": {Type: "uuid"}, "position_revision": {Type: "integer"},
		"position_variant": {Type: "text"}, "position_move": {Type: "smallint"}, "position_at": {Type: "timestamp with time zone"},
	}},
	{Name: "learn_steps_done", Columns: map[string]database.Column{
		"member_id": {Type: "uuid", NotNull: true}, "path_id": {Type: "uuid", NotNull: true},
		"step_id": {Type: "uuid", NotNull: true}, "done_at": {Type: "timestamp with time zone", NotNull: true},
	}},
	{Name: "learn_marks", Columns: map[string]database.Column{
		"member_id": {Type: "uuid", NotNull: true}, "lesson_id": {Type: "uuid", NotNull: true},
		"mark": {Type: "text"}, "revision": {Type: "integer", NotNull: true},
		"updated_at": {Type: "timestamp with time zone", NotNull: true},
	}},
	{Name: "learn_receipts", Columns: map[string]database.Column{
		"member_id": {Type: "uuid", NotNull: true}, "operation_id": {Type: "uuid", NotNull: true},
		"digest": {Type: "bytea", NotNull: true}, "revision": {Type: "integer", NotNull: true},
		"created_at": {Type: "timestamp with time zone", NotNull: true},
	}},
}
