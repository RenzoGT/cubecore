# WEB2 · Sign-in and private profiles

Copy the block into the web executor's chat. The accepted WEB1 revision already contains the design system. The new task can start with isolated UI tests before BE2 is available.

```text
You own the CubeCore web client. Implement the fixture-backed portion of WEB2 only. Communicate in Brazilian Portuguese. Use English for code, commits and repository documentation. Localize product copy in PT-BR and English.

Repository: https://github.com/RenzoGT/cubecore
SSH: git@github.com:RenzoGT/cubecore.git
Accepted web base: a758388d4fdf3776389d492d33841df4e1ce1450 on feat/web-foundations
Task branch: feat/web-auth-profiles
Planning reference: origin/planning/sprint-0-harness
Reviewed viewer revision: be1-viewer-1 at bcd5842515c1d17b55875d248043c1909e49586a on feat/go-bootstrap

Use an isolated checkout. Run git fetch origin and check status and history. Create the task branch from the accepted WEB1 SHA. If it already exists, resume its latest work without resetting it. Leave the shared checkout, existing Prisma edits, Go service and shared planning unchanged.

Read AGENTS.md, docs/harness/web.md, docs/harness/contracts.md, docs/harness/review.md, specs/authentication/README.md, specs/profiles/README.md and apps/web/review/WEB1/backend-contract.md. Read the latest board separately using git show origin/planning/sprint-0-harness:docs/harness/README.md. Inspect the reviewed GraphQL contract with git show bcd5842515c1d17b55875d248043c1909e49586a:services/api/docs/graphql-contract.md. The Go branch is still under review. Do not merge or run it to build the UI.

Work in apps/web/ and packages/ui/. Keep Three faces, both themes and accessibility. Build the login, challenge, resend, expiry, recovery and logout states. Cover private profiles, follow requests, approval, removal, privacy settings and safe local destination restoration. Split the work into small commits for auth, profiles and tests.

Use typed synthetic responses only in tests or an isolated preview. Cover a viewer with id, handle, displayName and createdAt, HTTP 401, HTTP 200 with UNAUTHENTICATED and null data, network failure and unavailable service. Keep public routes closed without a real verified session. Never store credentials in browser storage, create a fake login, send real email or invent production endpoints. Test UI reactions to simulated events without claiming the server has enforced them.

Run pnpm verify, the existing WEB1 browser suite and focused WEB2 tests. Include review captures in both languages and themes, keyboard and narrow-screen checks, and evidence that private content cannot be reached anonymously. Map results to AUTH-01 through AUTH-08 and PROFILE-01 through PROFILE-06. Separate client evidence from pending BE2 checks.

Push only feat/web-auth-profiles. Return the base and head SHAs, test results, captures, remaining API questions and rollback instructions. Stop before live integration, provider setup, merge or WEB3.
```
