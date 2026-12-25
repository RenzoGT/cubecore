package graphql

import (
	"context"
	"errors"

	"log/slog"

	gql "github.com/99designs/gqlgen/graphql"
	"github.com/99designs/gqlgen/graphql/handler"
	"github.com/99designs/gqlgen/graphql/handler/transport"
	"github.com/vektah/gqlparser/v2/gqlerror"

	"github.com/RenzoGT/cubecore/services/api/internal/identity"
	"github.com/RenzoGT/cubecore/services/api/internal/platform/apperror"
	"github.com/RenzoGT/cubecore/services/api/internal/platform/requestid"
	"github.com/RenzoGT/cubecore/services/api/internal/transport/graphql/graph"
)

// NewHandler returns the GraphQL HTTP handler. It accepts one JSON operation
// per POST request. Introspection is off: the SDL in schema/ is the contract.
func NewHandler(resolver *Resolver, logger *slog.Logger) *handler.Server {
	srv := handler.New(graph.NewExecutableSchema(graph.Config{
		Resolvers:  resolver,
		Directives: graph.DirectiveRoot{Authenticated: authenticated},
	}))
	srv.AddTransport(transport.POST{})
	srv.Use(trainingFieldLimit{})
	srv.Use(socialFieldLimit{})
	srv.Use(learnFieldLimit{})
	srv.SetErrorPresenter(errorPresenter(logger))
	srv.SetRecoverFunc(func(ctx context.Context, p any) error {
		logger.ErrorContext(ctx, "graphql resolver panic",
			slog.String("request_id", requestid.From(ctx)))
		return apperror.New(apperror.Internal, "internal error")
	})
	return srv
}

// authenticated implements @authenticated. It rejects the field before the
// resolver runs when no principal is attached to the request.
func authenticated(ctx context.Context, _ any, next gql.Resolver) (any, error) {
	if _, ok := identity.PrincipalFrom(ctx); !ok {
		return nil, identity.ErrUnauthenticated
	}
	return next(ctx)
}

// errorPresenter maps errors to the documented envelope. Only safe messages
// leave the server; causes are logged with the request ID.
func errorPresenter(logger *slog.Logger) gql.ErrorPresenterFunc {
	return func(ctx context.Context, err error) *gqlerror.Error {
		presented := gql.DefaultErrorPresenter(ctx, err)

		var appErr *apperror.Error
		if !errors.As(err, &appErr) {
			// Errors that gqlgen already classified, such as invalid variables,
			// keep their code. Anything else is unexpected.
			if presented.Extensions != nil && presented.Extensions["code"] != nil {
				return presented
			}
			appErr = apperror.Wrap(apperror.Internal, "internal error", err)
		}

		out := &gqlerror.Error{
			Message:    appErr.Message,
			Path:       presented.Path,
			Locations:  presented.Locations,
			Extensions: map[string]any{"code": string(appErr.Code)},
		}
		if appErr.Reason != "" {
			// reason refines code, as on the /auth routes.
			out.Extensions["reason"] = appErr.Reason
		}
		if appErr.CurrentRevision != nil {
			out.Extensions["currentRevision"] = *appErr.CurrentRevision
		}
		if appErr.RetryAfter > 0 {
			out.Extensions["retryAfterSeconds"] = int(appErr.RetryAfter.Seconds())
		}
		if appErr.Code == apperror.Internal || (appErr.Code == apperror.Unavailable && appErr.Message != "resource unavailable") {
			id := requestid.From(ctx)
			out.Extensions["requestId"] = id
			logger.ErrorContext(ctx, "graphql operation failed",
				slog.String("request_id", id),
				slog.String("code", string(appErr.Code)),
				slog.String("path", presented.Path.String()),
				slog.String("error", err.Error()))
		}
		return out
	}
}
