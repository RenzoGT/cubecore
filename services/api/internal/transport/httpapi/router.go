// Package httpapi serves the HTTP surface: probes, the authentication gate
// and the GraphQL endpoint.
package httpapi

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"strings"
	"sync/atomic"
	"time"

	"github.com/RenzoGT/cubecore/services/api/internal/identity"
	"github.com/RenzoGT/cubecore/services/api/internal/platform/apperror"
	"github.com/RenzoGT/cubecore/services/api/internal/platform/database"
	"github.com/RenzoGT/cubecore/services/api/internal/platform/requestid"
)

// MaxGraphQLBody is the largest accepted GraphQL request body.
const MaxGraphQLBody = 256 << 10

// ReadinessChecker reports whether dependencies allow serving traffic.
type ReadinessChecker interface {
	Check(ctx context.Context) database.Readiness
}

// Options wires the router. Every field is required.
type Options struct {
	Logger         *slog.Logger
	Readiness      ReadinessChecker
	ReadyTimeout   time.Duration
	RequestTimeout time.Duration
	Authenticator  Authenticator
	GraphQL        http.Handler
	Media          http.Handler
	// Draining turns readiness off while the server shuts down.
	Draining *atomic.Bool
	// Auth serves /auth/*. Nil leaves the routes unregistered (BE1 tests).
	Auth *AuthOptions
	// PublicOrigin is the only origin allowed to send cookie-bearing
	// unsafe requests to /graphql.
	PublicOrigin string
}

// NewRouter returns the service handler.
func NewRouter(o Options) http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, _ *http.Request) {
		writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
	})
	mux.HandleFunc("GET /readyz", readyHandler(o))
	mux.Handle("/graphql", graphqlGate(o))
	if o.Media != nil {
		mux.Handle("/media/", o.Media)
	}
	if o.Auth != nil {
		authRoutes{AuthOptions: *o.Auth}.register(mux)
	}
	return requestIDs(accessLog(o.Logger, recoverPanics(o.Logger, mux)))
}

type readyResponse struct {
	Status string             `json:"status"`
	Checks database.Readiness `json:"checks"`
}

func readyHandler(o Options) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		if o.Draining.Load() {
			writeJSON(w, http.StatusServiceUnavailable, readyResponse{
				Status: "draining",
				Checks: database.Readiness{Database: database.StatusUnknown, Schema: database.StatusUnknown},
			})
			return
		}
		ctx, cancel := context.WithTimeout(r.Context(), o.ReadyTimeout)
		defer cancel()
		result := o.Readiness.Check(ctx)
		if !result.Ready() {
			writeJSON(w, http.StatusServiceUnavailable, readyResponse{Status: "not_ready", Checks: result})
			return
		}
		writeJSON(w, http.StatusOK, readyResponse{Status: "ready", Checks: result})
	}
}

// graphqlGate enforces transport rules before any GraphQL work happens.
func graphqlGate(o Options) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		if r.Method != http.MethodPost {
			w.Header().Set("Allow", http.MethodPost)
			writeError(w, http.StatusMethodNotAllowed, "METHOD_NOT_ALLOWED", "use POST")
			return
		}
		body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, MaxGraphQLBody))
		if err != nil {
			var tooLarge *http.MaxBytesError
			if errors.As(err, &tooLarge) {
				writeError(w, http.StatusRequestEntityTooLarge, "PAYLOAD_TOO_LARGE", "request body exceeds 256 KiB")
				return
			}
			writeError(w, http.StatusBadRequest, "BAD_REQUEST", "unreadable request body")
			return
		}
		if !isRequestObject(body) {
			writeError(w, http.StatusBadRequest, string(apperror.BadUserInput), "request body must be one JSON object with query, operationName and variables")
			return
		}
		r.Body = io.NopCloser(bytes.NewReader(body))

		// A request carrying CubeCore cookies is the only kind a cross-site
		// page could forge, so it must pass the same-origin checks.
		if hasSessionCookie(r) && !checkCSRF(r, o.PublicOrigin) {
			writeReason(w, http.StatusForbidden, string(apperror.Forbidden), "CSRF", "request rejected")
			return
		}
		principal, ok, err := o.Authenticator.Authenticate(r)
		if err != nil {
			if apperror.CodeOf(err) == apperror.Unavailable {
				writeJSON(w, http.StatusServiceUnavailable, errorBody{Errors: []errorItem{{
					Message:    "service temporarily unavailable",
					Extensions: map[string]string{"code": string(apperror.Unavailable), "requestId": requestid.From(r.Context())},
				}}})
				return
			}
			writeError(w, http.StatusUnauthorized, string(apperror.Unauthenticated), identity.ErrUnauthenticated.Message)
			return
		}
		ctx, cancel := context.WithTimeout(r.Context(), o.RequestTimeout)
		defer cancel()
		if ok {
			ctx = identity.WithPrincipal(ctx, principal)
		}
		o.GraphQL.ServeHTTP(w, r.WithContext(ctx))
	})
}

// isRequestObject reports whether body decodes as a single GraphQL request
// object. Batches, scalars and mistyped members are rejected here, so the
// GraphQL handler never echoes or logs an undecodable body.
func isRequestObject(body []byte) bool {
	var req struct {
		Query         string         `json:"query"`
		OperationName string         `json:"operationName"`
		Variables     map[string]any `json:"variables"`
		Extensions    map[string]any `json:"extensions"`
	}
	trimmed := bytes.TrimLeft(body, " \t\r\n")
	return len(trimmed) > 0 && trimmed[0] == '{' && json.Unmarshal(body, &req) == nil
}

func requestIDs(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		id := requestid.New()
		w.Header().Set(requestid.Header, id)
		next.ServeHTTP(w, r.WithContext(requestid.With(r.Context(), id)))
	})
}

type statusRecorder struct {
	http.ResponseWriter
	status int
}

func (s *statusRecorder) WriteHeader(code int) {
	s.status = code
	s.ResponseWriter.WriteHeader(code)
}

// accessLog records method, path, status and duration. Never headers or bodies.
func accessLog(logger *slog.Logger, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		rec := &statusRecorder{ResponseWriter: w, status: http.StatusOK}
		next.ServeHTTP(rec, r)
		path := r.URL.Path
		if strings.HasPrefix(path, "/media/") {
			path = "/media/"
		}
		logger.InfoContext(r.Context(), "http request",
			slog.String("request_id", requestid.From(r.Context())),
			slog.String("method", r.Method),
			slog.String("path", path),
			slog.Int("status", rec.status),
			slog.Duration("duration", time.Since(start)))
	})
}

func recoverPanics(logger *slog.Logger, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			if p := recover(); p != nil {
				if p == http.ErrAbortHandler {
					panic(p)
				}
				logger.ErrorContext(r.Context(), "http handler panic",
					slog.String("request_id", requestid.From(r.Context())),
					slog.Any("panic", p))
				writeError(w, http.StatusInternalServerError, string(apperror.Internal), "internal error")
			}
		}()
		next.ServeHTTP(w, r)
	})
}

type errorBody struct {
	Errors []errorItem `json:"errors"`
}

type errorItem struct {
	Message    string            `json:"message"`
	Extensions map[string]string `json:"extensions"`
}

// writeError answers in the GraphQL error shape so clients parse one format.
func writeError(w http.ResponseWriter, status int, code, message string) {
	writeJSON(w, status, errorBody{Errors: []errorItem{{
		Message:    message,
		Extensions: map[string]string{"code": code},
	}}})
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}
