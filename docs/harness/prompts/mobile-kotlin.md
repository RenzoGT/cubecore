# MOBILE-KOTLIN · Kotlin + Jetpack Compose

[Common scope](../mobile-spike/README.md) · [Protocol](../mobile-spike/protocol.md)

```text
Build MOBILE-KOTLIN for https://github.com/RenzoGT/cubecore using Kotlin + Jetpack Compose.
Branch spike/mobile-kotlin. Own only experiments/mobile/kotlin/. Use app.cubecore.spike.kotlin as the Android application ID.
Fetch origin. Use the exact planning SHA in the dispatch message in a fresh isolated checkout, preserving existing work. Resume safely if your branch already exists. No other branch is a prerequisite.

Read AGENTS.md, docs/harness/{README,contracts,review}.md, specs/README.md, docs/product/prd.md and docs/adr/README.md. Your controlling assignment is docs/harness/mobile-spike/README.md and protocol.md in that same directory. Read the linked timer, social, motion and scoring references. Run node docs/harness/mobile-spike/check.mjs and use the exact supplied clips and cases.

Implement a runnable Android experiment, not a plan. Deliver all five slices: touch timer, real rounded 3D cube with Sune and inverse, local video feed, motion and transactional offline history. Keep the shared task conditions and measurement script identical to the other lanes. Use synthetic fixtures only. Do not modify existing apps, root workspace, shared dependencies, planning files or other experiments.

Build a native Android reference using Kotlin and Jetpack Compose. Pin the Gradle wrapper and dependencies. Show how event timestamps, recomposition, frame callbacks, persistent transactions and the player lifecycle interact. Keep Android-specific optimizations documented. Estimate the separate Swift/SwiftUI work by feature and identify portable assets and tests. Do not build a second iOS app or imply Kotlin results represent iOS.

Check local SDKs, device and build capabilities before claiming results. Use local project tooling and locked versions. Do not silently change global SDKs, accept license agreements, use paid services, sign with production keys or distribute builds. Continue source work and runnable tests when hardware is missing. Distinguish emulation from physical release runs. Never infer a benchmark from a debug preview. Do not reset another app or personal data.

Deliver the project, platform tests, repeatable runbook, evidence/report.md and evidence/results.csv under your assigned subtree. Include demo recordings or screenshots where possible, tool versions, actual commands and exit codes, reused and ported code, iOS implications, unmeasured metrics, blockers and the exact reproduction steps. Validate the shared fixture check, pnpm check:specs and pnpm test:harness from the root with Node 24 and pnpm 9.11.0, plus your framework tests and release build where available.

Use English for repository material, PT-BR for UI and the final report. Inspect staged paths, git diff --cached --stat and git diff --cached --check. Commit and push only spike/mobile-kotlin. Verify the remote SHA and report the task, base and head, paths, test evidence, rollback and open gaps. No PR, merge, force-push, deployment, store publication, provider setup or board edits. The coordinator owns review and comparative scoring.
```
