# MOBILE-SPIKE-01 · Android framework comparison

[Delivery board](../README.md) · [React Native](../prompts/mobile-rn.md) · [Flutter](../prompts/mobile-flutter.md) · [Kotlin](../prompts/mobile-kotlin.md) · [Protocol](protocol.md) · [Results header](results.csv)

**Experiment only.** Compare three implementations of the same slice on Android. The web/PWA beta stays first. No framework is selected. BE4 and WEB-MOTION remain independent. Kotlin is the Android reference. Its delivery cost excludes a future Swift/SwiftUI client. No Android measurement proves iOS performance.

## Dispatch

Use the same planning commit containing this packet in three isolated clones or worktrees. It descends from [16f8b61](https://github.com/RenzoGT/cubecore/commit/16f8b618788d83c545c21f6135d17d0594729d6c). The earlier commit lacks the fixtures. Pin the SHA from the coordinator message. Keep the branch and project folder paired.

| Task | Branch | Sole writable project subtree | Android application ID |
| --- | --- | --- | --- |
| MOBILE-RN | `spike/mobile-rn` | `experiments/mobile/rn/` | `app.cubecore.spike.rn` |
| MOBILE-FLUTTER | `spike/mobile-flutter` | `experiments/mobile/flutter/` | `app.cubecore.spike.flutter` |
| MOBILE-KOTLIN | `spike/mobile-kotlin` | `experiments/mobile/kotlin/` | `app.cubecore.spike.kotlin` |

All three may run concurrently. Coordinate physical-device sessions sequentially. Do not modify the root workspace, shared packages, lockfile, approved design, web, API or harness. Keep each experiment standalone with its own dependency locks, release instructions, tests and evidence. Do not make a production app or merge experiment trees into main by default. Coordinator reviews pinned heads in draft PRs and records the decision separately. Reverting the planning change removes the harness reference only.

## Shared vertical slice

Build an installable Android app, PT-BR, light and dark, with Timer, Cube and Feed destinations. Start at Timer. Match [Studio](../../design/studio/frontend.md), [social](../../design/social/README.md) and the [motion decisions](../../design/motion/README.md#founder-decisions--2026-12-20). Use synthetic local accounts and content only. Never link a production session. No cloud, paid builds, external services or new backend work.

1. **Touch timer.** Follow [timer rules](../../architecture/timer.md) and [training-v1](../training-v1/README.md). Use fixed test scramble R U R' for parity, clearly marked as a fixture. Inspection starts on release. Full focus immediately, with logo above and clock centered. Hold 300 ms, release to start, next valid press stops. Early release keeps inspection running. Ignore extra pointers, cancelled holds and trailing release. Support no-inspection mode. Timestamp from a single monotonic domain before rendering, independent of refresh or animations. Preserve raw integer milliseconds. Show a point for decimals. Test inspection thresholds, stacked penalties, DNF, edits and Ao5 from [cases](fixtures/cases.json).
2. **Real 3D.** Rounded 3×3, actual layer rotations and state updates. Sune, hold 800 ms for this experiment, exact inverse at 3.5 turns/s. Verify solved state and interruption. Support pause, resume, hidden state, static fallback and system reduced motion. No video, GIF or flat transform as the normal renderer.
3. **Feed.** Use all 12 supplied posts in order. Play the two bundled clips alternately, muted and looping. One active player at a time. Pause offscreen and in background. Use one post per viewport and snap vertically for repeatability. Show the 3×3 time, source Timer, Solve and author. Support like via button and double tap, and local bookmark. Fixtures do not prove real video delivery or social authorization.
4. **Motion.** Same cube loading state after 400 ms of actual work, PB gold glow only after durable save, like and bookmark feedback, page slide except immediate Timer. Use a separately labeled test control for fast and slow loads. Never delay launch to show a loader. Respect accessibility and keep numeric results still.
5. **Offline.** Use local SQLite or a native wrapper. In one transaction save the attempt and a pending operation with independent IDs partitioned by synthetic owner. Restore history and statistics after process death without network. Lock until fixture enrollment, switch A to B and back, simulate a failed write and an interrupted solve. Replay twice after a simulated lost acknowledgement with an isolated fake peer. No duplicates or false success. Do not claim live sync.

Cover the local parts of [TIMER-01–07](../../../specs/timer/README.md) and UI-01–04 where present. No need for registration, WCA, video capture, lesson catalog, live sync, production auth or an iOS build to complete the Android prototype.

## Fixtures and delivery

Run `node docs/harness/mobile-spike/check.mjs` before testing. Bundle unchanged files from [fixtures](fixtures/cases.json) via a reproducible local copy step. Do not commit duplicate binaries. The two silent H.264 clips are local derivatives of [CubeCore's web fixture](../../../apps/web/tests/web2/art/solve.webm), looped with offsets 0 and 1 s, 1280×720, 30 fps and 12 s each. Both must be included in size measurements.

Deliver source, reproducible setup, platform and dependency versions, unit/integration tests, a release build command, an installable local artifact path and checksum if built, evidence/report.md, evidence/results.csv and a per-feature reuse table. Keep APKs, signing material, local SDK configuration, generated caches and personal traces out of Git. Use only disposable local signing for test installs. If the toolchain or device is missing, complete portable work and specify the exact remaining commands. No fabricating results or substituting browser results for native measurements.
