package identity_test

import (
	"testing"

	"github.com/RenzoGT/cubecore/services/api/internal/identity"
)

func TestNormalizeHandle(t *testing.T) {
	for in, want := range map[string]string{
		"Ada_Cubes": "ada_cubes", "ada": "ada", "A1_": "a1_", "abcdefghijklmnopqrst": "abcdefghijklmnopqrst",
	} {
		if got, ok := identity.NormalizeHandle(in); !ok || got != want {
			t.Errorf("%q -> %q %v, want %q", in, got, ok, want)
		}
	}
	for _, in := range []string{"", "ab", "abcdefghijklmnopqrstu", "ada cubes", "adá", "ａｄａ", "ada-c", "Admin", "ME", "support"} {
		if got, ok := identity.NormalizeHandle(in); ok {
			t.Errorf("%q accepted as %q", in, got)
		}
	}
}

func TestCleanDisplayName(t *testing.T) {
	if got, ok := identity.CleanDisplayName("  Ada Cuber  "); !ok || got != "Ada Cuber" {
		t.Fatalf("got %q %v", got, ok)
	}
	for _, in := range []string{"", "   ", "a\nb", "x\u2028y", string(make([]rune, 51))} {
		if _, ok := identity.CleanDisplayName(in); ok {
			t.Errorf("%q accepted", in)
		}
	}
}

func TestNormalizeEmail(t *testing.T) {
	if got, ok := identity.NormalizeEmail(" Ada@Example.TEST "); !ok || got != "ada@example.test" {
		t.Fatalf("got %q %v", got, ok)
	}
	for _, in := range []string{"", "ada", "Ada <ada@example.test>", "a@b@c"} {
		if _, ok := identity.NormalizeEmail(in); ok {
			t.Errorf("%q accepted", in)
		}
	}
}

func TestSafeReturnTo(t *testing.T) {
	for in, want := range map[string]string{
		"/":                             "/",
		"/u/ada?tab=stats#top":          "/u/ada?tab=stats#top",
		"/p/1?next=https://x":           "/p/1?next=https://x",
		"":                              "/",
		"u/ada":                         "/",
		"//evil.test":                   "/",
		"/\\evil.test":                  "/",
		"/a\\b":                         "/",
		"https://evil.test":             "/",
		"javascript:alert(1)":           "/",
		"/x:y":                          "/",
		"/a\tb":                         "/",
		"/" + string(make([]byte, 600)): "/",
	} {
		if got := identity.SafeReturnTo(in); got != want {
			t.Errorf("%q -> %q, want %q", in, got, want)
		}
	}
}
