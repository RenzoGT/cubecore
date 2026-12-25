// Package apperror defines the error codes shared by every transport.
// The codes match the error envelope in docs/architecture/backend.md.
package apperror

import (
	"errors"
	"time"
)

// Code is a stable, client-facing error classification.
type Code string

const (
	Unauthenticated Code = "UNAUTHENTICATED"
	Forbidden       Code = "FORBIDDEN"
	NotFound        Code = "NOT_FOUND"
	BadUserInput    Code = "BAD_USER_INPUT"
	Conflict        Code = "CONFLICT"
	RateLimited     Code = "RATE_LIMITED"
	Unavailable     Code = "UNAVAILABLE"
	Internal        Code = "INTERNAL"
)

// Error carries a code and a message that is safe to show to any client.
// The wrapped cause stays on the server.
type Error struct {
	Code    Code
	Message string
	// Reason refines Code for clients, for example CODE_REJECTED. Optional.
	Reason string
	// CurrentRevision is set when an optimistic learning write is stale.
	CurrentRevision *int
	// RetryAfter is set on RateLimited errors.
	RetryAfter time.Duration
	cause      error
}

func (e *Error) Error() string {
	if e.cause != nil {
		return string(e.Code) + ": " + e.Message + ": " + e.cause.Error()
	}
	return string(e.Code) + ": " + e.Message
}

func (e *Error) Unwrap() error { return e.cause }

// New returns an error with a safe message and no server-side cause.
func New(code Code, message string) *Error {
	return &Error{Code: code, Message: message}
}

// Wrap attaches a server-side cause that is never sent to clients.
func Wrap(code Code, message string, cause error) *Error {
	return &Error{Code: code, Message: message, cause: cause}
}

// CodeOf returns the code of the first *Error in the chain, or Internal.
func CodeOf(err error) Code {
	var appErr *Error
	if errors.As(err, &appErr) {
		return appErr.Code
	}
	return Internal
}

// WithReason returns an error with a safe message and a client-facing reason.
func WithReason(code Code, reason, message string) *Error {
	return &Error{Code: code, Reason: reason, Message: message}
}

// Throttled returns a RateLimited error that tells the client when to retry.
func Throttled(retryAfter time.Duration) *Error {
	if retryAfter < time.Second {
		retryAfter = time.Second
	}
	return &Error{Code: RateLimited, Message: "too many requests", RetryAfter: retryAfter}
}

// As returns the first *Error in the chain.
func As(err error) (*Error, bool) {
	var appErr *Error
	ok := errors.As(err, &appErr)
	return appErr, ok
}
