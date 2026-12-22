package federatedtrial

import (
	"bytes"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"

	"github.com/RenzoGT/cubecore/services/api/internal/identity"
)

const origin = "https://cubecore.test"

// client is a browser that applies the SameSite=Lax rule: cookies are left
// out of a cross-site POST and sent with a top-level GET.
type client struct {
	*env
	h       http.Handler
	cookies map[string]string
	raw     []string
}

func newClient(t *testing.T) *client {
	e := newEnv(t)
	return &client{env: e, h: NewHandler(e.svc, origin), cookies: map[string]string{}}
}

func (c *client) send(r *http.Request, crossSite bool) *httptest.ResponseRecorder {
	if !crossSite || r.Method == http.MethodGet {
		for k, v := range c.cookies {
			r.AddCookie(&http.Cookie{Name: k, Value: v})
		}
	}
	w := httptest.NewRecorder()
	c.h.ServeHTTP(w, r)
	for _, k := range w.Result().Cookies() {
		if k.MaxAge < 0 {
			delete(c.cookies, k.Name)
		} else {
			c.cookies[k.Name] = k.Value
		}
	}
	c.raw = append(c.raw, w.Header().Values("Set-Cookie")...)
	return w
}

func (c *client) post(path string, body any) *httptest.ResponseRecorder {
	b, _ := json.Marshal(body)
	r := httptest.NewRequest(http.MethodPost, origin+path, bytes.NewReader(b))
	r.Header.Set("Content-Type", "application/json")
	r.Header.Set("Origin", origin)
	r.Header.Set("X-CubeCore-CSRF", "1")
	return c.send(r, false)
}

func (c *client) redirect(provider string, purpose Purpose) string {
	c.Helper()
	w := c.post("/auth/federated/start", map[string]any{"provider": provider, "purpose": purpose, "returnTo": "https://evil.test/"})
	var out struct{ Data struct{ RedirectURL string } }
	if w.Code != 200 || json.Unmarshal(w.Body.Bytes(), &out) != nil {
		c.Fatalf("start: %d %s", w.Code, w.Body)
	}
	return out.Data.RedirectURL
}

// answer delivers the provider's response the way each provider does and
// follows the same-origin redirect to finish.
func (c *client) answer(cb Callback) *httptest.ResponseRecorder {
	c.Helper()
	v := url.Values{"state": {cb.State}, "code": {cb.Code}}
	path := origin + "/auth/federated/" + cb.Provider + "/callback"
	var r *http.Request
	if cb.Provider == ProviderApple {
		v.Set("user", cb.UserJSON)
		r = httptest.NewRequest(http.MethodPost, path, strings.NewReader(v.Encode()))
		r.Header.Set("Content-Type", "application/x-www-form-urlencoded")
		r.Header.Set("Origin", "https://apple.test")
	} else {
		v.Set("iss", cb.Issuer)
		r = httptest.NewRequest(http.MethodGet, path+"?"+v.Encode(), nil)
	}
	before := len(c.raw)
	w := c.send(r, true)
	if w.Code != http.StatusSeeOther || w.Header().Get("Location") != "/auth/federated/finish" || len(c.raw) != before {
		c.Fatalf("callback: %d %v", w.Code, w.Header())
	}
	return c.send(httptest.NewRequest(http.MethodGet, origin+"/auth/federated/finish", nil), true)
}

