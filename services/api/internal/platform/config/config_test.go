package config

import (
	"strings"
	"testing"
	"time"
)

func env(values map[string]string) func(string) string {
	return func(k string) string { return values[k] }
}

func TestLoadDefaults(t *testing.T) {
	cfg, err := Load(env(map[string]string{EnvDatabaseURL: "postgres://localhost/x"}))
	if err != nil {
		t.Fatalf("Load: %v", err)
	}
	if cfg.Addr != "127.0.0.1:3002" {
		t.Errorf("Addr = %q, want loopback port 3002", cfg.Addr)
	}
	if cfg.ShutdownTimeout != 15*time.Second || cfg.ReadyTimeout != 2*time.Second || cfg.RequestTimeout != 5*time.Second {
		t.Errorf("unexpected timeouts: %+v", cfg)
	}
	if cfg.DatabaseMaxConns != 10 || cfg.LogLevel != "info" {
		t.Errorf("unexpected defaults: %+v", cfg)
	}
}

func TestLoadRequiresDatabaseURL(t *testing.T) {
	_, err := Load(env(nil))
	if err == nil || !strings.Contains(err.Error(), EnvDatabaseURL) {
		t.Fatalf("Load error = %v, want missing %s", err, EnvDatabaseURL)
	}
}

func TestLoadIgnoresNestVariables(t *testing.T) {
	_, err := Load(env(map[string]string{"DATABASE_URL": "postgres://localhost/nest", "PORT": "3001"}))
	if err == nil {
		t.Fatal("Load accepted the Nest DATABASE_URL; the Go service must use its own variable")
	}
}

func TestLoadRejectsInvalidValues(t *testing.T) {
	_, err := Load(env(map[string]string{
		EnvDatabaseURL:      "postgres://localhost/x",
		EnvShutdownTimeout:  "soon",
		EnvReadyTimeout:     "-1s",
		EnvDatabaseMaxConns: "0",
		EnvLogLevel:         "verbose",
	}))
	if err == nil {
		t.Fatal("Load accepted invalid values")
	}
	for _, name := range []string{EnvShutdownTimeout, EnvReadyTimeout, EnvDatabaseMaxConns, EnvLogLevel} {
		if !strings.Contains(err.Error(), name) {
			t.Errorf("error %q does not mention %s", err, name)
		}
	}
}

func TestLoadOverrides(t *testing.T) {
	cfg, err := Load(env(map[string]string{
		EnvDatabaseURL:     "postgres://localhost/x",
		EnvAddr:            "0.0.0.0:4000",
		EnvShutdownTimeout: "30s",
	}))
	if err != nil {
		t.Fatalf("Load: %v", err)
	}
	if cfg.Addr != "0.0.0.0:4000" || cfg.ShutdownTimeout != 30*time.Second {
		t.Errorf("overrides not applied: %+v", cfg)
	}
}

func TestLoadAuthSettings(t *testing.T) {
	cfg, err := Load(env(map[string]string{
		EnvDatabaseURL:     "postgres://localhost/x",
		EnvPublicOrigin:    "http://localhost:3000",
		EnvAuthSecret:      "v1:" + strings.Repeat("A", 44),
		EnvGrantSigningKey: "k1:AAAA",
		EnvGrantVerifyKeys: "k0:AAAA, k-1:BBBB",
	}))
	if err != nil {
		t.Fatalf("Load: %v", err)
	}
	if cfg.PublicOrigin != "http://localhost:3000" || cfg.AuthSecret == nil || cfg.AuthSecret.Version != "v1" || len(cfg.AuthSecret.Key) != 33 {
		t.Fatalf("auth settings = %+v", cfg)
	}
	if cfg.GrantSigningKey == nil || cfg.GrantSigningKey.KeyID != "k1" || len(cfg.GrantVerifyKeys) != 2 {
		t.Fatalf("grant keys = %+v", cfg)
	}
}

func TestAuthSettingsDefaultClosed(t *testing.T) {
	cfg, err := Load(env(map[string]string{EnvDatabaseURL: "postgres://localhost/x"}))
	if err != nil {
		t.Fatal(err)
	}
	if cfg.PublicOrigin != "" || cfg.AuthSecret != nil || cfg.GrantSigningKey != nil {
		t.Fatalf("auth must default closed: %+v", cfg)
	}
}

func TestLoadRejectsWeakAuthSettingsWithoutEchoingThem(t *testing.T) {
	secret := "v1:" + strings.Repeat("Q", 20) // 15 bytes
	_, err := Load(env(map[string]string{
		EnvDatabaseURL:     "postgres://localhost/x",
		EnvPublicOrigin:    "http://localhost:3000/path",
		EnvAuthSecret:      secret,
		EnvGrantSigningKey: "no-separator",
	}))
	if err == nil {
		t.Fatal("weak settings accepted")
	}
	for _, name := range []string{EnvPublicOrigin, EnvAuthSecret, EnvGrantSigningKey} {
		if !strings.Contains(err.Error(), name) {
			t.Errorf("error does not mention %s", name)
		}
	}
	if strings.Contains(err.Error(), strings.Repeat("Q", 20)) {
		t.Fatal("error echoes the secret")
	}
}
