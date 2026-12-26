# WEB4-INT-R14-VISUAL

Independent Windows Chrome review of [#103](https://github.com/RenzoGT/cubecore/pull/103) and the [#152 recovery feedback](https://github.com/RenzoGT/cubecore/issues/152). Review branch `docs/herdr-11-r14-visual` starts from `4b7dd11523fae4022bb8f90d1ae1d928985c1968`. The planning revision is `83e6eaad66f269641bbd23cb2a8d4c6171b1b79b`. [Packet](https://github.com/RenzoGT/cubecore/blob/83e6eaa/docs/harness/prompts/parallel-after-r5.md) · [Board](https://github.com/RenzoGT/cubecore/blob/83e6eaa/docs/harness/README.md) · [Handoff](https://github.com/RenzoGT/cubecore/blob/83e6eaa/docs/harness/round-handoff.md)

## Acceptance by revision

| Revision | Independent visual verdict |
| --- | --- |
| Published candidate `5f0a136fe6920d36281f70db55f85925443a4646`, tree `e95d94f94e78999978dee64bfefa1c320f60afa5` | **Pass for the #152 recovery feedback and the qualified Windows Chrome first presentations.** |
| Candidate combined with `4b7dd11523fae4022bb8f90d1ae1d928985c1968`, tree `22edf62afe21e4e30def49470b9a1537bc1e22c6` | **Pass for the same scoped behavior** with the schema-8 API. |

This review covers the exercised portions of AUTH-07, AUTH-08, TIMER-07 and SOCIAL-01. Full #103 integration acceptance, G2 and release remain outside this verdict. The T3c hold for a genuinely restored private document remains in effect.

## Recovery and unconfirmed tabs

For each tree, a dedicated profile entered through the established synthetic fixture and used the normal product controls to record a 13.371 s Timer attempt, complete one Learn step and save a private Drafts caption. The neutral return tab was a same-origin test page outside the CubeCore client. The local relay cut off viewer and sign-out requests before forwarding while the workstation stayed connected. The initiator used the normal Timer sign-out and Retry controls. This models API reachability loss.

**P2 from R13 cleared on both revisions.** The pending-server text appeared after loss. It survived one Retry that the relay dropped before forwarding. With the relay restored, the next Retry returned `200` after about 60 ms on head and 10 ms on the combination. The notice cleared in the same Timer view, with `Treino bloqueado` visible by the end of the 2.6 s observation. The unconfirmed-tab warning stayed through recovery and through native reloads of Learn, Timer, Drafts and Composer. Closing the neutral tab through Chrome's native close control cleared the warning on both trees. The three private peers remained closed on return and after reload. The neutral-tab control demonstrates that acknowledgement of server logout and confirmation of local closure are distinct outcomes.

| Native recovery capture | Head frame | Combined frame |
| --- | ---: | ---: |
| Loss, pending notice and unconfirmed-tab warning | 660 | 657 |
| Retry with relay still unavailable, both messages remain | 504 | 500 |
| Connected Retry, warning remains and pending notice clears | 538 | 536 |
| Neutral peer closed, Timer still locked and warning cleared | 694 | 693 |

The contact sheets `head-recovery.png` and `combined-recovery.png` are backed by the `*-transport-closure-*.json` captures and the relay's `*-transport.jsonl` records. On native return while the relay was unavailable, Learn showed load-failure feedback, and Timer and Drafts showed access-failure feedback. The observed first frames contained no progress, time or draft caption.

## Protected first presentations

Native actions used the dedicated Chrome tab strip and Back and Forward controls. The immediate and delayed signed-in tab controls used open tabs. For delayed controls, the relay added 1,250 ms to each ordinary viewer request. A separate held-logout control delayed forwarding by 2,550 ms. Window Graphics Capture (WGC) reported presented pixels with QPC timestamps, active-tab samples and foreground and exposure checks. Each accepted run passed a synthetic one-refresh marker check in a dedicated profile. Chrome `159.0.8154.113` ran on Windows in pt-BR and dark theme at 180 Hz. The retained frames are 450 × 325 pixels at half scale.

The first selected frame on all six immediate and all six delayed signed-in returns was neutral. The delayed controls eventually restored the Learn completion, Timer best time and Drafts caption after the corresponding viewer responses. During held logout, Learn and Timer first displayed access checks, and Drafts first showed the public splash on both trees. Those frames preceded forwarding the logout by about 2.01 to 2.44 s.

| First frame index, zero-based, in Learn / Timer / Drafts order | Head | Combined |
| --- | --- | --- |
| Signed-in tab, immediate viewer response | 67 / 71 / 68 | 68 / 70 / 69 |
| Signed-in tab, delayed viewer response | 69 / 71 / 70 | 69 / 70 / 68 |
| Tab return during held logout | 83 / 120 / 160 | 85 / 119 / 159 |
| Tab return during API loss | 82 / 71 / 70 | 71 / 70 / 73 |

For signed-in Back and Forward into the private URLs, all six actions on each revision fetched new `200` documents with `no-store`. The first frames showed the Learn and Timer access checks or the neutral Drafts shell. Delayed viewer confirmation preceded owner content. Native Back and Forward during held logout also fetched new documents, and the first retained product frames showed the checks or neutral shell while revocation was pending. The relay recorded zero GraphQL mutation requests in the reported navigation intervals after fixture setup. This is local request metadata. Server commit ordering and adoption are outside the visual result.

| First frame index for native history, in Learn / Timer / Drafts order | Head | Combined |
| --- | --- | --- |
| Signed-in Back to the private URL | 78 / 73 / 72 | 73 / 73 / 70 |
| Signed-in Forward to the private URL | 74 / 72 / 74 | 74 / 74 / 73 |
| Back to the private URL during held logout | 107 / 237 / 366 on the isolated repeat | 104 / 235 / 368 |
| Forward to the private URL during held logout | 110 / 242 / 373 | 108 / 241 / 372 |

During held Back and Forward the reported frames preceded forwarding by about 0.84 to 2.32 s. Their first-frame brackets were foreground and unobscured, with about 5.5–5.6 ms between samples. Some traces had gaps away from those brackets. The first head held-Back run missed a refresh in the Drafts bracket. The isolated repeat qualified the three first-frame brackets. The combined held-Forward qualifier missed cadence on its first attempt and passed on its second. The conclusion covers the qualified brackets and the frames retained around them.

## Separate source and unit review

- The Timer shares its existing device-gate fence for each write, changes pull and snapshot page. It checks the captured generation as the request leaves, checks again before consuming the result and retains the operation ID if work remains queued. The fence runs through dispatch. A request already sent can still commit on the server. [Transport](https://github.com/RenzoGT/cubecore/blob/5f0a136/apps/web/features/training/graphql-transport.ts#L244) · [Gate](https://github.com/RenzoGT/cubecore/blob/5f0a136/apps/web/features/training/database.ts#L47)
- The Timer rechecks the persisted gate during account refresh and clears only the pending-server indication once the gate records an acknowledged, empty member. The local closure check still requires an answer from the open views and a matching document count. The neutral standby tab is a useful independent control for that warning. [Timer](https://github.com/RenzoGT/cubecore/blob/5f0a136/apps/web/features/training/training-app.tsx#L205) · [Acknowledgement](https://github.com/RenzoGT/cubecore/blob/5f0a136/apps/web/features/training/training-session.ts#L42) · [Closure](https://github.com/RenzoGT/cubecore/blob/5f0a136/apps/web/features/web2/open-views.ts#L369)
- The scoped suites for integration dispatch and behavior, Timer GraphQL transport and Timer units passed **94/94 on each source export**. They are separate from the native observations. Directional coverage includes the dispatch race from the R13 P1, discarding a late reply and retaining queued operation IDs. The author reports a real-API G1 run and the expanded browser matrix. Treat those as author evidence. [R14 author record](https://github.com/RenzoGT/cubecore/blob/5f0a136/apps/web/review/WEB4-INT/README.md#r14--timer-sync-under-the-device-gate-and-the-notice-after-a-sign-out) · [R13 functional review](https://github.com/RenzoGT/cubecore/blob/e627880/docs/harness/reviews/herdr-11-retest-r13.md) · [R13 visual review](https://github.com/RenzoGT/cubecore/blob/eb2e52b/docs/harness/reviews/herdr-11-r13-visual.md)

## Build, fixture provenance and checks

- A clean `git merge-tree --write-tree` in the scratch object store produced `22edf62afe21e4e30def49470b9a1537bc1e22c6`. The head and combination were exported into two disposable checkouts. The web tree `9b6509afae54ed928f5c4880a5e5367455924970`, packages tree `359e54baab62f92b38a5672bfa3e474acef82935` and lockfile blob `ae724bbce283679b20a5773193cbf0d3c218a6f5` match across both. No planning commits were integrated.
- One independent Next.js 16.3.0 production build served both revisions. It used Node `24.13.0`, pnpm `9.11.0`, the existing dependency closure, `NEXT_PUBLIC_CUBECORE_TRAINING_CONTRACT=be3-training-2` and `CUBECORE_GO_ORIGIN=http://127.0.0.1:45871`. The build ID was `u5cHS1DX4BD-mLmFy16vo`. The SHA-256 of BUILD_ID was `3718f62fd278785068de60da26283a465466d1ee4baa8ee9f7d99fe29649373` and the routes manifest SHA-256 was `8d227b094fbb313d48f13823f32f9dd1cbb21c11aff4c84914d241e09b0a7a1a`. The author's retained build has matching recorded source pins. Its build ID, three named manifest hashes, build log and `api12.test.exe` hashes matched the record. The 434-file aggregate matched `6eab24feea8bafa7ab8220cd02f16116e8990647e467895a8a242709edaf4d4e`, excluding `trace` and `trace-build`. Its runtime used a different local origin. Only the independent build served the runs here.
- The API trees match the independently built R13 inputs. Head `a26e7f58b927fa03174742c71746fbf2806ea9c0` used the test server with SHA-256 `dc4e70bcf1535d661f361864f8f598bc86e6046646e84ba3733f8e69f6a8df82`. Combined `48f2b04f54c68065efdbed11b29e004fa1307e41` used `47e88b0b308def0ed490b0db1506cadef9937110d5d1bcb61360f3126350e66f`. Both publisher binaries also matched the R13 hash record. The test servers used separate databases in our disposable PostgreSQL 17.12 cluster. Schema 7 was checked for head and schema 8 for the combination. The Learn catalog was seeded through the normal local fixture publisher. Relay, API, fixture controls, web and PostgreSQL listened only on dedicated loopback ports 45870, 45871, 45872, 45875 and 55874.
- `pnpm check:specs` passed with 124 files and 43 acceptance IDs. `pnpm test:harness` passed 8/8. Scoped ESLint and production build TypeScript passed on the shared web tree. The initial sandbox asset build and PostgreSQL launch failed on Windows access restrictions. Their isolated retries succeeded. The first Chrome launch under the sandbox exited before a window could be qualified. The dedicated interactive retry succeeded. The first copied history helper retained its previous relay port for native address entry. Those history attempts were excluded and the port was fixed before repeating the flows.
- Local evidence is under `.next/r14-visual/history-evidence/`. It includes the window-only PNGs, capture and relay metadata, summaries, fixture versions, hashes and command logs. The pre-build free space was 6,789,627,904 bytes. Capture and fixture setup checked the 1 GB test floor. After the run, the four disposable databases and the dedicated Chrome profiles were removed. All five dedicated listeners were confirmed closed. The report is the only tracked deliverable.

## Limits, rollback and author follow-up

- **P1 acceptance gap for T3c on a genuinely restored private document.** Keep conflicting issuance and adoption, older issuers and callback or cookie-setting paths disabled where unqualified. Deployment and live providers stay disabled. The run used one synthetic owner per tree and ordinary local navigation. Genuine retained private history, other browsers, older clients, physical devices, screen readers, conflicting adoption, offline re-enrollment and production are outside the evidence. A fresh response with `no-store` does not qualify restoration. [T3c and release order](https://github.com/RenzoGT/cubecore/blob/e846554/docs/harness/proposals/offline-owner/README.md#proposed-training-v1-contract-text)
- The web author should preserve the independent warning during server recovery and use this evidence for the scoped #152 feedback fix. Carry forward the unqualified first-presentation path as a release constraint. A separate ordinary-path qualification or independently verified refusal is needed before enabling conflicting issuers or adopters. The Timer enrollment dispatch and requests already sent before local retirement remain separate follow-up boundaries. G2 remains pending.
- Rollback before integration is to leave the candidate held. If feedback needs to be withdrawn after integration, revert `91be859f996367ebacba63b63ee64bb4c82a4306` through the coordinator. That brings back the stale recovery notice. Preserve the Timer dispatch fence in `8d251f4` unless separately reverting that fix and holding the affected sync path. Both fixes are client-only. Preserve account partitions, pending operation IDs and drafts.
