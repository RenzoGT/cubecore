# A reviewed case from a video

An author manually attaches a reviewed case revision. A viewer opens it, studies the initial grip and practices it with a physical cube. Start with [Sune](../../docs/architecture/cube-3d.md). The [prototype](../../docs/design/cube-3d/index.html) illustrates playback. The product still needs the lesson query, navigation and session handoff.

Resolve a lesson by ID, revision and locale. Keep the exact setup, variant and orientation on the practice session. Never infer physical execution from a timer. Preserve the original post as an optional return path.

## Acceptance tests

| ID | Action | Observable result |
| --- | --- | --- |
| LEARN-01 | Open a tagged post in either supported language | Both render the same reviewed setup and solution. Display the selected locale and grip |
| LEARN-02 | Advance Sune through all seven moves, including U2, and step backwards | Each boundary matches the [54-facelet reference](../../docs/architecture/fixtures/sune-facelets.json). U2 occupies one step |
| LEARN-03 | Orbit, reset view, switch theme and change playback speed | Only camera, surfaces and timing change. Selected move and logical colors stay intact |
| LEARN-04 | Disable WebGL or request reduced motion | Preserve readable notation and step diagrams. Practice remains reachable without animation |
| LEARN-05 | Practice repeatedly, then switch to regular 3×3 | Drill history stays separate from full-solve PBs. Regular timing requests a new scramble |
| LEARN-06 | Withdraw the lesson or revoke the originating post while the viewer is offline | Reauthorize on return. Remove inaccessible links while retaining the viewer's independent local history |
