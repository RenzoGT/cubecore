// Package migrations embeds the ordered Goose SQL migrations owned by the Go service.
package migrations

import "embed"

// FS holds every migration file. Goose is the only migrator for these tables.
//
//go:embed *.sql
var FS embed.FS
