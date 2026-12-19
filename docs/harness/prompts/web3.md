# WEB3 · Local timer and offline training

[Board](../README.md) · [Shared contract](../training-v1/README.md) · [Examples](../training-v1/examples.json)

Copy the complete block into a separate chat. Both packets start from the same approved planning revision.

```text
You own CubeCore WEB3. Implement the scoped work below. Respond to Renzo in Brazilian Portuguese. Write code, repository documents and commits in English. Work independently of the other executor.

Repository: https://github.com/RenzoGT/cubecore
SSH: git@github.com:RenzoGT/cubecore.git
Branch: feat/offline-training
Planning source: origin/main including the training-v1 handoff
Contract: https://github.com/RenzoGT/cubecore/blob/main/docs/harness/training-v1/README.md
Your packet: https://github.com/RenzoGT/cubecore/blob/main/docs/harness/prompts/web3.md

Use a dedicated clean checkout. Fetch origin, inspect git status --short --branch and record git rev-parse origin/main. Verify docs/harness/training-v1/examples.json and your packet exist. Start the named branch from that main revision. If the remote task branch already exists, inspect its base and resume it without resetting or losing work. Never switch another executor's checkout or depend on their unmerged branch.

Read AGENTS.md, docs/harness/{README,contracts,review,web}.md, docs/harness/training-v1/{README.md,examples.json,enrollment.json} and the linked specs. Run node --test docs/harness/training-v1/contract.test.mjs from the root. Test the shared enrollment cases in your own implementation. Treat the vectors as immutable shared examples. Report any contract mismatch to the coordinator and continue independent work. Leave the shared harness, status board, Nest/Prisma starter, root scripts, infrastructure and the other lane untouched.

Own apps/web/ and packages/ui/. Read specs/timer/README.md, specs/authentication/README.md (AUTH-08), docs/architecture/timer.md, docs/research/feasibility.md, docs/design/studio/{README,frontend}.md and docs/harness/reviews/web2-ui.md. Preserve WEB1, WEB2 and WEB2-UI. Keep PT-BR and English, light/dark/system, centered tabs, rounded cube and accessible input. You are the only executor authorized to update pnpm-lock.yaml for strictly necessary web dependencies. Use pnpm 9.11.0 on a clean checkout, commit the matching web manifest with the lockfile and reject unrelated dependency churn.

1. Build a real local 3×3 training engine and reusable UI behind the account gate. Keep measurement, scoring, rendering, IndexedDB, enrollment verification and transport separate. BE2 owns identity. Use a deterministic test-only identity adapter and fake sync peer in an isolated browser harness. Keep production and normal development closed without real verified access. Do not wait for BE2, invent a production login, use a demo grant in production or call a nonexistent sync endpoint.
2. Implement TIMER-01 through TIMER-07 for the client. Use monotonic input timestamps, Space and touch hold/release, inspection boundaries, cancellation, interruption recovery, raw duration, independent penalties, DNF, manual entry, regular and repeat sessions, edits, deletion, PB and Ao5. Test duplicate input, equal times, a blocked frame and clock changes. Keep the displayed scramble stable. Verify pinned cubing.js generation in Next, stale worker responses, offline chunks and an explicit failure path. Preserve the approved timer layout. Keep timed attempts private, with no automatic posting.
3. Persist the attempt, consumed presentation and immutable queued operation in one account-scoped IndexedDB transaction. Handle quota failure and retry honestly. Cache only an inert versioned shell and verified assets. Prove cold offline restart after all tabs close, enrollment expiry, immediate lock across tabs, A to B switching, delayed replies and same-account recovery. Do not cache private responses, credentials or signed media.
4. Run the shared examples against the client adapter. Cover parent-first writes, lost acknowledgement, identical replay twice, changed input under one ID, two pages, stale edit, deletion, snapshot recovery and five unique attempts. Test a repeated time under a new ID. Mark live BE2/BE3 validation pending for G1. Defer csTimer import, social publication and live API integration.
5. Run frozen installation, pnpm verify, existing WEB1, WEB2 and WEB2-UI browser suites and new training unit and browser tests. Provide a portable runbook and sanitized evidence under apps/web/review/WEB3/. Include 320/390/430 px and desktop, both locales and themes, keyboard, touch, reduced motion, 200% text, offline cold launch and failure states. Distinguish emulated from physical devices.

Commit focused changes and inspect the staged stat and whitespace. Push only feat/offline-training to origin. Return task ID, base and head SHAs, changed paths, contract revision, per-case observed results, commands and exit codes, limitations and rollback. Distinguish simulated paths from live behavior. The coordinator owns PR creation, shared status, review and merge. Stop before merge, deployment or the next packet. Never force-push or commit secrets.
```
