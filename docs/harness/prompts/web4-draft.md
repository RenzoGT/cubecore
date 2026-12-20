# WEB4-DRAFT · Private local drafts

Copy this prompt to the web executor. [Contract](../posts-v1/README.md) · [Cases](../posts-v1/examples.json)

```text
Implement WEB4-DRAFT for https://github.com/RenzoGT/cubecore on feat/private-post-drafts in an isolated checkout. Start from 164d4ef5465e9870edebbea697dd810da7816edf (accepted G1). Fetch origin. Read docs/harness/posts-v1/README.md and examples.json from origin/planning/posts-video via git show, or from main if merged. Record the contract SHA. Do not merge the planning or design branch into your work.

Read AGENTS.md, docs/harness/{README,contracts,review,web}.md, specs/{social,profiles,timer}/README.md, docs/product/prd.md, docs/adr/README.md and the approved Studio standard. Work only in apps/web. No shared lockfile, dependencies, product screens, styling, animation, backend, provider, GraphQL schema, network writes or shared board changes.

Deliver a tested library ready for WEB4 integration, with no new visible entry point. Use existing account and enrollment boundaries. Implement versioned device-local private draft create, list, resume, edit with optimistic concurrency and discard. Support empty text and a timer-linked draft. Reuse canonical scoring from training. Start without optional shares. Derive an explicit allowlisted preview candidate, excluding notes, private IDs other than the required attempt reference, session history, credentials and local media paths. Mark pending sync, stale attempts, missing fields and pending media as blocked. Treat DNF as a result. A time without video is an ordinary card. Only the future server may award Solve. Preview and reconnect never publish.

Use isolated IndexedDB storage without disturbing the existing training schema, service worker or queues. Store only opaque media references. No video bytes. Document rollback without clearing any database. Avoid inventing an authentication store or final API types.

Prove the local portion of SOCIAL-01 and privacy prerequisites for SOCIAL-02/03. Exercise actual browser IndexedDB offline restart with A, B isolation, switch during delayed reads/writes, logout, expiry, same-owner recovery, competing tabs, quota failure, unsupported versions, correction/deletion, DNF, +2 and removal of a selected field. Assert no new requests or automatic publishes. Keep fixtures isolated. Include runnable sanitized evidence and remaining integration gaps under apps/web/review/WEB4-DRAFT/.

Use Node 24 and pnpm 9.11.0. Run frozen install, pnpm verify, pnpm --filter web test:training, the existing training browser suite and new draft tests. Record exit codes and skips. Inspect staged diff and whitespace. Commit in English, push only feat/private-post-drafts and report base, head, contract SHA, paths, tests, limitations and rollback in Portuguese. Coordinator owns PR, status and merge.
```
