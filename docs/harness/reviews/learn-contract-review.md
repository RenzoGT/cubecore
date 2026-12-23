# LEARN-CONTRACT independent review

**Verdict: blocked.** Return BE5-LEARN-CONTRACT to the author of `docs/learn-contract-draft`. The read-only Algorithms entry point, stable lesson identity and per-member progress model are sound directions. BE5 and WEB5 still need shared rules for publishable content, adjusted drills, session loss on return and writes around withdrawal. LEARN-01 through LEARN-06 remain open for integrated acceptance.

## Revisions and scope

| Item | Commit | Evidence |
| --- | --- | --- |
| Reference main and report parent | `e7d0f128c81821e735d6e89002507c0cc2cd8503` | Tree `9afdfe8ae01f5c0d41dc4b07fb24f92b94956a94` |
| Proposal, confirmed against GitHub | `ee0b9dd3b5494c5a5ff4894f719eaf283dca7b45` | Direct child of reference main. Base plus proposal is tree `bd39bf31ea44b15c6eefada3fc4cb4b31ca1fc6c` and changes exactly six files under `docs/harness/proposals/learn-v1/`. |
| Assigned planning | `a56cd7f66d034033bfc040abb93192a9ba4d32f0` | Read the pinned round handoff. |
| Fetched planning | `638a32977b0aa20da709c272646f93ff2be1624d` | Only `docs/harness/round-handoff.md` changed. The delta updates review status and still pins Learn to `ee0b9dd`. The planning diff passed `git diff --check`. The contract and repository harness were run on the exact proposal tree. |
| Two-entry requirement | `9300fdb3ba175137ed890f5295cd9c8477430ddc` | Read `specs/learning/README.md` from that commit. Trilhas resumes and Algoritmos opens independently. Both use the same reviewed lesson. |
| Sune experiment | `4ea41924b8c40262242152c86778636e5ee55fd8` | Inspected the types, fixtures and demonstration report. Its slug-as-ID, single goal, access result and origin input need adaptation. Author browser counts are outside this review. |

The pinned proposal was tested in a clean detached checkout. The report uses its own checkout and contains only this file. Planning and the Sune experiment were consulted at their own revisions. The review has no WEB4-INT dependency. The preexisting dirty main checkout and Prisma files were preserved.

