# CubeCore · Atlas motion walkthrough

[Watch the private demo](cubecore.mp4) · [Cover](cover.jpg) · [Validation](verify.test.mjs)

ATLAS-MOTION-WALKTHROUGH uses the assigned base `f8316be6cbeb3c932c2150735a961a1407b70810`. This is a scripted PT-BR design prototype for a returning member. All people, posts, times, likes, saves and preferences are fictional. It simulates a local commit and a separate 3×3 training attempt with inspection off. No login, API, database, persistent storage, video submission or official result is involved.

| Seconds | Route and review cues |
| --- | --- |
| 0–5 | N01 → H01. Orbit, Sune and inverse, logo travels into the header |
| 5–14 | H01 → H03 → H04 → H10. Refresh inserts Mio above Lu. Double tap, count, bookmark and momentum scroll |
| 14–27 | L07 → L08 → L07 → feed. Seven moves, one U2, original case and scroll restored |
| 27–41 | T01 → T14 → T16 → T17. Hold, release, 8.42 s in focus, stop, local save and record |
| 41–54 | P01 → S01 → S27 → back to H01. Switch to dark, retain the liked and saved post |

The [Atlas inventory](../atlas/inventory.md) and [opening rule](../atlas/transitions.md) guide navigation. [Studio](../studio/screen.html) supplies local Inter, icons, people, artwork and theme tokens. The [motion gallery](../motion/prototypes/README.md) supplies the Three.js renderer, springs and turn timings. The generator exposes CubeView from the existing bundle in memory. Recheck that adapter if the gallery is rebuilt.

## Reproduce

Run from the repo root on Windows with Node 24, pnpm 9.11.0, installed Chrome, FFmpeg and ffprobe on PATH. The existing sibling `../web4-c-review-tools` supplies Playwright 1.58.2 and esbuild 0.25.12. No installation or server is needed.

```sh
node docs/design/atlas-demo/render.mjs
node --test docs/design/atlas-demo/verify.test.mjs
pnpm check:specs
pnpm test:harness
git diff --cached --check
```

Rendering replaces the two media files. Chrome seeks a virtual clock in an offline page. JPEG frames flow through a backpressured pipe to libx264 with three encoder threads. No frame directory is used. For a source preview, pass up to six times in seconds to the renderer to receive a base64 JPEG strip on stdout. Browser and encoder builds can change output bytes.

## Evidence and rollback

Windows, Node 24.13.0, pnpm 9.11.0, Chrome 159.0.8154.113 and FFmpeg 9.1. The first review exposed overlapping Timer layers and a CSS-sized capture. The final render isolates the Timer and checks the native input dimensions. Measurement uses RGB because the grayscale conversion shifted white levels.

- 4/4 scoped tests passed. FFmpeg decoded 1,620 frames and headless Chrome reached `ended` offline at 54.00 s. One silent H.264 yuv420p stream at 1080 × 1920, 30 fps, moov before mdat, 10,985,242 bytes.
- Inspected the full-size cover and 30 decoded samples, including the logo flight at 4.83 s, refresh at 7.70 s, push at 14.16 s, U2 at 21.96 s, stop and save at 37.72 and 38.40 s, profile slide at 40.71 s and theme blend at 45.72 s.
- Repository checks passed for 122 files, 43 acceptance IDs and 4/4 harness tests.
- MP4 SHA-256 `86906cca57de71e3d72a30d42ecda28ee0e96d03d2e94b6c94402df2e09e52e1`.

The geometry check covers the forward LEARN-02 boundaries against the [54-facelet fixture](../../architecture/fixtures/sune-facelets.json). UI-01 and UI-02 are visual references. The clip does not establish live acceptance, input handling, authorization, sync, reduced motion or physical phone behavior.

Revert the single delivery commit to remove the renderer, tests, notes and media together. No migration, app change or data cleanup is needed.
