// Package requestid assigns an opaque ID to every HTTP request so a client
// report can be matched to redacted server logs.
package requestid

import (
	"context"
	"crypto/rand"
	"encoding/hex"
)

// Header is the response header that carries the request ID.
const Header = "X-Request-Id"

type contextKey struct{}

// New returns a random 128-bit hex identifier.
func New() string {
	var b [16]byte
	_, _ = rand.Read(b[:]) // crypto/rand.Read never returns an error.
	return hex.EncodeToString(b[:])
}

// With stores id in ctx.
func With(ctx context.Context, id string) context.Context {
	return context.WithValue(ctx, contextKey{}, id)
}

// From returns the request ID stored in ctx, or an empty string.
func From(ctx context.Context) string {
	id, _ := ctx.Value(contextKey{}).(string)
	return id
}
