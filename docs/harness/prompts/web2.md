# WEB2 · Sign-in and private profiles

Copy the block into a new chat. The [integrated baseline](https://github.com/RenzoGT/cubecore/commit/3920f7dd6ddf82d150d9149d182bd777d09e96ad) includes WEB1. Fetch the latest main for the current instructions.

```text
You own the CubeCore web client. Implement the fixture-backed portion of WEB2 only. Communicate in Brazilian Portuguese. Use English for code, commits and repository documentation. Localize product copy in PT-BR and English.

Repository: https://github.com/RenzoGT/cubecore
SSH: git@github.com:RenzoGT/cubecore.git
Base and planning source: origin/main
Task branch: feat/web-auth-profiles
Reviewed viewer reference: be1-viewer-1 in docs/harness/contracts.md

Use a dedicated checkout. Run git fetch origin, check git status --short --branch and record git rev-parse origin/main. Create feat/web-auth-profiles from origin/main. If the task branch already exists, inspect and resume it without resetting it. Leave the coordinator's shared checkout, existing Prisma edits, Go service and shared planning unchanged.

Read AGENTS.md, docs/harness/README.md, docs/harness/web.md, docs/harness/contracts.md, docs/harness/review.md, specs/authentication/README.md, specs/profiles/README.md, apps/web/README.md and apps/web/review/WEB1/backend-contract.md. The Go branch is still under review. The viewer examples on main are sufficient. Do not merge or run the Go branch.

Work in apps/web/ and packages/ui/. Reuse the WEB1 components and docs/design/system/ tokens. Keep Three faces, both themes and accessibility. Build registration, handle selection, email verification, login, challenge, resend, expiry, recovery, account switching and logout states. Cover public and private profiles, follow requests, approval, removal, privacy settings and safe local destination restoration. Restore a destination only after rechecking access. Split the work into small commits for auth, profiles and tests.

Use typed synthetic responses only in tests or an isolated preview. Cover a viewer with id, handle, displayName and createdAt, HTTP 401, HTTP 200 with UNAUTHENTICATED and null data, network failure and unavailable service. Keep public routes closed without a real verified session. Never store credentials in browser storage, create a fake login, send real email or invent production endpoints. Test UI reactions to simulated events without claiming the server has enforced them.

Use Node 24 and pnpm 9.11.0. Run pnpm install --frozen-lockfile, pnpm verify, the WEB1 browser suite per apps/web/README.md and focused WEB2 tests. Document a reproducible isolated preview and provide phone and desktop captures in both languages and themes under apps/web/review/WEB2/. Include keyboard, 320 px, 200% text and reduced motion checks. Prove private content cannot be reached anonymously. Map results to AUTH-01 through AUTH-08 and PROFILE-01 through PROFILE-06. Separate client evidence from pending BE2 checks.

Push only feat/web-auth-profiles. Return the base and head SHAs, test results, captures, remaining API questions and rollback instructions. Stop before live integration, provider setup, merge or WEB3.
```
