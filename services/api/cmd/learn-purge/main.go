// Command learn-purge removes one expired receipt batch using the API role.
package main

import (
	"context"
	"fmt"
	"os"
	"time"

	"github.com/RenzoGT/cubecore/services/api/internal/learn"
	"github.com/RenzoGT/cubecore/services/api/internal/platform/database"
)

func main() {
	if len(os.Args) != 1 || os.Getenv("CUBECORE_API_DATABASE_URL") == "" {
		fmt.Fprintln(os.Stderr, "usage: configure CUBECORE_API_DATABASE_URL and run learn-purge with no arguments")
		os.Exit(1)
	}
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	if err := run(ctx); err != nil {
		fmt.Fprintln(os.Stderr, "learning receipt purge failed")
		os.Exit(1)
	}
}

func run(ctx context.Context) error {
	pool, err := database.OpenPool(ctx, os.Getenv("CUBECORE_API_DATABASE_URL"), database.PoolOptions{MaxConns: 1})
	if err != nil {
		return err
	}
	defer pool.Close()
	count, err := learn.PurgeReceipts(ctx, pool, time.Now())
	if err == nil {
		fmt.Printf("Purged %d learning receipts\n", count)
	}
	return err
}
