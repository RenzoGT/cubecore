# Technical feasibility · Evidence log

18 December 2026 · Windows · Tests ran in a disposable directory outside the repository. These are results for a small Next.js test page and public WCA reads. CubeCore itself has no integrated player, offline timer or WCA connector yet.

| Question | Result | Remaining uncertainty |
| --- | --- | --- |
| Can a practice case be generated and checked? | **Yes** · Sune setup, inverse and order passed in the puzzle engine | Expert editorial review and case recognition |
| Can Next.js render the player? | **Yes** · Local production build, visible player and playback to a solved cube in desktop Chrome | Mobile GPU, gestures, accessibility and memory |
| Does the default client import generate a scramble in this build? | **Failed** · Worker entry could not load its relative dependencies | Check each bundler upgrade against the same browser test |
| Can it work without a CDN? | **Yes** · Separate local worker bundle and lazy-loaded player passed | Replace the temporary integration bridge with a typed adapter |
| Can it reopen after closing the browser offline? | **Yes in this test** · Two offline launches, five synthetic attempts retained in IndexedDB | Real authentication, storage eviction, device lifecycle and full synchronization |
| Can we identify a WCA data release and read upcoming events? | **Yes** · Public metadata, Brazilian and global listing queries succeeded | Production use agreement, live OAuth, real TSV import and corrections |

## Practice engine

Tested Node 24.13.0, [cubing 0.66.1](https://registry.npmjs.org/cubing/0.66.1), Next.js 16.3.0, React and React DOM 19.2.0, Turbopack production mode and esbuild 0.25.12. Browser automation used an isolated headless Chrome 159.0.8154.108 with software graphics allowed. The actor used synthetic data only. No personal browser profile was used.

- Constructed `R U R' U R U2 R'` with [Alg](https://js.cubing.net/cubing/alg/). Its inverse printed as `R U2' R' U' R U' R'`. For a half turn, U2 and U2' reach the same state. The inverse changes the solved state, applying the lesson solves it and the transformation order is six.
- Three Node calls to [randomScrambleForEvent](https://js.cubing.net/cubing/scramble/) for 333 took about 157, 25 and 9 ms in one run. Each sequence changed the solved state and the inverse restored it. One call each for fto, 333fm and 333mbf returned an algorithm. These observations cannot establish randomness quality, official compliance, end-to-end event scoring or latency targets.
- The [TwistyPlayer](https://js.cubing.net/cubing/twisty/) test passed the setup as an inverse and played the seven moves. Compare the visible faces and progress bar in the [starting frame](evidence/sune-start.png) and [final frame](evidence/sune-end.png). These are test screenshots, separate from the [design studies](../design/identity.md).

## The packaging failure and working alternative

A minimal App Router client page dynamically imported `cubing/twisty`, `cubing/puzzles`, `cubing/alg` and `cubing/scramble` on button press. The unmodified Next production build passed. The 3D view rendered, but the browser failed to instantiate the module worker. The trace included a file URL and a missing relative chunk under `/_next/static/media/`. The emitted worker entry had no adjacent dependency at that URL. See [failure screenshot](evidence/worker-failure.png) and [upstream bundler discussion](https://github.com/cubing/cubing.js/issues/323).

**Working experiment.** Leave the lesson imports in Next. Put a small browser module exporting the scramble operation and the distribution's worker entry through one additional build. Keep the worker entry's expected basename, all relative chunks and WASM loaders in the same versioned directory. This was the effective build command in the disposable project.

```sh
esbuild scramble.js node_modules/cubing/dist/lib/cubing/chunks/search-worker-entry.js \
  --bundle --platform=browser --splitting --format=esm --target=es2022 \
  --outdir=public/vendor/v0661 --entry-names=[name] --minify --legal-comments=eof
```

The test entry imported `randomScrambleForEvent` from `cubing/scramble` and exposed just that function on a temporary browser global. The page loaded the resulting module script from the same origin on demand. A browser run blocking external requests rendered the player, generated a 3×3 scramble and completed the animation. The generator emitted 27 JS files totaling 1,216,558 bytes on disk. This is the full generated directory, not initial transfer size.

For production, expose a typed adapter with a single initialization promise, an error state and a fallback. Keep the internal worker path in one build step. Assert it exists at the pinned version and smoke-test the output in a fresh browser before each upgrade. Use a content-versioned directory and release manifest. Include license notices, review dependencies and preserve the corresponding source for covered files. Do not depend on live CDN availability, hard-code generated chunk hashes or patch the library in place.

## Offline experiment

1. A minimal service worker cached the neutral demo URL plus local Next and generator JS. Chrome reported 52 cached requests. This deliberately broad cache is suitable for a tiny isolated page only.
2. Closed the tab, switched the browser context offline and opened a new tab. The navigation came from the service worker. The player rendered and generated five more distinct 3×3 scrambles. See [offline screenshot](evidence/closed-tab-offline.png).
3. Repeated the test with a fresh persistent test profile. Registered the worker online, closed the entire browser, then launched it with the same test profile and offline mode enabled. The page reported offline, navigation came from the worker and the engine generated a scramble after restart.
4. Generated five more distinct scrambles. Wrote five synthetic durations of 8, 9, 10, 11 and 12 seconds plus five pending operation IDs in a single IndexedDB transaction across two stores. Closed and relaunched the browser offline again.
5. Read back **5 attempts, 5 distinct scrambles, 5 pending operations and a trimmed average of 10.00 s**. This tested a small calculation for that vector. No physical solve, timing input hardware, real user session or server acknowledgement was involved.

Reuse the [timer acceptance tests](../architecture/timer.md) on physical Android and iOS devices. Test a lost acknowledgement, a second account, storage pressure, interrupted updates, backgrounding and real imports before claiming dependable offline training. Never cache an authenticated page using the test worker's blanket strategy.

## WCA public checks

Read-only HTTPS requests on 18 December 2026. Counts and example IDs below describe one snapshot. Tests should validate structure and invariants rather than freeze these counts.

| Request | Observed result |
| --- | --- |
| [Export metadata](https://www.worldcubeassociation.org/api/v0/export/public) | Release `v2.0.2`, `2026-12-18T00:30:15Z`. The compressed TSV was advertised at 392,156,813 bytes, about 374 MiB. Read the metadata and README only |
| [Brazil, page 1](https://www.worldcubeassociation.org/api/v0/competitions?country_iso2=BR&start=2026-12-18&end=2027-04-30&page=1) | HTTP 200, 10 items. GoldenSquareShopping2027 listed 13–14 February 2027 and included both `fto` and `clock`. VIIIRecifeOpen2027 listed 30–31 January |
| [Brazil, page 2](https://www.worldcubeassociation.org/api/v0/competitions?country_iso2=BR&start=2026-12-18&end=2027-04-30&page=2) | HTTP 200 with an empty array. The reader must check length before indexing |
| [Worldwide, page 1](https://www.worldcubeassociation.org/api/v0/competitions?start=2026-12-18&end=2027-04-30&page=1) and [page 2](https://www.worldcubeassociation.org/api/v0/competitions?start=2026-12-18&end=2027-04-30&page=2) | HTTP 200, 25 each. Headers reported 465 total, 19 pages and next links. Both sides of the page boundary included 20 March. Pagination by last date alone can skip items |

The data validates the need for a dated event catalog, a local results projection and independent calendar pagination. It does not establish a freshness guarantee. See [WCA source contracts and attribution](../architecture/wca.md). No OAuth app was registered, private API called, full archive downloaded or competition updated.
