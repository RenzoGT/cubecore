package httpapi

import (
	"bytes"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"strconv"
	"time"

	"github.com/google/uuid"

	"github.com/RenzoGT/cubecore/services/api/internal/identity"
	"github.com/RenzoGT/cubecore/services/api/internal/identity/offlinegrant"
	"github.com/RenzoGT/cubecore/services/api/internal/platform/apperror"
	"github.com/RenzoGT/cubecore/services/api/internal/platform/requestid"
)

// MaxAuthBody is the largest accepted auth request body.
const MaxAuthBody = 16 << 10

// AuthOptions wires the /auth routes.
type AuthOptions struct {
	Service *identity.AuthService
	// PublicOrigin is the only origin allowed to make unsafe requests.
	PublicOrigin string
	Logger       *slog.Logger
	Now          func() time.Time
}

type authRoutes struct {
	AuthOptions
}

func (a authRoutes) register(mux *http.ServeMux) {
	post := map[string]http.HandlerFunc{
		"/auth/login/start":      a.start,
		"/auth/login/exchange":   a.exchange,
		"/auth/login/verify":     a.verifySignIn,
		"/auth/signup/verify":    a.verifySignup,
		"/auth/signup/complete":  a.completeSignup,
		"/auth/challenge/resend": a.resend,
		"/auth/refresh":          a.refresh,
		"/auth/logout":           a.logout,
		"/auth/recovery":         a.recovery,
		"/auth/link/google":      a.requireSession(a.linkGoogle),
		"/auth/offline/nonce":    a.requireSession(a.offlineNonce),
		"/auth/offline/enroll":   a.requireSession(a.offlineEnroll),
	}
	for path, h := range post {
		mux.Handle(path, a.unsafe(h))
	}
	mux.HandleFunc("/auth/offline/keys", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		if r.Method != http.MethodGet {
			w.Header().Set("Allow", http.MethodGet)
			writeError(w, http.StatusMethodNotAllowed, "METHOD_NOT_ALLOWED", "use GET")
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"keys": a.Service.OfflineKeys()})
	})
	mux.HandleFunc("/auth/", func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		writeError(w, http.StatusNotFound, string(apperror.NotFound), "not found")
	})
}

// unsafe applies the method, CSRF and body rules to a POST route.
func (a authRoutes) unsafe(next http.HandlerFunc) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		if r.Method != http.MethodPost {
			w.Header().Set("Allow", http.MethodPost)
			writeError(w, http.StatusMethodNotAllowed, "METHOD_NOT_ALLOWED", "use POST")
			return
		}
		if !checkCSRF(r, a.PublicOrigin) {
			writeReason(w, http.StatusForbidden, string(apperror.Forbidden), "CSRF", "request rejected")
			return
		}
		body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, MaxAuthBody))
		if err != nil {
			var tooLarge *http.MaxBytesError
			if errors.As(err, &tooLarge) {
				writeError(w, http.StatusRequestEntityTooLarge, "PAYLOAD_TOO_LARGE", "request body exceeds 16 KiB")
				return
			}
			writeError(w, http.StatusBadRequest, "BAD_REQUEST", "unreadable request body")
			return
		}
		r.Body = io.NopCloser(bytes.NewReader(body))
		next(w, r)
	})
}

type principalHandler func(http.ResponseWriter, *http.Request, identity.Principal)

func (a authRoutes) requireSession(next principalHandler) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		p, ok, err := SessionAuthenticator{Sessions: a.Service}.Authenticate(r)
		if err != nil || !ok {
			if err != nil && apperror.CodeOf(err) == apperror.Unavailable {
				a.fail(w, r, err)
				return
			}
			writeError(w, http.StatusUnauthorized, string(apperror.Unauthenticated), identity.ErrUnauthenticated.Message)
			return
		}
		next(w, r, p)
	}
}

// decode reads a strict JSON object. An empty body counts as {}.
func decode(w http.ResponseWriter, r *http.Request, v any) bool {
	body, _ := io.ReadAll(r.Body)
	if len(bytes.TrimSpace(body)) == 0 {
		body = []byte("{}")
	}
	dec := json.NewDecoder(bytes.NewReader(body))
	dec.DisallowUnknownFields()
	if err := dec.Decode(v); err != nil || dec.More() {
		writeError(w, http.StatusBadRequest, "BAD_REQUEST", "malformed request body")
		return false
	}
	return true
}

func (a authRoutes) client(r *http.Request) identity.Client {
	return identity.Client{Address: clientAddress(r), PriorRefresh: cookieValue(r, RefreshCookie)}
}

type challengeJSON struct {
	ID                *string    `json:"id,omitempty"`
	ExpiresAt         *time.Time `json:"expiresAt,omitempty"`
	ResendAvailableAt time.Time  `json:"resendAvailableAt"`
}

type sessionJSON struct {
	AccessExpiresAt  time.Time `json:"accessExpiresAt"`
	RefreshExpiresAt time.Time `json:"refreshExpiresAt"`
}

