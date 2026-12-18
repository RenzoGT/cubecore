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
