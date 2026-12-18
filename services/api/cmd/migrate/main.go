// Command migrate applies the Go service's Goose migrations.
//
//	go run ./cmd/migrate up       apply pending migrations
//	go run ./cmd/migrate down     roll back the latest migration
//	go run ./cmd/migrate status   list migrations
//
// It reads CUBECORE_API_DATABASE_URL and refuses any database that already
// holds tables without Goose history, such as the Nest/Prisma database.
package main

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"os"
	"os/signal"
	"syscall"

	"github.com/jackc/pgx/v5/stdlib"

	"github.com/RenzoGT/cubecore/services/api/internal/platform/config"
	"github.com/RenzoGT/cubecore/services/api/internal/platform/database"
	"github.com/RenzoGT/cubecore/services/api/migrations"
)

func main() {
	if err := run(os.Args[1:]); err != nil {
		fmt.Fprintln(os.Stderr, "migrate:", err)
		os.Exit(1)
	}
}

func run(args []string) error {
	if len(args) != 1 {
		return errors.New("usage: migrate up|down|status")
	}
	url := os.Getenv(config.EnvDatabaseURL)
	if url == "" {
		return fmt.Errorf("%s is required", config.EnvDatabaseURL)
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	pool, err := database.OpenPool(ctx, url, database.PoolOptions{MaxConns: 2})
	if err != nil {
		return err
	}
	defer pool.Close()
	db := stdlib.OpenDBFromPool(pool)
	defer db.Close()

	logger := slog.New(slog.NewTextHandler(os.Stdout, nil))
	m, err := database.NewMigrator(db, migrations.FS, logger)
	if err != nil {
		return err
	}
	switch args[0] {
	case "up":
		_, err = m.Up(ctx)
	case "down":
		_, err = m.Down(ctx)
	case "status":
		err = printStatus(ctx, m)
	default:
		return fmt.Errorf("unknown command %q: use up, down or status", args[0])
	}
	return err
}

func printStatus(ctx context.Context, m *database.Migrator) error {
	statuses, err := m.Status(ctx)
	if err != nil {
		return err
	}
	for _, s := range statuses {
		applied := "pending"
		if !s.AppliedAt.IsZero() {
			applied = s.AppliedAt.UTC().Format("2006-01-02T15:04:05Z")
		}
		fmt.Printf("%05d  %-40s %s\n", s.Source.Version, s.Source.Path, applied)
	}
	return nil
}
