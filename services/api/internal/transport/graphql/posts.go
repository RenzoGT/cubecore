package graphql

import "github.com/RenzoGT/cubecore/services/api/internal/platform/apperror"

var postsClosed = apperror.New("RETRY_LATER", "social service temporarily unavailable")
