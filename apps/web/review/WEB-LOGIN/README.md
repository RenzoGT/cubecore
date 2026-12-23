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

## R1 · Review corrections

Answers the [independent review](https://github.com/renzogt/cubecore/blob/0db4cece93115c43c7f4555da70fa7c39d143d4f/docs/harness/reviews/web-login-review.md)
of `fd40b293a4fe63a0018557bd8b98776ca36f1cd7`. Code and tests are in `05d672b`.

**P2 · First online frame.** A choice made offline waited in localStorage, which the server
cannot read, so the page showed the older theme until it hydrated. The choice now waits in
a `cc-pending-theme` or `cc-pending-locale` cookie. The next page request carries it and the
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
  `cc-theme` and `cc-locale` cookies keep their names, values and meaning. The server
  writes the theme and `color-scheme` into the first HTML, so nothing flashes.
- **Settings panel.** The only signed-in route is `/training`, so its toolbar opens a
  dialog with appearance and language. Timer focus hides the toolbar during inspection
  and solving. The dialog keeps Space away from the Timer and closes if inspection starts.
- **Saving.** A choice applies at once, then a server action stores it. Until that succeeds
  it waits in its pending cookie, which pages prefer over the stored one. It is sent again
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
ran on `05d672b` and on a disposable merge of it with main
`e7d0f128c81821e735d6e89002507c0cc2cd8503`, which had no conflict. Results match unless noted.
The commit after it adds this evidence and one line wrap in `lib/preferences.ts`. `pnpm verify`
and the login suite were repeated there.

| Command | Result |
| --- | --- |
| `pnpm install --frozen-lockfile`, `pnpm check:specs`, `pnpm test:harness` | Exit 0 |
| `pnpm verify` | Exit 0 |
| `node apps/web/tests/login-preferences.test.mjs "$tools"` | 17 passed |
| `node apps/web/tests/web1.test.mjs "$tools"` | 6 passed |
| `node apps/web/tests/web2.test.mjs "$tools"` | 12 passed |
| `node apps/web/tests/web2-ui.test.mjs "$tools"` | 8 passed, 1 optional capture skipped |
| `node apps/web/tests/motion/browser.test.mjs "$tools"` | 23 passed, in three parallel name groups |
| `pnpm --filter web test:training` files and `tests/motion/unit.test.mjs` | 69 passed |
| `node apps/web/tests/training/browser.test.mjs "$tools"` | 7 passed |
| `node apps/web/tests/training/be2-browser.test.mjs "$tools"` | 2 passed |
| `node apps/web/tests/post-drafts/browser.test.mjs "$tools"` | 5 passed |
| `node apps/web/tests/social/feed/browser.test.mjs "$tools"` | 37 passed, merge only |
| `node apps/web/tests/social/community/browser.test.mjs "$tools"` | 54 passed, merge only |

| ID | Observed in `login-preferences.test.mjs` |
| --- | --- |
| UI-04 | Reported light and dark, live change, host appearance, and CSS without the media feature. Saved choices win with one background color from the first frame |
| UI-04 | 320, 390, 720 (1440 at 200% zoom) and 1440 px, plus 200% text at 320 and 390. Both languages and themes, axe, edges, shared row, target size |
| UI-04 | Keyboard and touch switching, focus kept, reload, filled form, visible error, failed request and retry |
| UI-04 | Settings by keyboard, persistence, System again, Escape and focus return |
| UI-04 | First online frame after an offline choice, failed saves, retry when the connection returns, a newer choice over an older pending one or one in flight |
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

## Note for WEB4-INT

- R1 does not touch `training-app.tsx`. Trial merges of `05d672b` with
  `feat/social-integration` at `26c678929a6d1f7d0b7360341de2637af380353e` have no textual
  conflict. Nothing was built or tested on that combination.
- Any route that reads `readPreferences()` renders a pending choice in its first HTML. The
  social layout already does. Read `cc-theme` or `cc-locale` only through that function.
- Social screens need the same `SettingsPanel` with `usePreferences(initial, save)`. The
  hook sends a pending choice when it mounts. Without it, the page still shows the right
  theme and the choice stays pending until `/training` opens.
- Keep `updatePreferences` as the only writer of the stored cookies, because it also clears
  the pending ones. Keep `[data-training-toolbar]` and the Timer focus contract if the
  Settings button moves.

## Rollback

Revert `05d672b` to undo R1 alone, or both code commits to undo the task. There is no
migration or dependency. Stored cookies stay valid. Leftover pending cookies are ignored,
so a choice not yet saved is lost and must be made again.
