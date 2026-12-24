# Parallel dispatch and founder acceptance

[Board](README.md) · [Preview policy](clickable.md) · [Roadmap](roadmap.md) · [Visual standard](../design/studio/frontend.md)

## Product decisions

These decisions supersede older conflicting mockups, preference defaults and login animation checks. They are requirements, not assertions about the current build.

- First visit follows System with Light fallback if no preference is available. Respect explicit saved choices. Offer System, Light and Dark only in Settings. Keep the signed-out header free of theme controls.
- Keep the 3×3 mark left. At the far right on its baseline show one compact flag button for the current language. Toggle between Brazil (pt-BR) and US (en) with one action. Localize the accessible action name, preserve the form and preference, provide keyboard focus and a 44 px hit area. Use consistent local artwork.
- No visible pause button on decorative login art. Proposed implementation is a single short sequence ending in a stable pose within five seconds. Retain valid moves, reduced motion and power-saving fallbacks. Lesson controls remain interactive.
- Prioritize Google and Sign in with Apple. Returning members with a valid federated proof should not routinely type email, set a password or enter an emailed code. Collect required onboarding information once. Keep password as a separate fallback, preserve account protections and require verified explicit linking. WCA remains a separate connection. Other providers are undecided. Do not display unusable provider buttons.
- Defer PWA installation work and founder device evaluation until roughly 80–90% MVP readiness. Continue mobile-first design and responsive checks now. Collect broader polish feedback during MVP use. [React Native](../adr/0007-mobile.md) is selected. Prepare the reuse map now. Keep the production app after web beta.

## Dispatch now

Base `13ae4f7dbd5b3f1107df2aeb222c8816a28593da`. Use isolated branches. These are assignments ready for dispatch, not started work. One independent reviewer per resulting change. No shared dependency, schema or service worker edits across these lanes.

| Packet | Branch | Exclusive output and first proof |
| --- | --- | --- |
| WEB4-C-R3-RETEST | docs/web4-c-retest-r3 | Review [R3](prompts/web4-c-fix-r3.md) at `bc6ac1a3deb1e7ced5aa883dcbcb9ff14100a3c0` against the old failure and simulated main. Report only |
| WEB-LOGIN | feat/login-preferences | Login, settings, preference defaults and related UI tests. Record first visit and saved choice |
| [DESIGN-ATLAS](design-atlas.md) | design/product-atlas | OpenPencil inventory, editable screens, settings, states and review batches |
| DEV-PREVIEW | chore/local-preview | tools/local-preview, isolated loopback launcher, synthetic sign-in, receipt and restart proof |
| AUTH-FED | spike/google-apple | services/api/internal/federatedtrial, provider decision and synthetic tests only |
| LEARN-3D | feat/sune-player | Independent learning player, seven moves and accessible fallback |
| WCA-IMPORT | feat/wca-fixture-import | services/api/internal/wcaimport, synthetic archive and replay tests |
| VIDEO-LAB | spike/video-capacity | tools/video-lab, synthetic benchmark and current cost model |
| TIMER-IMPORT | feat/timer-import-preview | Independent training-import preview, cancellation and replay tests without real writes |

## Integration order

After C approval, merge and repin WEB4-INT immediately. No dependency on the experiments. At the deferred WEB-PWA milestone, combine login and PWA in a disposable tree and repeat the launch, language, appearance, offline, logout and account-switch checks against the latest main before accepting both. The coordinator reconciles the integrated build with INT. Keep the local launcher separate from production.

Phone access requires a private secure origin and an approved staging or device setup. A desktop loopback URL is not a phone URL. Never publish fixture control endpoints. Check Android Chrome and iPhone Safari home-screen launch, safe areas, touch timing, inspection, keyboard, resume, offline save, reconnect and session cleanup. Record browser, device, revision and actual versus emulated results. Obtain owner approval before deployment or billing. Provider implementation follows contract review and explicit credential setup. Keep all B1–B8 outcomes open until verified.