Sources reviewed include the working agreement, board, shared boundaries, review procedure, feature index, roadmap, PRD, service/storage/offline ADRs, role packets, Learn specification, cube architecture, posts-v1, be4-posts-1 and training-v1. The proposal and the experiment are available at their pinned revisions. [Proposal](https://github.com/RenzoGT/cubecore/tree/ee0b9dd3b5494c5a5ff4894f719eaf283dca7b45/docs/harness/proposals/learn-v1) · [Requested Learn entry points](https://github.com/RenzoGT/cubecore/blob/9300fdb3ba175137ed890f5295cd9c8477430ddc/specs/learning/README.md) · [Assigned handoff](https://github.com/RenzoGT/cubecore/blob/a56cd7f66d034033bfc040abb93192a9ba4d32f0/docs/harness/round-handoff.md) · [Sune experiment](https://github.com/RenzoGT/cubecore/tree/4ea41924b8c40262242152c86778636e5ee55fd8/apps/web/review/LEARN-3D)

## Blocking findings

### P1 · LEARN-R1 · Adjusted Sune lacks a complete drill handoff

The right-hand fixture uses seven moves with `U2` as move 6. The independently verified left-hand variant requires `U` before its seven counted moves. Starting at the shared setup and omitting this adjustment fails to orient the top. Applying it once orients the last layer with both lower layers intact and leaves a PLL. The common diagram depicts the state before the adjustment. The left-hand player's boundary 0 depicts the adjusted state.

**Reproduce.** Read Sune by UUID, select `left-hand` and build `drillIntent(lesson, { variantKey: "left-hand", moveIndex: 6, assisted: false, repetitions: 5, context: { kind: "CATALOG" } })`. Its setup and diagram equal the shared case fields, and it carries no adjustment. Compare `boundaries(lesson.case, lesson.case.variants[1])[0]` with `intent.diagram.facelets`. They differ. Apply the algorithm from each start with `packages/ui/src/motion/cube-model.ts` to see the distinct outcomes. The author's practice test exercises only `right-hand`.

**Required.** Specify which state the brief, fallback diagrams, Timer and stored repetition describe. Provide either the effective setup and corresponding diagram or the explicit adjustment with precise application rules. Keep the adjustment outside the counted algorithm moves and apply it exactly once per repetition. Pin the meaning of the selected variant and move in the return result. The observed helper returns only the lesson and move index. The caller still holds the variant in the input, so a typed result or an explicit input-retention rule can close this gap. Include vectors for both hands, duplicate intent delivery, two equal durations and regular 3×3 receiving a new scramble.

### P1 · LEARN-R2 · Session loss and drill authorization have gaps

Practice return correctly separates member-readable lesson content from the originating post. The post's current audience, relationship and block rules belong to BE4. A revoked post drops the link while the lesson stays open. A withdrawn lesson stays withdrawn even with a visible post. The proposal's return helper can still emit an authorized post link on a `LOCKED` screen after a lesson authentication failure. A post-only `UNAUTHENTICATED` also leaves the lesson open while the generation value stays unchanged. These results leave WEB5 to decide whether a session failure should close the whole return and clear its link.

**Reproduce.** Use a `POST` return with equal issue and current session generations. Resolve `post` with the synthetic post, and reject `lesson` with `UNAUTHENTICATED`. The result is `LOCKED` with `post.state=AVAILABLE` and the post UUID. Reverse the two answers so the post rejects with `UNAUTHENTICATED` and the lesson succeeds. The result is `LESSON` with the post state `UNKNOWN`. Separately, hold a previously fetched lesson, withdraw it on `LearnService` and call `drillIntent` on the held value. It still mints a new drill. The fresh withdrawn value is correctly refused.

**Required.** Define a closed result after authentication failure from either check and fence any retry by member and generation. Make the distinction between a confirmed post `UNAVAILABLE` and a transport failure explicit for real GraphQL responses. Specify the authorization point for starting a new drill, what counts as already in progress, and which offline grant and generation rules apply to finishing or reading a saved drill. Attribute local drill history to its owner and fence delayed writes and display on logout, expiry and A→B. Keep the originating post in ephemeral navigation state and out of durable drill records. Include both response orderings and a delayed start after withdrawal or an account switch.

### P1 · LEARN-R3 · The publication gate permits content that breaks the SDL

Both locales share one valid setup and algorithm in the fixtures. The checks rely on array lengths for much of the localized payload. `LearnVariant.label` is required by the SDL, and `LearnDiagram.kind` has a closed enum. A revision passing the gate can violate both. Blank required instructions and missing GUIDE section titles also pass.

**Reproduce.** Clone Sune revision 1 content. Delete `texts.EN.variants[0].label` and `fingerTip`, set the first English move group to `{ title: "", body: "" }` and set `diagram.kind` to `"UNKNOWN"`. `checkRevision("CASE", copy)` and `publish(id, 2, copy)` succeed. The English read emits an undefined label and the unknown diagram kind. For a GUIDE, replace the first Portuguese section with `{ body: "No title" }` and run the same gate.

**Required.** Validate complete shapes and every required localized leaf before publication, with explicit null semantics for optional projection fields. Apply the same rules to fixtures and the internal publication path. Validate paths and step titles for both locales too. Add negative vectors and validate the projected results against the actual composed GraphQL schema. The author's SDL shape test uses valid fixtures and a small parser.

### P1 · LEARN-R4 · Storage can change the meaning of published content and saved progress

The lesson-revision trigger rejected content edits, deletion and undoing a withdrawal in the disposable database. The surrounding catalog remains mutable. A pinned response reads slug, kind, event, category and case number from the live identity row. A path step's lesson can be retargeted under the same step ID, changing what its existing completion represents. A catalog current pointer can remain on a withdrawn revision. A direct revision insert with `content='{}'` passes the locale check because PostgreSQL permits a null `CHECK` result. The path text checks also admit arrays containing just the locale keys and objects with null translations.

**Reproduce.** Load the five migration Up scripts, `tables.sql` and the synthetic fixtures into an empty database. In a disposable transaction use the Sune UUID for `:sune` and its revision 1:

```sql
UPDATE learn_lesson_revisions SET withdrawn_at = now() WHERE lesson_id = :sune AND revision = 1;
SELECT l.current_revision, r.withdrawn_at
FROM learn_lessons l JOIN learn_lesson_revisions r
    ON (l.id, l.current_revision) = (r.lesson_id, r.revision)
WHERE l.id = :sune;
UPDATE learn_lessons SET slug = 'synthetic-renamed', category = 'PLL', case_number = 127 WHERE id = :sune;
UPDATE learn_steps SET lesson_id = :draft WHERE id = :beginner_step;
UPDATE learn_path_revisions SET texts = '{"PT_BR":null,"EN":null}' WHERE path_id = :beginner AND revision = 1;
INSERT INTO learn_lesson_revisions
    (lesson_id, revision, content, digest, reviewed_at, published_at)
VALUES (:anti_sune, 7, '{}', decode(repeat('00', 32), 'hex'), now(), now());
```

The pointer query still returns revision 1 with a withdrawal timestamp. Each other statement succeeds. Setting a position revision to `999` for a valid step also succeeds. The reference model independently exposes a never-published step as `WITHDRAWN` with its lesson UUID when a synthetic path references an unpublished fixture. The direct lesson query gives `NOT_FOUND`.

**Required.** Identify which invariants live in DDL, restricted writers or a transaction. Define the immutable identity fields and revisioned display fields. Protect stable step-to-lesson mapping, validate the published path membership and locale shape, and make current-pointer changes and withdrawals atomic with a defined lock boundary. Keep a saved position tied to the actual lesson revision. Specify how a removed step affects its previous completion, resume and replay. The contract can choose enforcement between storage and the only permitted write paths once the ownership and tests are explicit.

### P2 · LEARN-R5 · Write inputs and availability can yield divergent progress

`variantKey` and `mark` are nullable GraphQL inputs with no default. The model treats omission differently from explicit null without a documented policy. A missing GUIDE `variantKey` causes `INVALID_POSITION`, while an explicit null succeeds. After a lesson is withdrawn, clearing a mark via omission gets `LESSON_WITHDRAWN`. Explicit null succeeds. The same accepted operation replayed with omission then gets `ID_REUSED`. Also, position writes validate a supplied historical revision, while done and mark validate current lesson availability. That may be intentional for a pinned post, but a position mutation is a path action.

**Reproduce.** Save beginner step 1 with move 0 and omit `variantKey`, then send the same input with `variantKey: null`. Set Sune to `LEARNED`, withdraw it and try clearing with omitted and explicit-null `mark` at the same expected revision. For the availability split, publish Sune r2, withdraw r2 and leave r1 available by explicit pin. Save a new CFOP Sune position targeting r1. The write starts the path and reports a withdrawn position. Completing the same step returns `LESSON_WITHDRAWN`. A PATH drill return remains pinned at r1 and move 6 after r2 is published, while `learnResume` goes to r2, default variant and move 0.

**Required.** Define coercion and normalized receipt identity for omitted versus null inputs. Specify PATH revision behavior on save, resume and Timer return, including r1 available while current r2 is withdrawn. Define whether races with withdrawal allow a write that locked first, and how the service and publisher agree on that order. Name the exact stale-revision response shape. The existing GraphQL error presenter emits code and reason but has no `currentRevision` field. Training's typed rejection already carries it. LEARN should specify its own location and fixture.

## Additional observations and decisions

- **P2 · LEARN-R6 · BE4 UUID transition.** Logic and fixtures use UUID plus revision for posts and drafts, with a distinct stable slug for navigation and legacy reference material. Existing be4-posts-1 accepts a string and its explicit local integration fixture recognizes `333-oll-sune`. The proposed port recognizes the UUID only. An existing synthetic post with this slug will lose its lesson projection when the UUID-only adapter replaces the fixture. Before connecting the post flow, BE5 and WEB5 need the same cutover rule for legacy fixture posts, draft validation, preview and new requests. A fixture reset is viable if only disposable data uses the slug. Inventory persisted references before choosing a production compatibility policy. The authorizing post read remains separate. [BE4 wire contract](../../../services/api/docs/posts-contract.md)
- **P3 · LEARN-R7 · Resume and catalog edge cases.** Define a tie-breaker when two path saves have the same timestamp. The model's comparison always favors one operand on equality. The catalog searches alternate notation but displays the first variant, so matching only an alternate can produce an apparently unrelated card. A disclosure or detail link can wait if basic search remains usable.
- Editorial ownership, lesson licensing, beginner curriculum, two-look sets, expanded notation, favorites, recognition and spaced review can wait for their respective slices. Editorial review is required before publishing actual lessons. Offline lesson downloads and synced drills can wait. Keep new-drill authorization explicit and existing local training authority intact in the first release. Full solve records, leaderboards and stats take only eligible training-v1 records. WCA provenance stays in its separate slice.
- The proposal keeps done, position and learned mark independent. Skipping a withdrawn path step for completion while retaining it in the total is a product choice. It can stay provisional if acceptance avoids inferring completion from the fraction of done steps.

## Observed evidence

| Acceptance | Independent observation | Remaining verification |
| --- | --- | --- |
| Trilhas and Algoritmos | A fresh A and a fresh B could query Sune by OLL and notation, then resolve the same UUID and revision by slug. A stayed unstarted with no mark, done step, receipt or resume. After A explicitly paused a GUIDE in the beginner path, new lookups by both accounts preserved the entire model state and A's prior resume. The read surface has no Timer dependency, and the model owns no attempt collection. | Prove zero DB and client storage writes on the implemented query and navigation, including automatic visibility and pause handlers. |
| LEARN-01 | PT_BR and EN share the same setup, grip data and notation. UUID and slug are separate. Exact revision lookup and post adapter use the UUID in the proposal. | Real authenticated tagged post, UUID transition and editorial acceptance. |
| LEARN-02 | The existing cubie model independently matched all 54 stickers at each of eight right-hand boundaries and verified the reverse steps. `U2` was one move. All eight adjusted left-hand boundaries matched the proposal and reached the claimed orientation goal. | WEB5 rendering and physical grip. |
| LEARN-03 and LEARN-04 | The contract carries no camera, theme or speed state. The locale-neutral case geometry and shared notation support pure derivation. The adjusted left-hand boundary differs from the common diagram. | Renderer, fallback, reduced motion, keyboard, screen reader and touch. |
| LEARN-05 | The author's stand-in recorded five drills, including equal times, with five presentation IDs, one session for a redelivered intent and zero training operations. Its regular intent used a fresh synthetic scramble. Independent probes confirmed the regular envelope consists of contract, kind and event and found the left-hand handoff defect. | Real Timer durability, deduplication, per-account visibility, regular PB exclusion and fresh generation. |
| LEARN-06 | Model access probes covered offline return with zero resource calls, post revocation with the lesson intact, withdrawal with the post still visible, and delayed A answers discarded after switch to B. Separate probes reproduced the `UNAUTHENTICATED` and stale-intent defects above. | Real BE2 identity, revocation, client cache, local drill history and signed-media expiry. |
| Replay and storage | The same operation under A and B kept separate progress. Replaying A's accepted save after withdrawal kept its original applied revision, projected current availability and changed no rows in the model. PGlite enforced the member receipt uniqueness, cross-path step FK and member-delete cascades tested. | Concurrent PostgreSQL writers, withdrawal interleaving, receipt purge and integration with session revocation. |

Windows used Node `24.13.0` and pnpm `9.11.0`. All payloads were synthetic. Disposable probes imported the original proposal and the existing cubie model. The SQL probe ran in PGlite `0.4.3` with PostgreSQL `17.5` via WASM and a fresh in-memory database. The existing migration Up scripts were read as inputs and no migration files were changed. The Docker daemon was unavailable. The author reported a separate PostgreSQL 17.12 concurrency run. That run was outside this review.

| Command or check | Observed result |
| --- | --- |
| `git fetch origin` and `git ls-remote origin` for main, proposal, planning and report refs | Exit 0. Main and proposal matched. Planning advanced as described above. The report ref was absent before publication. |
| `git diff --check a56cd7f66d034033bfc040abb93192a9ba4d32f0 638a32977b0aa20da709c272646f93ff2be1624d` | Exit 0. Planning delta was one documentation file. |
| `git diff --check e7d0f128c81821e735d6e89002507c0cc2cd8503 ee0b9dd3b5494c5a5ff4894f719eaf283dca7b45` | Exit 0. Proposal delta was restricted to the assigned path. |
| `node --test docs/harness/proposals/learn-v1/contract.test.mjs` | Exit 0, 20 passed at the verified proposal head. |
| `node --test <scratch>/model-probe.mjs` from the proposal checkout | Exit 0, 11 passed. Defect probes assert the reproduced behavior and remain review findings. |
| `node <scratch>/sql-probe.mjs` from the proposal checkout | Exit 0. Applied all five Up scripts and the proposal SQL, loaded fixtures, and checked the statements and constraints above. |
| `pnpm check:specs` | Exit 0 on the proposal and on the report checkout. |
| `pnpm test:harness` | Exit 0, 4 passed on the proposal and on the report checkout. |
| `git diff --cached --check` | Exit 0 on the staged report. |

The GraphQL server, generated bindings, browser and device sessions, real identity, post/media integration, PostgreSQL concurrency across connections and the live Timer remain untested. The Sune demo was an experimental reference at its pinned revision. Passing documentation checks and reproducing defects in a model do not establish product acceptance.

## Correction handoff and rollback

> Update `docs/learn-contract-draft` and keep the change under `docs/harness/proposals/learn-v1/`. Resolve LEARN-R1–R5 and document the UUID cutover in LEARN-R6. Align README, SDL, fixtures, reference and SQL. Add regressions for both Sune variants, stale session and withdrawal interleavings, omitted/null writes, immutable catalog identity and bilingual publication. Return the exact head, commands and remaining limits for independent review.

Keep BE5 and WEB5 implementation gated on the corrected shared contract. The current review branch can be reverted with an ordinary revert of its single report commit if the review record needs to be withdrawn. The SQL probe used a disposable memory database, so there is no database rollback or application rollback for this review.
