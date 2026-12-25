// Command learn-publish maintains the reviewed catalog using the publisher
// role. JSON is read from stdin; no editorial operation is exposed over HTTP.
package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"strconv"
	"time"

	"github.com/jackc/pgx/v5/pgconn"

	"github.com/RenzoGT/cubecore/services/api/internal/learn"
	"github.com/RenzoGT/cubecore/services/api/internal/platform/database"
)

func main() {
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	if err := run(ctx, os.Args[1:], os.Stdin); err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) {
			fmt.Fprintf(os.Stderr, "catalog statement refused (SQLSTATE %s)\n", pgErr.Code)
		} else {
			fmt.Fprintln(os.Stderr, err)
		}
		os.Exit(1)
	}
}

const usage = "usage: learn-publish create < identity.json | publish UUID REVISION REVIEWED_AT < content.json | withdraw UUID REVISION | create-path < identity.json | publish-path UUID REVISION < content.json"

func run(ctx context.Context, args []string, input io.Reader) error {
	if len(args) == 0 {
		return errors.New(usage)
	}
	url := os.Getenv("CUBECORE_API_PUBLISHER_DATABASE_URL")
	if url == "" {
		return errors.New("CUBECORE_API_PUBLISHER_DATABASE_URL is required")
	}
	pool, err := database.OpenPool(ctx, url, database.PoolOptions{MaxConns: 1})
	if err != nil {
		return errors.New("could not open catalog database")
	}
	defer pool.Close()
	p := learn.Publisher{DB: pool}
	switch {
	case len(args) == 1 && args[0] == "create":
		raw, err := readJSON(input)
		if err != nil {
			return err
		}
		var fields map[string]json.RawMessage
		var lesson learn.LessonIdentity
		if json.Unmarshal(raw, &fields) != nil || json.Unmarshal(raw, &lesson) != nil || len(fields) != 7 {
			return errors.New("invalid lesson identity JSON")
		}
		for _, key := range []string{"id", "slug", "kind", "event", "category", "number", "position"} {
			if _, ok := fields[key]; !ok {
				return errors.New("missing lesson identity field")
			}
		}
		err = p.Create(ctx, lesson)
		return commandError(err)
	case len(args) == 4 && args[0] == "publish":
		revision, err := strconv.Atoi(args[2])
		if err != nil {
			return errors.New("invalid revision")
		}
		reviewedAt, err := time.Parse(time.RFC3339, args[3])
		if err != nil {
			return errors.New("invalid review date")
		}
		raw, err := readJSON(input)
		if err != nil {
			return err
		}
		return commandError(p.Publish(ctx, args[1], revision, raw, reviewedAt, time.Now().UTC()))
	case len(args) == 3 && args[0] == "withdraw":
		revision, err := strconv.Atoi(args[2])
		if err != nil {
			return errors.New("invalid revision")
		}
		return commandError(p.Withdraw(ctx, args[1], revision, time.Now().UTC()))
	case len(args) == 1 && args[0] == "create-path":
		raw, err := readJSON(input)
		if err != nil {
			return err
		}
		var fields map[string]json.RawMessage
		var path learn.PathIdentity
		if json.Unmarshal(raw, &fields) != nil || json.Unmarshal(raw, &path) != nil || len(fields) != 3 {
			return errors.New("invalid path identity JSON")
		}
		return commandError(p.CreatePath(ctx, path))
	case len(args) == 3 && args[0] == "publish-path":
		revision, err := strconv.Atoi(args[2])
		if err != nil {
			return errors.New("invalid revision")
		}
		raw, err := readJSON(input)
		if err != nil {
			return err
		}
		return commandError(p.PublishPath(ctx, args[1], revision, raw, time.Now().UTC()))
	default:
		return errors.New(usage)
	}
}

func readJSON(input io.Reader) ([]byte, error) {
	const maxBytes = 1 << 20
	raw, err := io.ReadAll(io.LimitReader(input, maxBytes+1))
	if err != nil || len(raw) > maxBytes {
		return nil, errors.New("could not read catalog JSON within the size limit")
	}
	return raw, nil
}

func commandError(err error) error {
	if err == nil {
		return nil
	}
	var connect *pgconn.ConnectError
	if errors.As(err, &connect) || database.IsUnavailable(err) {
		return errors.New("catalog database unavailable")
	}
	return err
}
