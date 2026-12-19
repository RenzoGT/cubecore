// Package config reads service settings from the environment.
// Every variable is prefixed with CUBECORE_API_ so it cannot collide with the
// Nest starter, which reads PORT and DATABASE_URL from the same root .env.
package config

import (
	"errors"
	"fmt"
	"strconv"
	"time"
)

// Config holds validated settings for the API process.
type Config struct {
	// Addr is the listen address. Loopback by default during coexistence.
	Addr string
	// DatabaseURL points at the database owned by the Go service. Required.
	DatabaseURL string
	// DatabaseMaxConns bounds the pgx pool.
	DatabaseMaxConns int32
	// ReadyTimeout bounds each readiness check.
	ReadyTimeout time.Duration
	// RequestTimeout bounds each GraphQL request.
	RequestTimeout time.Duration
	// ShutdownTimeout bounds the drain after SIGINT or SIGTERM.
	ShutdownTimeout time.Duration
	// LogLevel is debug, info, warn or error.
	LogLevel string
}

// Environment variable names.
const (
	EnvAddr             = "CUBECORE_API_ADDR"
	EnvDatabaseURL      = "CUBECORE_API_DATABASE_URL"
	EnvDatabaseMaxConns = "CUBECORE_API_DATABASE_MAX_CONNS"
	EnvReadyTimeout     = "CUBECORE_API_READY_TIMEOUT"
	EnvRequestTimeout   = "CUBECORE_API_REQUEST_TIMEOUT"
	EnvShutdownTimeout  = "CUBECORE_API_SHUTDOWN_TIMEOUT"
	EnvLogLevel         = "CUBECORE_API_LOG_LEVEL"
)

// Load reads settings through getenv, usually os.Getenv.
func Load(getenv func(string) string) (Config, error) {
	cfg := Config{
		Addr:             valueOr(getenv(EnvAddr), "127.0.0.1:3002"),
		DatabaseURL:      getenv(EnvDatabaseURL),
		DatabaseMaxConns: 10,
		ReadyTimeout:     2 * time.Second,
		RequestTimeout:   5 * time.Second,
		ShutdownTimeout:  15 * time.Second,
		LogLevel:         valueOr(getenv(EnvLogLevel), "info"),
	}
	var errs []error
	if cfg.DatabaseURL == "" {
		errs = append(errs, fmt.Errorf("%s is required", EnvDatabaseURL))
	}
	if v := getenv(EnvDatabaseMaxConns); v != "" {
		n, err := strconv.ParseInt(v, 10, 32)
		if err != nil || n < 1 {
			errs = append(errs, fmt.Errorf("%s must be a positive integer", EnvDatabaseMaxConns))
		}
		cfg.DatabaseMaxConns = int32(n)
	}
	for _, d := range []struct {
		name   string
		target *time.Duration
	}{
		{EnvReadyTimeout, &cfg.ReadyTimeout},
		{EnvRequestTimeout, &cfg.RequestTimeout},
		{EnvShutdownTimeout, &cfg.ShutdownTimeout},
	} {
		if v := getenv(d.name); v != "" {
			parsed, err := time.ParseDuration(v)
			if err != nil || parsed <= 0 {
				errs = append(errs, fmt.Errorf("%s must be a positive duration such as 5s", d.name))
				continue
			}
			*d.target = parsed
		}
	}
	switch cfg.LogLevel {
	case "debug", "info", "warn", "error":
	default:
		errs = append(errs, fmt.Errorf("%s must be debug, info, warn or error", EnvLogLevel))
	}
	return cfg, errors.Join(errs...)
}

func valueOr(v, fallback string) string {
	if v == "" {
		return fallback
	}
	return v
}
