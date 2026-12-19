// Package api is the root of the CubeCore Go service module.
//
// Run `go generate ./...` from services/api to regenerate GraphQL bindings and
// SQL queries. The commit must contain the regenerated files (API-01).
package api

//go:generate go tool gqlgen generate --config gqlgen.yml
//go:generate go tool -modfile=tools/go.mod sqlc generate -f sqlc.yaml