type stepJSON struct {
	Step      string         `json:"step"`
	Challenge *challengeJSON `json:"challenge,omitempty"`
	Session   *sessionJSON   `json:"session,omitempty"`
	ReturnTo  *string        `json:"returnTo,omitempty"`
	ExpiresAt *time.Time     `json:"expiresAt,omitempty"`
}

// writeStep answers with a step, setting session cookies when it signs in.
func (a authRoutes) writeStep(w http.ResponseWriter, s identity.Step) {
	out := stepJSON{Step: s.Name}
	if c := s.Challenge; c != nil {
		cj := &challengeJSON{ResendAvailableAt: c.ResendAvailableAt.UTC()}
		if c.ID != uuid.Nil {
			id, exp := c.ID.String(), c.ExpiresAt.UTC()
			cj.ID, cj.ExpiresAt = &id, &exp
		}
		out.Challenge = cj
	}
	if s.Session != nil {
		setSession(w, s.Session, a.Now())
		clearCookie(w, LoginCookie)
		out.Session = &sessionJSON{AccessExpiresAt: s.Session.AccessExpiresAt.UTC(), RefreshExpiresAt: s.Session.RefreshExpiresAt.UTC()}
		rt := s.ReturnTo
		out.ReturnTo = &rt
	}
	writeJSON(w, http.StatusOK, map[string]any{"data": out})
}

func (a authRoutes) start(w http.ResponseWriter, r *http.Request) {
	var in struct {
		ReturnTo string `json:"returnTo"`
	}
	if !decode(w, r, &in) {
		return
	}
	ls, err := a.Service.StartLogin(r.Context(), in.ReturnTo)
	if err != nil {
		a.fail(w, r, err)
		return
	}
	setCookie(w, LoginCookie, ls.Binding, ls.ExpiresAt, a.Now())
	exp := ls.ExpiresAt.UTC()
	writeJSON(w, http.StatusOK, map[string]any{"data": stepJSON{Step: identity.StepProof, ExpiresAt: &exp, ReturnTo: &ls.ReturnTo}})
}

func (a authRoutes) exchange(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Method string `json:"method"`
		Proof  string `json:"proof"`
	}
	if !decode(w, r, &in) {
		return
	}
	step, err := a.Service.Exchange(r.Context(), cookieValue(r, LoginCookie), a.client(r), identity.Method(in.Method), in.Proof)
	if err != nil {
		a.fail(w, r, err)
		return
	}
	a.writeStep(w, step)
}

type codeInput struct {
	ChallengeID string `json:"challengeId"`
	Code        string `json:"code"`
}

func parseChallenge(w http.ResponseWriter, id string) (uuid.UUID, bool) {
	u, err := uuid.Parse(id)
	if err != nil {
		writeReason(w, http.StatusBadRequest, string(apperror.BadUserInput), "CODE_REJECTED", "the code is invalid or expired")
		return uuid.Nil, false
	}
	return u, true
}

func (a authRoutes) verifySignIn(w http.ResponseWriter, r *http.Request) {
	var in codeInput
	if !decode(w, r, &in) {
		return
	}
	id, ok := parseChallenge(w, in.ChallengeID)
	if !ok {
		return
	}
	step, err := a.Service.VerifySignIn(r.Context(), cookieValue(r, LoginCookie), a.client(r), id, in.Code)
	if err != nil {
		a.fail(w, r, err)
		return
	}
	a.writeStep(w, step)
}

func (a authRoutes) verifySignup(w http.ResponseWriter, r *http.Request) {
	var in codeInput
	if !decode(w, r, &in) {
		return
	}
	id, ok := parseChallenge(w, in.ChallengeID)
	if !ok {
		return
	}
	step, err := a.Service.VerifySignup(r.Context(), cookieValue(r, LoginCookie), id, in.Code)
	if err != nil {
		a.fail(w, r, err)
		return
	}
	a.writeStep(w, step)
}

func (a authRoutes) completeSignup(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Handle       string `json:"handle"`
		DisplayName  string `json:"displayName"`
		AgeConfirmed bool   `json:"ageConfirmed"`
	}
	if !decode(w, r, &in) {
		return
	}
	step, err := a.Service.CompleteSignup(r.Context(), cookieValue(r, LoginCookie), a.client(r), identity.SignupInput{
		Handle: in.Handle, DisplayName: in.DisplayName, AgeConfirmed: in.AgeConfirmed,
	})
	if err != nil {
		a.fail(w, r, err)
		return
	}
	a.writeStep(w, step)
}

func (a authRoutes) resend(w http.ResponseWriter, r *http.Request) {
	var in struct{}
	if !decode(w, r, &in) {
		return
	}
	step, err := a.Service.Resend(r.Context(), cookieValue(r, LoginCookie), a.client(r))
	if err != nil {
		a.fail(w, r, err)
		return
	}
	a.writeStep(w, step)
}

