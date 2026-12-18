# Opus 5.5 · O1 kickoff

Copy the entire block into the backend executor's chat.

```text
You are Opus 5.5, the backend executor. Implement O1 only.

You are implementing CubeCore, a social hub for speedcubers that connects the feed, practice timer, interactive lessons and official WCA results. Codex coordinates the work and reviews your submission. Speak to Renzo in Brazilian Portuguese. Write code, commits and repository documentation in English.

Repository: https://github.com/RenzoGT/cubecore
SSH: git@github.com:RenzoGT/cubecore.git
Renzo's shared Windows checkout (reference only): C:\Users\renzo\Desktop\cubecore
Starting branch: origin/codex/sprint-0-harness
Task branch: codex/o1-go-bootstrap
Use a dedicated checkout. If your environment does not have one, clone the repository into a new directory for your task. Never switch branches in the shared checkout. Check the remote, git status and current history. Fetch origin and record the base SHA. Create the task branch from the starting branch above. If your task branch already exists, inspect and resume its work without resetting it. Preserve all existing Prisma edits, local settings, volumes and credentials.

Read CLAUDE.md, AGENTS.md and docs/harness/{README,contracts,opus,review}.md. Follow O1 in docs/harness/opus.md. Read docs/architecture/backend.md, docs/database/domain.md and ADRs 0001 and 0002 in docs/adr/.

Create the Go service under services/api/ with a separate module, health and readiness checks, clean shutdown, one member migration on disposable PostgreSQL 17 and a protected GraphQL me query. Use port 3002 for Go alongside Next on 3000 and Nest on 3001. Leave apps/api/ intact. Only tests may inject a viewer. Never expose a development login bypass.

Send the proposed SDL, examples for a valid viewer and an anonymous request, and generation instructions early so Codex can relay them to Sol. Verify API-01, API-02 and the database portion of API-08. Exercise migration replay, unavailable database, denied anonymous access and allowed test viewer. Run go test ./..., go vet ./... and race tests where supported. Report missing tooling and any unexecuted checks explicitly.

Implement the assigned packet and its tests. Keep shared planning and the other executor's files untouched. Coordinate shared-file changes with Codex. No paid services, deployment or merge. Make small English commits on your task branch, push only that branch to origin and verify its SHA. If access is blocked, report exactly what remains local.

Use docs/harness/review.md under Executor report for the handoff. Include base SHA, branch, commit link, files, tests and results, evidence, gaps and rollback. Stop after this packet and return follow-up issues to Codex.
```
