package oidc

import (
	"context"
	"encoding/json"
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"os/signal"
	"strings"
	"sync"
	"syscall"
	"testing"
	"time"

	trial "github.com/RenzoGT/cubecore/services/api/internal/federatedtrial"
	"github.com/RenzoGT/cubecore/services/api/internal/identity"
)

// stack is the trial handler with both adapters and signed synthetic tokens.
type stack struct {
	google, apple *idp
	mu            sync.Mutex
	seen          []string // "METHOD path cookie-present"
}

// newStack serves the trial on ln. The providers listen on 127.0.0.1, which
// is a different site from localhost, as a real provider would be.
func newStack(t *testing.T, ln net.Listener, origin string) *stack {
	s := &stack{google: startIDP(t, newGoogleIDP("https://google.test", time.Now)), apple: startIDP(t, newAppleIDP("https://apple.test", time.Now))}
	s.google.tamper = func(c map[string]any) { c["auth_time"] = time.Now().Unix() }
	svc := trial.New(trial.Config{Providers: map[string]trial.Provider{
		identity.ProviderGoogle: googleFor(s.google, origin+"/auth/federated/google/callback"),
		trial.ProviderApple:     appleFor(s.apple, origin+"/auth/federated/apple/callback"),
	}})
	mux := http.NewServeMux()
	mux.Handle("/auth/federated/", trial.NewHandler(svc, origin))
	mux.HandleFunc("GET /trial/state", func(w http.ResponseWriter, r *http.Request) {
		member := ""
		if c, err := r.Cookie("__Host-cubecore_access"); err == nil {
			if id, err := svc.Authenticate(c.Value); err == nil {
				member = id.String()
			}
		}
		s.mu.Lock()
		defer s.mu.Unlock()
		_ = json.NewEncoder(w).Encode(map[string]any{"member": member, "seen": s.seen})
	})
	mux.HandleFunc("POST /trial/logout", func(w http.ResponseWriter, r *http.Request) {
		var b trial.Browser
		if c, err := r.Cookie("__Host-cubecore_access"); err == nil {
			b.Access = c.Value
		}
		svc.Logout(b)
	})
	mux.HandleFunc("/", func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		_, _ = io.WriteString(w, controlPage)
	})
	srv := &httptest.Server{Listener: ln, Config: &http.Server{Handler: http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if strings.HasPrefix(r.URL.Path, "/auth/") {
			state := "without"
			if _, err := r.Cookie("__Host-cubecore_federated"); err == nil {
				state = "with"
			}
			s.mu.Lock()
			s.seen = append(s.seen, r.Method+" "+r.URL.Path+" "+state)
			s.mu.Unlock()
		}
		mux.ServeHTTP(w, r)
	})}}
	srv.Start()
	t.Cleanup(srv.Close)
	return s
}

const controlPage = `<!doctype html><html lang="en"><meta charset="utf-8"><title>AUTH-FED trial controls</title>
<h1>AUTH-FED trial controls</h1><p>Test page with synthetic providers. Not a product screen.</p>
<p id="result"></p><p id="session"></p>
<button data-p="google" data-u="SIGN_IN">Google sign-in</button> <button data-p="apple" data-u="SIGN_IN">Apple sign-in</button>
<button data-p="google" data-u="REAUTH">Reauthenticate with Google</button> <button data-p="apple" data-u="LINK">Link Apple</button>
<button id="logout">Sign out</button>
<form id="onboard" hidden><input name="displayName" aria-label="Display name"><input name="handle" aria-label="Handle">
<label><input type="checkbox" name="age"> I meet the minimum age</label><button>Create account</button></form>
<script>
const post = async (path, body) => { const r = await fetch(path, {method: "POST", headers: {"Content-Type": "application/json", "X-CubeCore-CSRF": "1"}, body: JSON.stringify(body)}); return r.json() }
const show = (id, text) => document.getElementById(id).textContent = text
const reason = r => r.errors ? (r.errors[0].extensions.reason || r.errors[0].extensions.code) : ""
const session = async () => show("session", "Member: " + ((await (await fetch("/trial/state")).json()).member || "none"))
for (const b of document.querySelectorAll("[data-p]")) b.addEventListener("click", async () => {
  const r = await post("/auth/federated/start", {provider: b.dataset.p, purpose: b.dataset.u, returnTo: "/done?" + b.dataset.u})
  if (r.data) location.assign(r.data.redirectUrl); else show("result", reason(r))
})
document.getElementById("logout").addEventListener("click", async () => { await fetch("/trial/logout", {method: "POST"}); location.assign("/") })
const auth = new URLSearchParams(location.search).get("auth"); show("result", auth || location.pathname + location.search)
const form = document.getElementById("onboard")
if (auth === "CHOOSE_HANDLE") post("/auth/federated/pending", {}).then(r => { form.displayName.value = r.data.suggestedDisplayName; form.hidden = false })
form.addEventListener("submit", async e => { e.preventDefault()
  const r = await post("/auth/federated/signup", {displayName: form.displayName.value, handle: form.handle.value, ageConfirmed: form.age.checked})
  if (r.data) location.assign(r.data.returnTo); else show("result", reason(r)) })
session()
</script></html>`

