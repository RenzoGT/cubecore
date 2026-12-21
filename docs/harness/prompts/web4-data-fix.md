# WEB4-DATA · Review corrections

[Independent report](https://github.com/RenzoGT/cubecore/blob/f3c38342adeb54b0de97ac4a781f94b50654f053/docs/harness/reviews/web4-data.md) · [Original scope](web4-data.md)

```text
Resume WEB4-DATA for https://github.com/RenzoGT/cubecore in an isolated checkout. Fetch origin, verify the remote head, preserve existing work and follow AGENTS.md, the harness, the original WEB4-DATA packet and be4-posts-1. Read the separate review with git show f3c38342adeb54b0de97ac4a781f94b50654f053:docs/harness/reviews/web4-data.md. Do not merge planning or sibling branches. Keep the accepted 488cbe3 baseline. No server, shared auth, composer, community or feed changes.

Correct WEB4-DATA on feat/social-client from 393905b37bbb5ab89ef47b567d10f23bb76dfd54. Keep the exclusive paths of the original packet and do not merge main.

R1 (P1). Make Profile.followers pageable. In apps/web/features/social/data/social.graphql give query Profile its own selection with optional $followersFirst: Int and $followersAfter: String bound to followers(first:, after:). Keep ProfileFields for the mutations. Regenerate twice, confirm identical output and --check. profile({ handle }) must behave as before. Document the method signature in apps/web/review/WEB4-DATA (bindings.md and the C row of the operation table) and remove the pending note.
Add a multi-page case to apps/web/tests/social/data/local.test.mjs: more than 20 accepted followers plus pending requesters on one owner, walk followers with first 10 until hasNextPage is false, assert every accepted follower exactly once and no requester, continue from the default page cursor, and assert INVALID_CURSOR for another viewer's cursor and for a followRequests cursor. Remember that BE2 allows 10 sign-in mails per source address per 15 minutes. Add a unit case that the encoder sends both new variables.

R2 (P2). Do not reject a just-issued media grant or upload capability on the device clock alone. Return the grant and leave enforcement to the server, or compare expiresAt with the response Date header. Add unit cases with the device clock two minutes ahead and behind.

R4 (P3). Add SELF_FOLLOW and the relationships INVALID_INPUT reason to the reason list with a unit case.

Rerun frozen install, generator checks, the data unit, local and browser suites, pnpm verify and pnpm --filter web test:training. Update the README with the new head, commands and exit codes. Push only feat/social-client and report the new head in Portuguese.

For R1 preserve nullable followers and privacy, prove continuation and report the exact typed signature for C. For R2 retain malformed-date, origin, credential and access checks. Document the expiry contract for consumers with a skewed clock. Do not extend the server-issued lifetime. The feed uses local time for leases and the composer checks preview expiry separately. Record any cross-module gap for INT. R3 belongs to INT measurement. Do not change the session lock in this correction.

Use Node 24 and pnpm 9.11.0. Record actual commands, skips and limitations. Keep real provider credentials out. Simulate integration with current main without merging it into the task branch. Check git diff --cached --check, commit in English, verify the remote SHA and return results per finding in Portuguese. No force push, deployment, board edits, PR or merge.
```
