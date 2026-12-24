// Package graphql adapts the gqlgen executable schema to the service use cases.
// Resolvers decode input, call one use case and map the result.
package graphql

import (
	"github.com/RenzoGT/cubecore/services/api/internal/identity"
	"github.com/RenzoGT/cubecore/services/api/internal/learn"
	"github.com/RenzoGT/cubecore/services/api/internal/relationships"
	"github.com/RenzoGT/cubecore/services/api/internal/social"
	"github.com/RenzoGT/cubecore/services/api/internal/training"
)

// Resolver is the root resolver. It holds use cases, never database handles.
type Resolver struct {
	Viewers       *identity.ViewerService
	Relationships *relationships.Service
	Training      *training.Service
	Social        *social.Service
	Learn         *learn.Service
}
