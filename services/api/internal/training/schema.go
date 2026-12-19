package training

import "github.com/RenzoGT/cubecore/services/api/internal/platform/database"

// RequiredSchema lists the tables and columns the training queries read.
// Readiness fails unless the database matches. Keep it in step with
// store/queries.sql and migrations/00004_training_sync.sql.
var RequiredSchema = []database.TableRequirement{
	{
		Name: "training_sync_heads",
		Columns: map[string]database.Column{
			"member_id":     {Type: "uuid", NotNull: true},
			"head_sequence": {Type: "bigint", NotNull: true},
			"cursor_key":    {Type: "bytea", NotNull: true},
			"created_at":    {Type: "timestamp with time zone", NotNull: true},
			"updated_at":    {Type: "timestamp with time zone", NotNull: true},
		},
	},
	{
		Name: "training_sessions",
		Columns: map[string]database.Column{
			"member_id":    {Type: "uuid", NotNull: true},
			"id":           {Type: "uuid", NotNull: true},
			"event":        {Type: "text", NotNull: true},
			"mode":         {Type: "text", NotNull: true},
			"name":         {Type: "text", NotNull: true},
			"created_at":   {Type: "timestamp with time zone", NotNull: true},
			"revision":     {Type: "integer", NotNull: true},
			"committed_at": {Type: "timestamp with time zone", NotNull: true},
		},
	},
	{
		Name: "training_attempts",
		Columns: map[string]database.Column{
			"member_id":         {Type: "uuid", NotNull: true},
			"id":                {Type: "uuid", NotNull: true},
			"session_id":        {Type: "uuid", NotNull: true},
			"event":             {Type: "text", NotNull: true},
			"mode":              {Type: "text", NotNull: true},
			"occurred_at":       {Type: "timestamp with time zone", NotNull: true},
			"source_order":      {Type: "bigint", NotNull: true},
			"source":            {Type: "text", NotNull: true},
			"raw_ms":            {Type: "bigint"},
			"inspection_ms":     {Type: "bigint"},
			"interrupted":       {Type: "boolean", NotNull: true},
			"presentation_id":   {Type: "uuid"},
			"setup_source":      {Type: "text"},
			"notation":          {Type: "text"},
			"generator":         {Type: "text"},
			"generator_version": {Type: "text"},
			"incidents":         {Type: "json", NotNull: true},
			"override":          {Type: "text"},
			"revision":          {Type: "integer", NotNull: true},
			"committed_at":      {Type: "timestamp with time zone", NotNull: true},
			"deleted_at":        {Type: "timestamp with time zone"},
		},
	},
	{
		Name: "training_changes",
		Columns: map[string]database.Column{
			"member_id":    {Type: "uuid", NotNull: true},
			"sequence":     {Type: "bigint", NotNull: true},
			"kind":         {Type: "text", NotNull: true},
			"entity_id":    {Type: "uuid", NotNull: true},
			"revision":     {Type: "integer", NotNull: true},
			"payload":      {Type: "json"},
			"deleted_at":   {Type: "timestamp with time zone"},
			"committed_at": {Type: "timestamp with time zone", NotNull: true},
		},
	},
	{
		Name: "training_receipts",
		Columns: map[string]database.Column{
			"member_id":    {Type: "uuid", NotNull: true},
			"operation_id": {Type: "uuid", NotNull: true},
			"command":      {Type: "bytea", NotNull: true},
			"kind":         {Type: "text", NotNull: true},
			"entity_id":    {Type: "uuid", NotNull: true},
			"revision":     {Type: "integer", NotNull: true},
			"sequence":     {Type: "bigint", NotNull: true},
			"committed_at": {Type: "timestamp with time zone", NotNull: true},
		},
	},
}
