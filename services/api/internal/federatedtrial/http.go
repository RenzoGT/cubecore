package federatedtrial

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/RenzoGT/cubecore/services/api/internal/identity"
	"github.com/RenzoGT/cubecore/services/api/internal/platform/apperror"
)

// Cookie names. The session cookies are the BE2 ones. The transaction cookie
// is separate from __Host-cubecore_login, so a federated attempt never
// disturbs a password attempt waiting for its code.
const (
	cookieAccess    = "__Host-cubecore_access"
	cookieRefresh   = "__Host-cubecore_refresh"
	cookieFederated = "__Host-cubecore_federated"
)

// Handler exposes the proposed routes for tests. It is never mounted by
// cmd/api.
type Handler struct {
	svc    *Service
	origin string
}

// NewHandler serves the trial routes for one exact browser origin.
func NewHandler(svc *Service, origin string) http.Handler {
	h := &Handler{svc: svc, origin: origin}
	mux := http.NewServeMux()
	mux.HandleFunc("POST /auth/federated/start", h.guarded(h.start))
	mux.HandleFunc("GET /auth/federated/{provider}/callback", h.callback)
	mux.HandleFunc("POST /auth/federated/{provider}/callback", h.callback)
	mux.HandleFunc("GET /auth/federated/finish", h.finish)
	mux.HandleFunc("POST /auth/federated/pending", h.guarded(h.pending))
	mux.HandleFunc("POST /auth/federated/signup", h.guarded(h.signup))
	mux.HandleFunc("POST /auth/federated/unlink", h.guarded(h.unlink))
	mux.HandleFunc("POST /auth/federated/{provider}/events", h.events)
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("Referrer-Policy", "no-referrer")
		mux.ServeHTTP(w, r)
	})
}

// guarded applies the BE2 origin, header and content type checks.
func (h *Handler) guarded(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		ct, _, _ := strings.Cut(r.Header.Get("Content-Type"), ";")
		if r.Header.Get("Origin") != h.origin || r.Header.Get("X-CubeCore-CSRF") != "1" || ct != "application/json" {
			writeError(w, apperror.WithReason(apperror.Forbidden, "CSRF", "request rejected"))
			return
		}
		next(w, r)
	}
}

func cookie(r *http.Request, name string) string {
	c, err := r.Cookie(name)
	if err != nil {
		return ""
	}
	return c.Value
}

func setCookie(w http.ResponseWriter, name, value string, maxAge time.Duration) {
	c := &http.Cookie{
		Name: name, Value: value, Path: "/", Secure: true, HttpOnly: true,
		SameSite: http.SameSiteLaxMode, MaxAge: int(maxAge / time.Second),
	}
	if value == "" {
		c.MaxAge = -1
	}
	http.SetCookie(w, c)
}

func browserOf(r *http.Request) Browser {
	return Browser{Access: cookie(r, cookieAccess), Refresh: cookie(r, cookieRefresh)}
}

func (h *Handler) start(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Provider string  `json:"provider"`
		Purpose  Purpose `json:"purpose"`
		ReturnTo string  `json:"returnTo"`
	}
	if !decode(w, r, &in) {
		return
	}
	st, err := h.svc.Start(r.Context(), StartInput{
		Provider: in.Provider, Purpose: in.Purpose, ReturnTo: in.ReturnTo, Browser: browserOf(r),
	})
	if err != nil {
		writeError(w, err)
		return
	}
	setCookie(w, cookieFederated, st.Binding, identity.LoginTTL)
	writeData(w, map[string]any{"redirectUrl": st.RedirectURL, "expiresAt": st.ExpiresAt})
}

// callback accepts Google's GET and Apple's cross-site form POST. It cannot
// apply the CSRF rules: state, nonce and the later cookie check replace them.
// It always continues to a same-origin GET, where Lax cookies are present.
func (h *Handler) callback(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, 16<<10)
	values := r.URL.Query()
	if r.Method == http.MethodPost {
		if r.ParseForm() != nil {
			http.Error(w, "bad request", http.StatusBadRequest)
			return
		}
		values = r.PostForm
	}
	// A failed park needs no special answer: finish finds nothing to redeem.
	_ = h.svc.Park(r.Context(), Callback{
		Provider: r.PathValue("provider"), State: values.Get("state"), Code: values.Get("code"),
		Error: values.Get("error"), Issuer: values.Get("iss"), UserJSON: values.Get("user"),
	})
	http.Redirect(w, r, "/auth/federated/finish", http.StatusSeeOther)
}

