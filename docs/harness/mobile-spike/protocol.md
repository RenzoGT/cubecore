# MOBILE-SPIKE-01 · Evaluation protocol

[Assignment](README.md) · [Shared cases](fixtures/cases.json) · [Raw CSV header](results.csv)

## Controls

Record framework, toolchain, dependency pins, agent/model and effort, elapsed active work, retries and assisted steps. Model differences can affect quality. Do not equate an agent's first draft or speed with a framework's potential. Give each lane the same functional scope and one equivalent correction pass. No executor selects the winner.

Use release builds on the same physical mid-range Android device, OS, ABI, refresh rate (prefer locked 60 Hz), display scale, brightness, power mode and offline state. Record battery and thermal state. Close unrelated apps, cool between runs, warm each lane once and rotate order RN/Flutter/Kotlin, Flutter/Kotlin/RN, Kotlin/RN/Flutter. Use the same external measurement tool per metric and save its version and invocation. Do not record the screen during benchmarks. Collect separate visual evidence. Keep emulator, debug, profile and different-device numbers separate. Run only on dedicated test apps. No user data resets.

## Script

- Verify the actual implementation against the shared cases before timing. Check one stop, one pending write, inspection, early release, cancelled touches, PB on success only, offline restart, isolation and fake replay. Record each pass/fail with evidence. Include small and large viewport captures, both themes, reduced motion and interruptions.
- Cold start ten times per lane from stopped process with existing data. Time launch to first displayed frame and separately to interactive Timer. Report first install separately. Use the same Android startup trace or launch method for every lane. A splash frame is not readiness.
- Inject 100 deterministic start/stop intervals of 8429 ms into the actual timing logic using a test clock. Report raw errors, rounding and duplicates. Separately perform 30 device trials at rest and 30 immediately after leaving an active feed. Record event-to-handler delay where clock domains are comparable. Never subtract unlike clocks. For a physical accuracy claim use an independent calibrated input fixture or high-speed recording with its uncertainty. Synthetic tests alone cannot establish physical latency.
- Three repetitions each. Run cube continuously for 60 s. Feed for 60 s, one forward swipe every 2 s bouncing at list ends, starting at post 1. Test 20 navigation cycles Timer → Cube → Feed → Timer. Use the same gesture timing. Count frames and missed deadlines, report p50/p95/p99 frame time, jank percentage and observed refresh rate per scenario. Capture video first frame latency, stalls and simultaneous active players. Record total process PSS at idle, peak during playback and after 30 s idle. Include native allocations. Prefer Android frame timeline and process memory tools across all lanes.
- Energy: three 15-minute unplugged runs, repeating 60 s cube, 60 s feed and 60 s timer idle five times per run. Prefer measured mWh with identical instrumentation. Battery percentage alone is descriptive, never a scored energy estimate. Report temperature and throttling. No supported meter means unmeasured.
- Report comparable arm64 release APK bytes with the same media, and installed bytes separately. List app-owned source, generated code and dependencies separately. For each feature record actual reused modules, adapters, ports and platform-specific code. A translation or shared JSON fixture is not executable code reuse. Note iOS plugin support, untested native bridges, expected Swift work and build/maintenance risks.

## Decision

Run the same scripts again centrally for comparable finalist numbers. In each lane copy the [CSV header](results.csv), one row per run and metric. Use measured, simulated, missing or failed as status. Missing values stay empty with a reason. Include raw samples and sanitized trace references. Use nearest-rank percentiles and median of repeat summaries. Do not pool devices.

Hard gates: correct timing and scoring vectors, no duplicate or lost confirmed writes, no cross-account leakage, real 3D and actual video playback, responsive input, restart offline and no reproducible crash. A failed gate requires correction before selection. Missing physical evidence means provisional.

| Criterion | Weight | Evidence |
| --- | ---: | --- |
| Timer integrity and responsiveness | 25 | Clock path, input delay, jitter, correctness under load |
| Cube, motion and video | 20 | Frame deadlines, stalls, fidelity and accessibility |
| Offline reliability | 15 | Transactions, restart, failure and replay isolation |
| Startup, memory, energy and size | 15 | Release measurements including both clips |
| Maintenance and reuse | 15 | Shared logic, testability, bridges, dependency and upgrade cost |
| Android and iOS delivery | 10 | Reproducible builds and separate remaining iOS effort |

Coordinator scores each criterion 0–5 with linked evidence. 0 means demonstrated failure, 3 meets the common baseline, 5 demonstrates a material advantage across repeated measurements. Intermediate grades require rationale. Total = sum(weight × grade / 5). Publish gaps instead of treating missing evidence as zero or redistributing weight. Treat small differences inside run variability as ties. Rerun close results with the same model and hardware before deciding. Validate finalists on iPhone before a cross-platform commitment. If separate native clients remain competitive, commission a Swift/SwiftUI reference first. Record the final decision in a later ADR.
