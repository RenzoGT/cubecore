package httpapi

import (
	"net"
	"net/http"
	"time"

	"github.com/RenzoGT/cubecore/services/api/internal/identity"
)

// Cookie names. The __Host- prefix makes browsers require Secure, Path=/
// and no Domain, so the cookies stay host-only.
const (
	AccessCookie  = "__Host-cubecore_access"
	RefreshCookie = "__Host-cubecore_refresh"
	LoginCookie   = "__Host-cubecore_login"
	cookiePrefix  = "__Host-cubecore_"
)

// CSRFHeader must accompany every unsafe request.
const CSRFHeader = "X-CubeCore-CSRF"

// SessionAuthenticator resolves the access cookie. The Authorization header
// and every other credential are ignored, so a provider token or an offline
// grant can never authenticate a request.
type SessionAuthenticator struct {
	Sessions *identity.AuthService
}

// Authenticate implements Authenticator.
func (a SessionAuthenticator) Authenticate(r *http.Request) (identity.Principal, bool, error) {
	c, err := r.Cookie(AccessCookie)
	if err != nil || c.Value == "" {
		return identity.Principal{}, false, nil
	}
	p, err := a.Sessions.Authenticate(r.Context(), c.Value)
	if err != nil {
		return identity.Principal{}, false, err
	}
	return p, true, nil
}

func setCookie(w http.ResponseWriter, name, value string, expires time.Time, now time.Time) {
	maxAge := int(expires.Sub(now).Seconds())
	if maxAge < 1 {
		maxAge = 1
	}
	http.SetCookie(w, &http.Cookie{
		Name: name, Value: value, Path: "/", MaxAge: maxAge,
		Secure: true, HttpOnly: true, SameSite: http.SameSiteLaxMode,
	})
}

func clearCookie(w http.ResponseWriter, name string) {
	http.SetCookie(w, &http.Cookie{
		Name: name, Value: "", Path: "/", MaxAge: -1,
		Secure: true, HttpOnly: true, SameSite: http.SameSiteLaxMode,
	})
}

func setSession(w http.ResponseWriter, s *identity.IssuedSession, now time.Time) {
	setCookie(w, AccessCookie, s.AccessSecret, s.AccessExpiresAt, now)
	setCookie(w, RefreshCookie, s.RefreshSecret, s.RefreshExpiresAt, now)
}

func clearSession(w http.ResponseWriter) {
	clearCookie(w, AccessCookie)
	clearCookie(w, RefreshCookie)
}

func cookieValue(r *http.Request, name string) string {
	if c, err := r.Cookie(name); err == nil {
		return c.Value
	}
	return ""
}

func hasSessionCookie(r *http.Request) bool {
	for _, c := range r.Cookies() {
		if len(c.Name) >= len(cookiePrefix) && c.Name[:len(cookiePrefix)] == cookiePrefix {
			return true
		}
	}
	return false
}

// checkCSRF enforces the same-origin rules for unsafe requests: an exact
// Origin match (or Sec-Fetch-Site same-origin when Origin is absent), the
// custom header and a JSON content type.
func checkCSRF(r *http.Request, allowedOrigin string) bool {
	if allowedOrigin == "" {
		return false
	}
	if origin := r.Header.Get("Origin"); origin != "" {
		if origin != allowedOrigin {
			return false
		}
	} else if r.Header.Get("Sec-Fetch-Site") != "same-origin" {
		return false
	}
	if r.Header.Get(CSRFHeader) != "1" {
		return false
	}
	ct := r.Header.Get("Content-Type")
	return ct == "application/json" || (len(ct) > 17 && ct[:17] == "application/json;")
}

// clientAddress is the TCP peer. Forwarded headers are not trusted until a
// trusted proxy is configured.
func clientAddress(r *http.Request) string {
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return r.RemoteAddr
	}
	return host
}
