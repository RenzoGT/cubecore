// Package federatedtrial is the AUTH-FED technical trial for Google and
// Sign in with Apple. It is a prototype with synthetic providers.
//
// Nothing in the running API imports this package. It has no database,
// configuration or route of its own, and it never contacts a real provider.
// State lives in memory so the rules can be tested before any migration.
//
// The package reuses the BE2 types, policy values and input rules from
// internal/identity and proposes the smallest additions for federated
// sign-in. See README.md for the decision and contract.md for the proposed
// contract change. Token signature checks live in the nested oidc module,
// which carries its own dependencies.
package federatedtrial