func TestHTTPFlow(t *testing.T) {
	for _, provider := range []string{google, apple} {
		t.Run(provider, func(t *testing.T) {
			c := newClient(t)
			who := map[string]person{google: ada, apple: adaApple}[provider]
			cb := c.provider(provider).approve(c.redirect(provider, PurposeSignIn), who)
			cb.UserJSON = `{"name":{"firstName":"Ada","lastName":"Cuber"}}`
			w := c.answer(cb)
			if w.Header().Get("Location") != "/login?auth=CHOOSE_HANDLE" {
				t.Fatalf("finish: %d %v", w.Code, w.Header())
			}
			if w = c.post("/auth/federated/pending", struct{}{}); !strings.Contains(w.Body.String(), `"suggestedDisplayName":"Ada Cuber"`) {
				t.Fatalf("pending: %s", w.Body)
			}
			w = c.post("/auth/federated/signup", map[string]any{"handle": "ada", "displayName": "Ada", "ageConfirmed": true})
			if w.Code != 200 || !strings.Contains(w.Body.String(), `"returnTo":"/"`) {
				t.Fatalf("signup: %d %s", w.Code, w.Body) // the foreign returnTo was dropped
			}
			for _, name := range []string{cookieAccess, cookieRefresh} {
				if strings.Contains(w.Body.String(), c.cookies[name]) {
					t.Fatal("a session secret reached the body")
				}
			}
			for _, raw := range c.raw {
				for _, attr := range []string{"__Host-", "Path=/", "HttpOnly", "Secure", "SameSite=Lax"} {
					if !strings.Contains(raw, attr) {
						t.Fatalf("cookie %q lacks %s", raw, attr)
					}
				}
			}
			if _, left := c.cookies[cookieFederated]; left {
				t.Fatal("transaction cookie survives sign-in")
			}

			// Returning: straight to the destination, no onboarding.
			clear(c.cookies)
			w = c.answer(c.provider(provider).approve(c.redirect(provider, PurposeSignIn), who))
			if w.Header().Get("Location") != "/" || c.cookies[cookieAccess] == "" {
				t.Fatalf("returning: %v", w.Header())
			}
		})
	}
}

// The transaction cookie is absent on Apple's POST. Handling the sign-in
// there would either fail for everybody or run without a browser binding.
func TestHTTPForeignBrowserCannotFinish(t *testing.T) {
	c := newClient(t)
	cb := c.apple.approve(c.redirect(apple, PurposeSignIn), adaApple)
	mine := c.cookies
	c.cookies = map[string]string{}
	if w := c.answer(cb); w.Header().Get("Location") != "/login?auth=LOGIN_EXPIRED" {
		t.Fatalf("foreign browser: %v", w.Header())
	}
	c.cookies = mine
	w := c.send(httptest.NewRequest(http.MethodGet, origin+"/auth/federated/finish", nil), false)
	if w.Header().Get("Location") != "/login?auth=CHOOSE_HANDLE" {
		t.Fatalf("owner: %v", w.Header())
	}
}

func TestHTTPGuards(t *testing.T) {
	c := newClient(t)
	for _, path := range []string{"start", "pending", "signup", "unlink"} {
		for _, breakIt := range []func(*http.Request){
			func(r *http.Request) { r.Header.Set("Origin", "https://evil.test") },
			func(r *http.Request) { r.Header.Del("X-CubeCore-CSRF") },
			func(r *http.Request) { r.Header.Set("Content-Type", "text/plain") },
		} {
			r := httptest.NewRequest(http.MethodPost, origin+"/auth/federated/"+path, strings.NewReader("{}"))
			r.Header.Set("Content-Type", "application/json")
			r.Header.Set("Origin", origin)
			r.Header.Set("X-CubeCore-CSRF", "1")
			breakIt(r)
			if w := c.send(r, false); w.Code != 403 || !strings.Contains(w.Body.String(), `"CSRF"`) {
				t.Fatalf("%s: %d %s", path, w.Code, w.Body)
			}
		}
	}
	if w := c.post("/auth/federated/start", map[string]any{"provider": google, "purpose": PurposeLink}); w.Code != 401 {
		t.Fatalf("anonymous link: %d", w.Code)
	}
	for body, want := range map[string]int{"forged": 400, "signed:[]": 202} {
		r := httptest.NewRequest(http.MethodPost, origin+"/auth/federated/apple/events", strings.NewReader(body))
		if w := c.send(r, true); w.Code != want {
			t.Fatalf("events %q: %d", body, w.Code)
		}
	}
}

// Provider codes, states and addresses never travel onwards from us.
func TestHTTPLeaksNothing(t *testing.T) {
	c := newClient(t)
	c.passwordMember("owner", ada.email)
	cb := c.google.approve(c.redirect(google, PurposeSignIn), ada)
	w := c.answer(cb)
	if w.Header().Get("Location") != "/login?auth=ACCOUNT_EXISTS" {
		t.Fatalf("%v", w.Header())
	}
	body, _ := io.ReadAll(w.Body)
	for _, secret := range []string{cb.Code, cb.State, ada.email, "owner", identity.ProviderPassword} {
		if strings.Contains(string(body)+w.Header().Get("Location"), secret) {
			t.Fatalf("leaked %q", secret)
		}
	}
	if w.Header().Get("Cache-Control") != "no-store" || w.Header().Get("Referrer-Policy") != "no-referrer" {
		t.Fatalf("headers %v", w.Header())
	}
}