func (h *Handler) finish(w http.ResponseWriter, r *http.Request) {
	res, err := h.svc.Finish(r.Context(), cookie(r, cookieFederated), browserOf(r))
	if err != nil {
		reason := "UNAVAILABLE"
		var e *apperror.Error
		if errors.As(err, &e) && e.Reason != "" {
			reason = e.Reason
		} else if e != nil {
			reason = string(e.Code)
		}
		redirectLogin(w, r, reason)
		return
	}
	switch res.Step {
	case identity.StepSignedIn:
		h.signedIn(w, res)
		http.Redirect(w, r, res.ReturnTo, http.StatusSeeOther)
	case StepLinked, StepReauthed, StepReauthCode:
		setCookie(w, cookieFederated, "", 0)
		http.Redirect(w, r, res.ReturnTo, http.StatusSeeOther)
	default:
		redirectLogin(w, r, res.Step)
	}
}

// redirectLogin reports only a fixed code, never an address or token.
func redirectLogin(w http.ResponseWriter, r *http.Request, code string) {
	http.Redirect(w, r, "/login?auth="+url.QueryEscape(code), http.StatusSeeOther)
}

func (h *Handler) signedIn(w http.ResponseWriter, res Result) {
	setCookie(w, cookieAccess, res.Session.AccessSecret, identity.AccessTTL)
	setCookie(w, cookieRefresh, res.Session.RefreshSecret, identity.FamilyTTL)
	setCookie(w, cookieFederated, "", 0)
}

func (h *Handler) pending(w http.ResponseWriter, r *http.Request) {
	res, err := h.svc.Pending(cookie(r, cookieFederated))
	if err != nil {
		writeError(w, err)
		return
	}
	writeData(w, map[string]any{"step": res.Step, "suggestedDisplayName": res.SuggestedName})
}

func (h *Handler) signup(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Handle       string `json:"handle"`
		DisplayName  string `json:"displayName"`
		AgeConfirmed bool   `json:"ageConfirmed"`
	}
	if !decode(w, r, &in) {
		return
	}
	res, err := h.svc.CompleteSignup(r.Context(), cookie(r, cookieFederated), browserOf(r), identity.SignupInput(in))
	if err != nil {
		writeError(w, err)
		return
	}
	h.signedIn(w, res)
	writeData(w, map[string]any{"step": res.Step, "returnTo": res.ReturnTo})
}

func (h *Handler) unlink(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Provider string `json:"provider"`
	}
	if !decode(w, r, &in) {
		return
	}
	revoked, err := h.svc.Unlink(r.Context(), browserOf(r), in.Provider)
	if err != nil {
		writeError(w, err)
		return
	}
	writeData(w, map[string]any{"unlinked": true, "providerRevoked": revoked})
}

// events receives server-to-server notifications. The provider signature
// authenticates them, so no cookie or origin rule applies.
func (h *Handler) events(w http.ResponseWriter, r *http.Request) {
	raw, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 64<<10))
	if err != nil {
		http.Error(w, "bad request", http.StatusBadRequest)
		return
	}
	switch err := h.svc.HandleEvents(r.Context(), r.PathValue("provider"), raw); {
	case err == nil:
		w.WriteHeader(http.StatusAccepted)
	case apperror.CodeOf(err) == apperror.Unavailable:
		w.WriteHeader(http.StatusServiceUnavailable)
	default:
		w.WriteHeader(http.StatusBadRequest)
	}
}

func decode(w http.ResponseWriter, r *http.Request, into any) bool {
	d := json.NewDecoder(http.MaxBytesReader(w, r.Body, 16<<10))
	d.DisallowUnknownFields()
	if d.Decode(into) != nil {
		w.WriteHeader(http.StatusBadRequest)
		return false
	}
	return true
}

func writeData(w http.ResponseWriter, v any) {
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]any{"data": v})
}

func writeError(w http.ResponseWriter, err error) {
	status := map[apperror.Code]int{
		apperror.Unauthenticated: 401, apperror.Forbidden: 403, apperror.BadUserInput: 400,
		apperror.Conflict: 409, apperror.Unavailable: 503,
	}[apperror.CodeOf(err)]
	if status == 0 {
		status = 500
	}
	ext, msg := map[string]string{"code": string(apperror.CodeOf(err))}, "internal error"
	if e, ok := apperror.As(err); ok {
		msg = e.Message
		if e.Reason != "" {
			ext["reason"] = e.Reason
		}
	}
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(map[string]any{"errors": []any{map[string]any{"message": msg, "extensions": ext}}})
}
