// Package config reads service settings from the environment.
// Every variable is prefixed with CUBECORE_API_ so it cannot collide with the
// Nest starter, which reads PORT and DATABASE_URL from the same root .env.
package config

import (
	"encoding/base64"
	"errors"
	"fmt"
	"net/url"
	"regexp"
	"strconv"
	"strings"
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
	// PublicOrigin is the exact browser origin allowed to make unsafe
	// requests. Empty rejects every unsafe auth request.
	PublicOrigin string
	// AuthSecret keys challenge MACs, throttle digests and cursors. Nil keeps
	// sign-in closed.
	AuthSecret *Secret
	// GrantSigningKey signs offline grants. Nil keeps enrollment closed.
	GrantSigningKey *KeyMaterial
	// GrantVerifyKeys are previous public keys still trusted on devices.
	GrantVerifyKeys []KeyMaterial
}

// Secret is a versioned symmetric secret.
type Secret struct {
	Version string
	Key     []byte
}

// KeyMaterial is a key ID with DER bytes: PKCS#8 for private keys, SPKI for
// public keys. Parsing into crypto types happens in the identity module.
type KeyMaterial struct {
	KeyID string
	DER   []byte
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
	EnvPublicOrigin     = "CUBECORE_API_PUBLIC_ORIGIN"
	EnvAuthSecret       = "CUBECORE_API_AUTH_SECRET"
	EnvGrantSigningKey  = "CUBECORE_API_GRANT_SIGNING_KEY"
	EnvGrantVerifyKeys  = "CUBECORE_API_GRANT_VERIFY_KEYS"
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
	if v := getenv(EnvPublicOrigin); v != "" {
		u, err := url.Parse(v)
		if err != nil || (u.Scheme != "https" && u.Scheme != "http") || u.Host == "" || u.Path != "" || u.RawQuery != "" || u.User != nil || u.String() != v {
			errs = append(errs, fmt.Errorf("%s must be an origin such as http://localhost:3000", EnvPublicOrigin))
		} else {
			cfg.PublicOrigin = v
		}
	}
	if v := getenv(EnvAuthSecret); v != "" {
		version, encoded, ok := strings.Cut(v, ":")
		key, err := base64.StdEncoding.DecodeString(encoded)
		if !ok || !keyIDPattern.MatchString(version) || err != nil || len(key) < 32 {
			errs = append(errs, fmt.Errorf("%s must be <version>:<base64 of at least 32 bytes>", EnvAuthSecret))
		} else {
			cfg.AuthSecret = &Secret{Version: version, Key: key}
		}
	}
	if v := getenv(EnvGrantSigningKey); v != "" {
		k, err := parseKey(v)
		if err != nil {
			errs = append(errs, fmt.Errorf("%s must be <kid>:<base64 PKCS#8>", EnvGrantSigningKey))
		} else {
			cfg.GrantSigningKey = &k
		}
	}
	if v := getenv(EnvGrantVerifyKeys); v != "" {
		for _, item := range strings.Split(v, ",") {
			k, err := parseKey(strings.TrimSpace(item))
			if err != nil {
				errs = append(errs, fmt.Errorf("%s must be a comma-separated list of <kid>:<base64 SPKI>", EnvGrantVerifyKeys))
				break
			}
			cfg.GrantVerifyKeys = append(cfg.GrantVerifyKeys, k)
		}
	}
	switch cfg.LogLevel {
	case "debug", "info", "warn", "error":
	default:
		errs = append(errs, fmt.Errorf("%s must be debug, info, warn or error", EnvLogLevel))
	}
	return cfg, errors.Join(errs...)
}

var keyIDPattern = regexp.MustCompile(`^[A-Za-z0-9._-]{1,64}$`)

func parseKey(v string) (KeyMaterial, error) {
	kid, encoded, ok := strings.Cut(v, ":")
	der, err := base64.StdEncoding.DecodeString(encoded)
	if !ok || !keyIDPattern.MatchString(kid) || err != nil || len(der) == 0 {
		return KeyMaterial{}, errors.New("invalid key")
	}
	return KeyMaterial{KeyID: kid, DER: der}, nil
}

func valueOr(v, fallback string) string {
	if v == "" {
		return fallback
	}
	return v
}
