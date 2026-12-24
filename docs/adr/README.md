# Architecture decisions

18 December 2026 · [Sprint 0](../engineering/sprint-0.md) · [Acceptance map](../../specs/README.md)

Accepted records describe the chosen direction. Each record identifies implementation details that still need a trial. A proposal requires evidence and an explicit decision before adoption. Supersede a record with a linked successor when the direction changes.

| Record | Status | Next evidence |
| --- | --- | --- |
| [0001 · Go and GraphQL](0001-service.md) | Accepted direction | Run both services independently and verify the schema and rollback path |
| [0002 · PostgreSQL](0002-storage.md) | Accepted direction | Exercise migrations and concurrent writes on a disposable database |
| [0003 · Offline training](0003-training.md) | Accepted direction | Cold start, account isolation and duplicate replay on a phone |
| [0004 · Credential ownership](0004-identity.md) | Proposed | Check login, recovery, revocation and delivery quotas |
| [0005 · Closed beta hosting](0005-hosting.md) | Proposed | Measure video and WCA workloads, recovery and total spend |
| [0006 · Private video](0006-video.md) | Proposed | Test signed access, startup and measured spend |
| [0007 · React Native](0007-mobile.md) | Accepted direction | Reuse map, then separate Android and iOS device evidence |
