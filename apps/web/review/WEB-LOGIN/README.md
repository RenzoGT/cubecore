# WEB-LOGIN · Sign-in header, preferences and cube presentation

Base `13ae4f7dbd5b3f1107df2aeb222c8816a28593da` · branch `feat/login-preferences`.
Implements the founder decisions in `docs/harness/parallel.md` at planning commit
`60cb5b3f7251d2d25ab2238734317df226b0bc1b`. They supersede the pause control in
[UI-03](../../../../docs/design/studio/frontend.md#ui-03--animated-login-cube) and the
header theme choice in
[UI-04](../../../../docs/design/studio/frontend.md#ui-04--controls-matched-to-the-choice).
[AUTH-01–08](../../../../specs/authentication/README.md) behavior is unchanged.

![Before and after at 320 and 390 px](compare-mobile.png)

![Before and after at 1440 px](compare-desktop.png)

![Enlarged text, focus, error, Settings and Timer header](states.png)

Recordings of a first visit, including both language switches:
[light](first-visit-light.webm) and [dark](first-visit-dark.webm). They are filmed on a
stepped clock at 25 fps, so they show exact timing and say nothing about device speed.

## R3 · Order of a sign-in language press

Answers the P3 in the
[R2 retest](https://github.com/RenzoGT/cubecore/blob/26069afc13e6de699d26c688ca059cd8413c179c/docs/harness/reviews/web-login-r2-retest.md)
of `14a2ec34ef1ece6fa4ba5f669b06ddfba6c13164`. Code is in `93495ae`.

**Cause.** The flag on `/login` took a version when pressed but recorded it only after the
save returned. Until then Settings in another tab did not know about it. If both tabs read
the same instant, or the clock was set back, the later choice could get the lower version.

**Fix.** `reserveVersions` now writes the version it gives out to the shared
`cubecore-offline-preferences` record at once, before the save is sent. The new `reserved`
field holds the highest version given to any choice, so the next one is always above it. The
language itself is still recorded only after a successful save, so a refused press changes no
preference and keeps the page, the form and the retry message as before.

**Before and after.** `/login` in Portuguese and Settings in English share a context. The flag
chooses English and its real reply is held. Settings then chooses Português and gets the
listed status. After the old reply is released, two new `/login` and two new `/training`
visits follow, normal and with scripts delayed by one second. Times are ms to the first
frame, in that order. One language and one color were seen in each visit.

| Clock of the later choice | Settings answered | `14a2ec3` offline record, next HTML and frame | R3 offline record, next HTML and frame |
| --- | --- | --- | --- |
| Same instant, lower offset | 200 | en, en. 60 / 66, 43 / 39 | pt-BR, pt-BR. 39 / 65, 60 / 45 |
| Same instant, lower offset | 503 | en, en. 76 / 71, 62 / 49 | pt-BR, pt-BR. 85 / 53, 45 / 32 |
| Set back two minutes | 200 | en, en. 52 / 70, 77 / 58 | pt-BR, pt-BR. 45 / 65, 48 / 43 |
| Set back two minutes | 503 | en, en. 91 / 54, 57 / 51 | pt-BR, pt-BR. 70 / 67, 56 / 45 |

After 503 the pending Português stays pending through the late reply and both `/login`
visits. The first `/training` visit then stores it and clears the pending cookie.

The same case with a running clock, a refused press, and theme choices in two Settings tabs
with a tied or set back clock pass on both revisions. The "before" times come from the same
test with its ordering, language and paint assertions removed, because they fail there.

```sh
node --test-name-pattern "held language|refused language|look old" apps/web/tests/login-preferences.test.mjs "$tools"
```

## R2 · Saves that finish out of order

Answers the [R1 retest](https://github.com/renzogt/cubecore/blob/649b710b36fa91fbaf18cd0959a90de252f55f91/docs/harness/reviews/web-login-r1-retest.md)
of `7b714434755db606699468abe1a063b8791fe888`. Code is in `9f365b4`.

**Cause.** Every save wrote the same `cc-theme` or `cc-locale` and cleared the same pending
cookie. A browser applies `Set-Cookie` when a reply arrives, so an old reply undid whatever
another tab had chosen since. A check on the server cannot prevent this, because the reply
may already be on its way.

**Fix.** Each choice has its own cookie names and the newest version decides.

| Cookie | Written by | Meaning |
| --- | --- | --- |
| `cc-pending-theme.<version>` | The page, when the choice is made | Not confirmed yet |
| `cc-theme.<version>`, HttpOnly | The reply that stores that choice | Confirmed. The same reply clears its own pending cookie and older choices |
| `cc-theme` | Releases before versions | Still read. Older than any versioned choice |

`cc-locale` works the same way and shares nothing with the theme. A version is the device
time in microseconds, raised above the last one given out if the clock was set back. The
offline Timer record keeps a version for each preference too, so one tab cannot put back
an old value there.

> A probe must look for the newest `cc-theme.<version>`. After a late reply the jar can also
> hold the older `cc-theme.<version>`. It has no effect and the next theme save removes it.

A second defect surfaced in one tab. The reply to an older save rendered the page again and
repainted it with the older theme until the newer save finished. The tab now keeps its
choice.

**Before and after.** Stored Light on a light device. Tab one saves Dark and is held. Tab two
chooses System and gets the listed status. Then Dark is released and `/training` opens in a
new tab. Times are ms to the first frame, normal and with scripts delayed by one second.
One color was seen in each visit.

| Dark held at | System answered | `7b71443` next HTML and frame | R2 next HTML and frame |
| --- | --- | --- | --- |
| Reply | 503 | Dark, navy 71 / 48. Pending System lost | System, white 59 / 44. Still pending, then stored |
| Reply | 200 | Dark, navy 60 / 53 | System, white 46 / 51 |
| Request | 503 | Dark, navy 54 / 58. Pending System lost | System, white 57 / 63. Still pending, then stored |
| Request | 200 | Dark, navy 64 / 51 | System, white 44 / 47 |

`tests/preference-proxy.mjs` sits between Chrome and the production server and holds the real
reply with its `Set-Cookie` headers. The serial "two tabs" group has nine cases. Seven fail
on `7b71443` and all pass now:

| Case | `7b71443` | R2 |
| --- | --- | --- |
| The four rows above | Fail | Pass |
| Tab closes before its save is confirmed. The next page shows and retries the choice, and the late replies change nothing | Fail | Pass |
| Older language press on `/login` against a newer one in Settings | Fail | Pass |
| Older reply does not repaint its own tab | Fail | Pass |
| Theme from one tab and language from another, one held and one refused. Both survive, also in the offline record | Pass | Pass |
| Device clock set back. R3 repeats it with a tied clock | Pass | Pass |

```sh
node --test-name-pattern "older|outlives|keep each|look old" apps/web/tests/login-preferences.test.mjs "$tools"
```

## R1 · Review corrections

Answers the [independent review](https://github.com/renzogt/cubecore/blob/0db4cece93115c43c7f4555da70fa7c39d143d4f/docs/harness/reviews/web-login-review.md)
of `fd40b293a4fe63a0018557bd8b98776ca36f1cd7`. Code and tests are in `05d672b`.

**P2 · First online frame.** A choice made offline waited in localStorage, which the server
cannot read, so the page showed the older theme until it hydrated. The choice now waits in
a pending cookie, which R2 above gives a version. The next page request carries it and the
server writes it into the first HTML, on `/training` and `/login`. This needs no inline
script, hidden content or added wait.

![First online frame before and after, scripts still loading](first-frame.png)

Background colors seen from the first animation frame, in ms since navigation, on
production builds. Delayed runs hold every `/_next/static` script for one second.

| Offline change | Before | Before, delayed | After | After, delayed |
| --- | --- | --- | --- | --- |
| Unset to Dark, light device | white 69, navy 154 | white 83, navy 1,200 | navy 71 | navy 93 |
| Dark to Light, light device | navy 89, white 166 | navy 85, white 1,188 | white 92 | white 113 |
| Dark to System, light device | navy 75, white 157 | navy 59, white 1,127 | white 95 | white 57 |
| Light to System, dark device | white 87, navy 172 | white 61, navy 1,128 | navy 79 | navy 55 |

After the fix one color holds from the first frame. In every run `cc-theme` ended with the
new choice. After the fix the pending cookie was also gone. The "before" runs use the same
test with its color and HTML assertions removed, because they fail there.

**P3 · System fallback test.** Playwright's `no-preference` only removes its override, so
Chrome reports the host appearance. The test now covers three separate cases: a reported
Light or Dark, whatever the host reports, and a browser without the media query, which must
be light. A browser started with `--force-dark-mode` stands in for the reviewer's dark host.
Windows itself was not run.

## What changed

- **Sign-in header.** The mark stays left. One flag at the far right shows the current
  language and a press switches pt-BR and en. Its name states the action in the current
  language. The target is 44 × 44 px. Flags are inline SVG because Windows renders emoji
  flags as letters. A failed switch keeps the page as it was and explains how to retry.
- **Appearance.** System, Light and Dark appear only in Settings. No cookie means System,
  which tracks the device. Without an available preference the result is light. Existing
  `cc-theme` and `cc-locale` cookies are still read until a new choice replaces them. The server
  writes the theme and `color-scheme` into the first HTML, so nothing flashes.
- **Settings panel.** The only signed-in route is `/training`, so its toolbar opens a
  dialog with appearance and language. Timer focus hides the toolbar during inspection
  and solving. The dialog keeps Space away from the Timer and closes if inspection starts.
- **Saving.** A choice applies at once, then a server action stores it. Until that succeeds
  it waits in its pending cookie and pages already use it. It is sent again
  when the connection returns or `/training` next opens online. The existing
  `cubecore-offline-preferences` record still starts the offline Timer.
- **Cube.** Sune, a 320 ms hold, then the exact inverse: 14 turns in 4.4 s, about 3.2 TPS,
  with a quarter turn about Y. It rests solved at 4.46 s and never restarts in that page
  load. A hidden tab or offscreen artwork suspends it. Reduced motion, Save-Data, low
  battery, a missing renderer and a failed download keep the poster. A device that proves
  slow in the first 30 frames goes straight to the resting pose.
- **Form errors.** `LiveEntry` stores the error code instead of its text, so a visible
  error follows a language switch.

Training logic, records and sync are untouched. In `training-app.tsx` a language change no
longer reopens the local database, because language can now change on that screen.

## Review by hand

```sh
pnpm install --frozen-lockfile
pnpm --filter web build
pnpm --filter web start --hostname 127.0.0.1
```

| Screen | Steps | Expected | Data |
| --- | --- | --- | --- |
| Sign-in | Open `http://127.0.0.1:3000/login` in a new private window | Device appearance, Brazilian flag, one cube presentation that stops | Real build. Sign-in is closed because no provider is configured |
| Language | Press **Recupere sua senha**, type an address, press the flag | English page, US flag, address kept | Real cookie. Nothing is sent |
| System | Change the device or DevTools color scheme | The page follows without a reload | Real |
| Reduced motion | Emulate `prefers-reduced-motion: reduce` and reload | Static poster | Real |
| Settings | Run the WEB2 preview below, open **Controles do preview**, fill the demo sign-in, enter the code, then press the sliders icon below the product | Sistema, Claro, Escuro and language. Escape returns focus | Synthetic accounts. The preview does not persist choices |

```sh
tools=$(mktemp -d)
npm install --prefix "$tools" --no-package-lock --no-audit --no-fund esbuild@0.25.12 playwright@1.58.2 axe-core@4.11.1
node apps/web/tests/web2/server.mjs "$tools"   # http://127.0.0.1:4172
```

Settings on the real `/training` page needs a session. The automated suite opens it on the
production build with an intercepted synthetic identity peer.

## Results

Linux, Node 24.24.0, pnpm 9.11.0, Chrome for Testing, all viewports emulated. Every command
ran on `93495ae` and on a disposable merge of it with main
`e7d0f128c81821e735d6e89002507c0cc2cd8503`, which had no conflict, with the same results. The
commit after it changes only this file. The login suite ran alone.

| Command | Result |
| --- | --- |
| `pnpm install --frozen-lockfile` | Exit 0 |
| `pnpm check:specs`, `pnpm test:harness` | Exit 0. On the merge they ran inside `pnpm verify` |
| `pnpm verify` | Exit 0 |
| `node apps/web/tests/login-preferences.test.mjs "$tools"` | 33 passed |
| `node apps/web/tests/web1.test.mjs "$tools"` | 6 passed |
| `node apps/web/tests/web2.test.mjs "$tools"` | 12 passed |
| `node apps/web/tests/web2-ui.test.mjs "$tools"` | 8 passed, 1 optional capture skipped |
| `node apps/web/tests/motion/browser.test.mjs "$tools"` | 23 passed, in three parallel name groups |
| `pnpm --filter web test:training` files and `tests/motion/unit.test.mjs` | 69 passed |
| `node apps/web/tests/training/browser.test.mjs "$tools"` | 7 passed |
| `node apps/web/tests/training/be2-browser.test.mjs "$tools"` | 2 passed |
| `node apps/web/tests/post-drafts/browser.test.mjs "$tools"` | 5 passed |

R2 at `9f365b4` also ran on a disposable merge with WEB4-INT
`133fc9e5e56a710d264c7c78db4ebc041fa15235`. Not repeated for R3:

| Command | Result |
| --- | --- |
| Feed, community and composer `browser.test.mjs` under `tests/social` | 37, 54 and 18 passed |
| `node --test apps/web/tests/social/integration/unit.test.mjs` | 8 passed |
| `tests/social/integration/matrix.mjs`, real Go and PostgreSQL 17, synthetic identities | 10 of 10 scenarios |

| ID | Observed in `login-preferences.test.mjs` |
| --- | --- |
| UI-04 | Reported light and dark, live change, host appearance, and CSS without the media feature. Saved choices win with one background color from the first frame |
| UI-04 | 320, 390, 720 (1440 at 200% zoom) and 1440 px, plus 200% text at 320 and 390. Both languages and themes, axe, edges, shared row, target size |
| UI-04 | Keyboard and touch switching, focus kept, reload, filled form, visible error, failed request and retry |
| UI-04 | Settings by keyboard, persistence, System again, Escape and focus return |
| UI-04 | First online frame after an offline choice, failed saves, retry when the connection returns, a newer choice over an older pending one or one in flight, in one tab and in two |
| UI-03 | 14 turns, rate, solved end, under 5 s, no restart after 10 s, scroll, visibility or language changes, suspend and resume, poster fallbacks |
| UI-02 | Settings is hidden in inspection, cannot start an attempt and closes if one begins |

## Replaced expectations

| Old check | Replacement |
| --- | --- |
| WEB1 tab order through language and theme selects | Tab order reaches the flag, then the content. No theme field exists |
| WEB1 theme changed through the header | Saved cookie, plus the Settings tests above |
| WEB1 pause and resume | The presentation rests by itself within 5 s and stays still |
| WEB2 theme changed on the reset screen | No theme field exists there. Theme choice is tested after sign-in |
| Motion: flat animated cube with pause in economy mode | Static poster and a working form |

`tests/training/be2-fixture.mjs` holds the identity peer moved out of
`be2-browser.test.mjs` without changes, so both suites share it.

## Limits

- No physical phone, Windows, Safari, Firefox or screen reader run. Founder device testing
  is deferred to 80–90% of the MVP.
- A pending choice needs script-written cookies. Browsers that shorten their life, such as
  Safari with seven days, can forget a choice that stays offline longer. Not tested.
- The offline Timer stylesheet uses CSS `light-dark()` directly, as before. Engines without
  it (before Chrome 123 or Safari 17.5) are not covered there. The Next build converts it.
- Google and Apple buttons are absent because no provider works yet.
- A tab that is already open does not follow a choice made in another tab until it loads
  again. The next page always uses the newest choice.
- If site storage is blocked, a tied clock or one set back can make a new choice look old.
- If a sign-in tab closes after the browser stores the new language but before the page
  records it, the offline Timer can keep the older language until the next choice. Online
  pages are right. Found by reading the code, not reproduced.

## Note for WEB4-INT

Checked in R2 on the disposable merge with `133fc9e`, not changed here:

- The merge has no text conflict, builds, and passes the suites above. With real Go and
  PostgreSQL, the two-tab race also ended with System in the first HTML of `/feed`, for both
  503 and 200.
- **Blocker for S26 on social screens.** No social route mounts `SettingsPanel`. The first
  frame there is right, but nothing can be changed, and a pending choice stays pending until
  `/training` opens. Mount the panel with `usePreferences(initial, updatePreferences)`.
- `app/(social)/layout.tsx` passes only `locale` to `SocialApp`. It needs both values, and
  `SocialApp` must take its language from the hook. A language change must not change the
  scope key, or open drafts remount.
- Read preferences only through `readPreferences()` and store them only through
  `updatePreferences`. Send the version with `preferenceForm(change, versions)`, where
  `versions` comes from `reserveVersions(change)` when the choice is made.
  Without one the server treats the choice as newer than all it can see.
- `setTheme` and `setLocale` in `tests/social/integration/live.mjs` write names without a
  version. They work in a new context, but not after a choice made in the interface.
- The Timer toolbar holds Home, offline training, Sign out and Settings. At 320 px it wraps
  to two rows without overflow. Keep `[data-training-toolbar]` and the Timer focus contract.

## Rollback

Revert `93495ae` and the evidence commit after it to undo R3 alone. R2 ignores the extra
`reserved` field. Then revert `9f365b4` and `14a2ec3` to undo R2 as well. Revert all commits to undo the
task. There is no migration or dependency. Older code reads only the names without a
version, so choices made since then return to the defaults and must be made again. Leftover
versioned cookies are ignored.