func (a authRoutes) refresh(w http.ResponseWriter, r *http.Request) {
	var in struct{}
	if !decode(w, r, &in) {
		return
	}
	s, err := a.Service.Refresh(r.Context(), cookieValue(r, RefreshCookie))
	if err != nil {
		if apperror.CodeOf(err) == apperror.Unauthenticated {
			clearSession(w)
		}
		a.fail(w, r, err)
		return
	}
	setSession(w, &s, a.Now())
	writeJSON(w, http.StatusOK, map[string]any{"data": map[string]any{
		"session": sessionJSON{AccessExpiresAt: s.AccessExpiresAt.UTC(), RefreshExpiresAt: s.RefreshExpiresAt.UTC()},
	}})
}

func (a authRoutes) logout(w http.ResponseWriter, r *http.Request) {
	err := a.Service.Logout(r.Context(), cookieValue(r, AccessCookie), cookieValue(r, RefreshCookie))
	clearSession(w)
	clearCookie(w, LoginCookie)
	if err != nil {
		a.fail(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"data": map[string]bool{"signedOut": true}})
}

func (a authRoutes) recovery(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Email string `json:"email"`
	}
	if !decode(w, r, &in) {
		return
	}
	a.Service.Recovery(r.Context(), a.client(r), in.Email)
	writeJSON(w, http.StatusAccepted, map[string]any{"data": map[string]bool{"accepted": true}})
}

func (a authRoutes) linkGoogle(w http.ResponseWriter, r *http.Request, p identity.Principal) {
	var in struct {
		Proof string `json:"proof"`
	}
	if !decode(w, r, &in) {
		return
	}
	if err := a.Service.LinkGoogle(r.Context(), p, in.Proof); err != nil {
		a.fail(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"data": map[string]bool{"linked": true}})
}

func (a authRoutes) offlineNonce(w http.ResponseWriter, r *http.Request, p identity.Principal) {
	var in struct{}
	if !decode(w, r, &in) {
		return
	}
	n, err := a.Service.NewOfflineNonce(r.Context(), p)
	if err != nil {
		a.fail(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"data": map[string]any{"nonce": n.Nonce, "expiresAt": n.ExpiresAt.UTC()}})
}

func (a authRoutes) offlineEnroll(w http.ResponseWriter, r *http.Request, p identity.Principal) {
	var in struct {
		InstallationID string           `json:"installationId"`
		PublicKey      offlinegrant.JWK `json:"publicKey"`
		Nonce          string           `json:"nonce"`
		Signature      string           `json:"signature"`
	}
	if !decode(w, r, &in) {
		return
	}
	id, err := uuid.Parse(in.InstallationID)
	if err != nil || id.String() != in.InstallationID {
		writeReason(w, http.StatusBadRequest, string(apperror.BadUserInput), "ENROLLMENT_REJECTED", "the enrollment proof is invalid or expired")
		return
	}
	g, err := a.Service.EnrollOffline(r.Context(), p, identity.EnrollmentRequest{
		InstallationID: id, PublicKey: in.PublicKey, Nonce: in.Nonce, Signature: in.Signature,
	})
	if err != nil {
		a.fail(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"data": map[string]any{"grant": g.Grant, "keyId": g.KeyID, "expiresAt": g.ExpiresAt}})
}

// statusFor maps an error code to its HTTP status on auth routes.
func statusFor(code apperror.Code) int {
	switch code {
	case apperror.BadUserInput:
		return http.StatusBadRequest
	case apperror.Unauthenticated:
		return http.StatusUnauthorized
	case apperror.Forbidden:
		return http.StatusForbidden
	case apperror.NotFound:
		return http.StatusNotFound
	case apperror.Conflict:
		return http.StatusConflict
	case apperror.RateLimited:
		return http.StatusTooManyRequests
	case apperror.Unavailable:
		return http.StatusServiceUnavailable
	}
	return http.StatusInternalServerError
}

// fail writes a client-safe error. Causes are logged with the request ID,
// never with request bodies, cookies or codes.
func (a authRoutes) fail(w http.ResponseWriter, r *http.Request, err error) {
	appErr, ok := apperror.As(err)
	if !ok {
		appErr = apperror.Wrap(apperror.Internal, "internal error", err)
	}
	item := errorItem{Message: appErr.Message, Extensions: map[string]string{"code": string(appErr.Code)}}
	if appErr.Reason != "" {
		item.Extensions["reason"] = appErr.Reason
	}
	if appErr.Code == apperror.RateLimited {
		w.Header().Set("Retry-After", strconv.Itoa(int((appErr.RetryAfter+time.Second-1)/time.Second)))
	}
	if appErr.Code == apperror.Internal || appErr.Code == apperror.Unavailable {
		id := requestid.From(r.Context())
		item.Extensions["requestId"] = id
		cause := "none"
		if appErr.Unwrap() != nil {
			cause = appErr.Unwrap().Error()
		}
		a.Logger.ErrorContext(r.Context(), "auth request failed",
			slog.String("request_id", id), slog.String("path", r.URL.Path),
			slog.String("code", string(appErr.Code)), slog.String("error", cause))
	}
	writeJSON(w, statusFor(appErr.Code), errorBody{Errors: []errorItem{item}})
}

func writeReason(w http.ResponseWriter, status int, code, reason, message string) {
	writeJSON(w, status, errorBody{Errors: []errorItem{{
		Message: message, Extensions: map[string]string{"code": code, "reason": reason},
	}}})
}
