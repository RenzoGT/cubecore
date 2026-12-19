package identity

import (
	"net/mail"
	"regexp"
	"strings"
	"unicode"
	"unicode/utf8"
)

var handlePattern = regexp.MustCompile(`^[A-Za-z0-9_]{3,20}$`)

// reservedHandles cannot be claimed. Compared after normalization.
var reservedHandles = map[string]bool{
	"admin": true, "administrator": true, "api": true, "auth": true, "cubecore": true,
	"help": true, "me": true, "moderator": true, "official": true, "root": true,
	"settings": true, "staff": true, "support": true, "system": true, "wca": true,
}

// NormalizeHandle validates a requested handle and returns its normalized
// form: the ASCII lowercase. Only letters, digits and underscore are
// accepted, which avoids Unicode confusables in the first release.
func NormalizeHandle(handle string) (string, bool) {
	if !handlePattern.MatchString(handle) {
		return "", false
	}
	n := strings.ToLower(handle)
	if reservedHandles[n] {
		return "", false
	}
	return n, true
}

// CleanDisplayName trims and validates a display name.
func CleanDisplayName(name string) (string, bool) {
	name = strings.TrimSpace(name)
	if name == "" || !utf8.ValidString(name) || utf8.RuneCountInString(name) > 50 {
		return "", false
	}
	for _, r := range name {
		if unicode.IsControl(r) || r == '\u2028' || r == '\u2029' {
			return "", false
		}
	}
	return name, true
}

// NormalizeEmail returns the lowercase address or false when it is not a
// plain address.
func NormalizeEmail(email string) (string, bool) {
	email = strings.ToLower(strings.TrimSpace(email))
	if email == "" || len(email) > 254 {
		return "", false
	}
	addr, err := mail.ParseAddress(email)
	if err != nil || addr.Address != email || addr.Name != "" {
		return "", false
	}
	return email, true
}

// SafeReturnTo reduces a requested destination to a local path. Anything
// that could leave the origin becomes "/" (PROFILE-06, AUTH-06).
func SafeReturnTo(p string) string {
	if p == "" || len(p) > 512 || p[0] != '/' {
		return "/"
	}
	if strings.HasPrefix(p, "//") || strings.HasPrefix(p, "/\\") {
		return "/"
	}
	for _, r := range p {
		if r < 0x20 || r == 0x7f || r == '\\' {
			return "/"
		}
	}
	if strings.Contains(strings.SplitN(p, "?", 2)[0], ":") {
		return "/"
	}
	return p
}
