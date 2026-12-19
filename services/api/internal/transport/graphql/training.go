package graphql

import "github.com/RenzoGT/cubecore/services/api/internal/platform/apperror"

// errTrainingClosed keeps the published training-v1 fields closed until the
// PostgreSQL implementation lands. Clients treat it as a transient outage.
var errTrainingClosed = apperror.New(apperror.Unavailable, "service temporarily unavailable")