// TestLocalBrowserServer serves the trial for a person or probe.mjs. It never
// starts unless CUBECORE_FEDERATED_TRIAL_PORT is set, and only on loopback.
func TestLocalBrowserServer(t *testing.T) {
	port := os.Getenv("CUBECORE_FEDERATED_TRIAL_PORT")
	if port == "" {
		t.Skip("set CUBECORE_FEDERATED_TRIAL_PORT to serve the trial on localhost")
	}
	ln, err := net.Listen("tcp", "127.0.0.1:"+port)
	if err != nil {
		t.Fatal(err)
	}
	newStack(t, ln, "http://localhost:"+port)
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	t.Logf("open http://localhost:%s (Ctrl-C stops)", port)
	<-ctx.Done()
}

// TestSignedRoundTrip covers the same wiring in ordinary test runs: signed
// tokens, HTTP code exchange, handler and cookies, without a browser.
func TestSignedRoundTrip(t *testing.T) {
	ln := must(net.Listen("tcp", "127.0.0.1:0"))
	origin := "http://" + ln.Addr().String()
	s := newStack(t, ln, origin)
	for provider, i := range map[string]*idp{"google": s.google, "apple": s.apple} {
		cookies := map[string]string{}
		do := func(method, path, ctype, body string) (*http.Response, string) {
			r := must(http.NewRequest(method, origin+path, strings.NewReader(body)))
			r.Header.Set("Content-Type", ctype)
			r.Header.Set("Origin", origin)
			r.Header.Set("X-CubeCore-CSRF", "1")
			for k, v := range cookies {
				r.AddCookie(&http.Cookie{Name: k, Value: v})
			}
			res := must((&http.Client{CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}).Do(r))
			defer res.Body.Close()
			for _, c := range res.Cookies() {
				cookies[c.Name] = c.Value
			}
			return res, string(must(io.ReadAll(res.Body)))
		}
		trip := func() string {
			_, body := do("POST", "/auth/federated/start", "application/json", `{"provider":"`+provider+`","purpose":"SIGN_IN","returnTo":"/home"}`)
			var out struct{ Data struct{ RedirectURL string } }
			if json.Unmarshal([]byte(body), &out) != nil || out.Data.RedirectURL == "" {
				t.Fatal(body)
			}
			answer := i.authorize(must(url.Parse(out.Data.RedirectURL)).Query(), true)
			if provider == "apple" {
				do("POST", "/auth/federated/apple/callback", "application/x-www-form-urlencoded", answer.Encode())
			} else {
				do("GET", "/auth/federated/google/callback?"+answer.Encode(), "", "")
			}
			res, _ := do("GET", "/auth/federated/finish", "", "")
			return res.Header.Get("Location")
		}
		if to := trip(); to != "/login?auth=CHOOSE_HANDLE" {
			t.Fatalf("%s: %s", provider, to)
		}
		if res, body := do("POST", "/auth/federated/signup", "application/json", `{"handle":"ada_`+provider+`","displayName":"Ada","ageConfirmed":true}`); res.StatusCode != 200 {
			t.Fatal(body)
		}
		clear(cookies)
		if to := trip(); to != "/home" {
			t.Fatalf("%s returning: %s", provider, to)
		}
	}
}
