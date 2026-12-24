# ATLAS-MOTION-WALKTHROUGH review

**Accepted at `89ea232f424b9af9d4213a14c5b422c1be8085ea`** as a private design demo. No blocking finding. Four P3 follow-ups remain. The verdict covers the video, cover and source only. It does not accept any product behavior or approve the Atlas proposals shown in it.

| Item | Revision |
| --- | --- |
| Target | [#112](https://github.com/RenzoGT/cubecore/pull/112) · `chore/atlas-demo` at `89ea232`, one commit, nine added files under docs/design/atlas-demo |
| Base | main `f8316be6cbeb3c932c2150735a961a1407b70810`, the direct parent of the target |
| Combination | Simulated merge tree `d824f3655b14b2fe5ca9be35f9adfd7a79cf83a7`, identical to the head tree. One set of runs covers both |
| Video | cubecore.mp4, SHA-256 `86906cca57de71e3d72a30d42ecda28ee0e96d03d2e94b6c94402df2e09e52e1`, matching the author's record |

## Findings

**P3 · The new-post highlight freezes, then disappears in one frame (9.00–9.50 s).** The hold list in render.mjs reuses one JPEG for `[9,9.5]`, but `social()` in timeline.mjs fades the highlight until 9.55 s. The left margin stays at RGB 250,249,239 from 9.00 to 9.47 s and is 251,253,253 at 9.53 s. At 9.40 s the source renders 255,254,254. The effect is faint, about 14 levels in blue. It also contradicts the comment and README statement that only identical holds are reused. No scoped test checks the hold list.

**P3 · The active tab line uses a color the Atlas replaced.** stage.css draws `.choices b:after` in `#ffbe17` in both themes. The Atlas token `tabMark` uses `#A86B00` in light. Its [coverage record](../../design/atlas/coverage.md) gives 4.4:1 contrast, against 1.7:1 for the earlier yellow. Seguindo and Posts show the old value in every light scene. Dark is correct.

**P3 · Differences from the Atlas frames are not listed in the README.** They do not make a false product claim, but a viewer comparing the two will notice them.

| Frame | Atlas | Video |
| --- | --- | --- |
| L07 | "Um canto amarelo em cima e um na frente", review date and version line | "Um canto amarelo virado para cima", no review line, different row icons |
| L08 | No progress track | Progress track added |
| T17 | "1.45 s mais rápido que o anterior", Ao5 11.21 | "Salvo neste dispositivo · 1.45 s mais rápido", Ao5 10.21, which matches P03 and S27 |
| S27 | "Usa claro se o aparelho não informar uma preferência" | "Usar o tema do aparelho" |
| P01, S01 | WCA badge, "3 pendentes" | Both omitted |
| Timer route | T14 is entered from T09 | README lists T01 → T14, although the armed state is shown |

**P3 · The last scroll has no visible cause.** One press on Início at 49.95 s returns to the feed at its saved position. At 50.62 s the feed scrolls to the top without another press or drag. The other movements in the clip follow an input.

## Acceptance against the assignment

| Criterion | Observed | Result |
| --- | --- | --- |
| Format | H.264 High, yuv420p, 1080 × 1920, 30 fps, 1,620 decoded frames, 54.00 s, 10,985,242 bytes, one stream, no audio, moov before mdat | Pass |
| Opening | Sune and inverse with orbit, solved cube flies into the header mark | Pass |
| Feed and refresh | Populated feed, pull and release labels, turning cube, Mio inserted above Lu | Pass, first finding |
| Like, save, scroll | Double tap, heart, 48 → 49, bookmark and toast, drag with decay | Pass |
| Sune | Seven moves with matching notation, labels and progress. U2 is one half turn. The case and feed scroll are restored on return | Pass |
| Timer | Red hold, green after 0.30 s, isolated focus screen, stop at 8.42, "Salvando…" before saved and record states. 9.87 − 8.42 = 1.45 | Pass |
| Profile, settings, theme | Slide, push, 200 ms blend, "Escuro" retained in Settings, like and save retained in dark | Pass |
| Ending | Feed fades to the brand on dark | Pass, fourth finding |
| Authenticity | PT-BR, edge to edge, no browser UI, captions or debug marks. Fictional people and an `.example` address. Touch appears as press states, with no finger marker | Pass |
| Cover | 1080 × 1920, sharp, taken from the feed at 6 s | Pass |
| Scope | No product app, dependency or existing file changed. No network request in the renderer | Pass |

## Evidence

Windows 10, Node 24.13.0, pnpm 9.11.0, installed Chrome and FFmpeg 9.1. The disposable export used hard links for large unchanged files and had no normalized difference from the target tree.

| Check | Result |
| --- | --- |
| `node --test docs/design/atlas-demo/verify.test.mjs` | 4/4, including full decode and offline playback to `ended` |
| `pnpm check:specs` | 122 files and 43 acceptance IDs |
| `pnpm test:harness` | 4/4 |
| Visual inspection | 54 samples at one-second intervals and 12 strips of 14 frames across the opening, refresh, like and save, push, solve, return, tab change, hold, stop, profile, theme and ending. Compared with Atlas panels H-1, L-2, T-3, T-4, P-1, S-1 and dark S-6 |
| Frame differences over all 1,620 frames | Static runs otherwise fall in expected pauses. The largest single step is the intended instant Timer change at 27.10 s |
| Source against video | 12 stills rendered in memory. Mean difference 2.7–5.1 of 255, highest inside the frozen highlight |
| Scrambles | Both 20-move sequences give the same 54 stickers in the Atlas and motion cube models |

The first `check:specs` run failed because the sparse export omitted linked images and review files. It passed after those files were linked. This was a review setup error, not a target defect.

## Limits

- The full renderer was not run, as instructed. Reproducibility rests on the 12 stills and the matching hash of the delivered file.
- The scoped browser tests ran through a local shim to the shared Playwright and esbuild packages.
- Playback was checked in headless desktop Chrome, not on a phone or in Safari. Pacing was judged from sampled frames and timings, not by a person watching the clip.
- GitHub CLI was unavailable. PR text, comments and CI status were not checked.
- The clip is scripted. It gives no evidence for gestures, storage, authorization, sync, accessibility or reduced motion.

## Rollback and follow-up

Revert `89ea232` to remove all nine files. No data or app cleanup is needed. The 11.4 MB of media stays in Git history after a revert.

The author can fix these together if the clip is rendered again:

1. End the highlight before 9.00 s or start that hold after 9.55 s. Check that each hold has the same state at both ends.
2. Use `#A86B00` for the active tab line in light.
3. List the intentional Atlas differences in the README and add T09 to the route.
4. Add a second Início press before the final scroll, or leave the feed at its saved position.

A new render changes the video hash and needs another check of the affected scenes. None of these items requires a new render before this revision is merged.
