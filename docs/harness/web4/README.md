# WEB4 · From an offline solve to a social post

**[Feed refresh decision](../prompts/web4-a-r1.md).** Pull down from the top to reveal the interactive cube. No permanent reload button. Keep keyboard activation on focus. Only WEB4-A may merge e8b632c to use shared Motion now. INT preserves this single gesture owner.

[Board](../README.md) · [Boundaries](../contracts.md) · [Integration contract](interfaces.md) · [Review procedure](../review.md) · [Accepted BE4](../reviews/be4.md#retest-at-51a9109)

## Release plan

Four independent starts. Use the exact code base [488cbe3](https://github.com/RenzoGT/cubecore/commit/488cbe3bce7ba502245e564cc97547424740cbe2) for DATA, A, B and C. Read this planning revision separately. It includes no app changes. Use one isolated checkout per lane and never switch the root workspace. [WEB-MOTION passed R2](../reviews/web-motion-retest-2.md) and merged in a31eb22. Keep the module bases unchanged. The [React Native decision](../../adr/0007-mobile.md) retires the framework comparison.

| Task | Branch | Feature folder | Work | State |
| --- | --- | --- | --- | --- |
| [WEB4-DATA](../prompts/web4-data.md) | `feat/social-client` | `data/` | GraphQL client, session and media transport | [Accepted · b65fa17](https://github.com/RenzoGT/cubecore/pull/36) |
| [WEB4-A](../prompts/web4-a.md) | `feat/social-feed` | `feed/` | Feed, post detail and playback | [Accepted · 13ae4f7](https://github.com/RenzoGT/cubecore/pull/39) |
| [WEB4-B](../prompts/web4-b.md) | `feat/social-composer` | `composer/` | Private drafts, video upload and publication | [Accepted · 330201e](https://github.com/RenzoGT/cubecore/pull/43) |
| [WEB4-C](../prompts/web4-c.md) | `feat/social-community` | `community/` | Profiles, follows and interactions | [R3 accepted and merged](https://github.com/RenzoGT/cubecore/pull/46) |
| [WEB4-INT](../prompts/web4-int.md) | `feat/social-integration` | `integration/` | Authenticated app integration and end-to-end proof | [In review #62](https://github.com/RenzoGT/cubecore/pull/62) |

- With four slots start DATA, A, B and C immediately. With two, start DATA and B first to exercise the highest-risk path, then A and C. With one, follow DATA → B → A → C. No role waits for a sibling to start.
- DATA owns the real client. The UI lanes ship actual feature components with injected dependencies and standalone browser tests against typed fixtures. No fixture identity, bypass, fake publication or experimental route in the normal application. The existing Timer, app shell and login stay untouched until INT.
- Request early evidence from DATA for its typed exports, operation selection and media adapter. The coordinator compares them to [interfaces](interfaces.md) and the other lanes. If a mismatch arises, report the exact field and suggested correction. Do not silently invent GraphQL fields or modify a sibling branch.
- Merge independently accepted modules in order DATA → B → A → C, one SHA at a time, keeping them unmounted until integration. Recheck each new main and rerun affected checks. Document accepted revisions in the board. Do not merge a UI lane whose tests depend on an unmerged sibling.
- Release INT only after all four accepted heads and the independently retested WEB-MOTION are present in main. Coordinator pins a new exact base and issues the [integration packet](../prompts/web4-int.md). INT alone mounts routes, connects the actual timer, maps approved motion components, applies global navigation and configures the private media proxy. No integration against the rejected motion SHA. Do not claim WEB4 or G2 acceptance from module PRs.

## Ownership

Until INT, only edit the assigned child folder under each of `apps/web/features/social/` and `apps/web/tests/social/`, plus `apps/web/review/WEB4-<ID>/`. DATA also owns `apps/web/scripts/generate-social.mjs` and generated modules inside its folder. B alone may minimally extend `apps/web/features/post-drafts/` and its existing tests to resolve verified ready media and preserve retry state. Retain prior draft compatibility. Do not edit barrel exports in parent folders. Each lane owns scoped styles, localized PT-BR and English strings and its own fixture entry under its tests. No shared test ports. Bind loopback port 0 and use disposable profiles.

No phase-one changes to apps/web/app, shared auth or training, Next config, packages/ui, root scripts, manifests, lockfiles, generated training files, Go, design, CI or harness. Reuse installed tooling and existing UI. Coordinate any unavoidable dependency separately. No production network, deploy or billing. The coordinator opens one draft PR per branch and returns defects to the owner.

## Acceptance and risk

| Check | Module proof | Required integration proof |
| --- | --- | --- |
| SOCIAL-01 | B cold offline restart, no implicit submit | Timer → draft as A, close tabs, reopen offline, reconnect, inspect as B, no post |
| SOCIAL-02/03 | DATA grants and retries, B ready gate and preview, A projections | Authorized media only. Confirm once, drop response, retry same key, one post. DNF, +2, time alone, video alone, excluded fields and no forged official label |
| SOCIAL-04 | C reaction and comment state, A saved collection | Change and clear reaction, one-level reply, private save and refresh across surfaces |
| SOCIAL-05, PROFILE-01–06 | C follows and privacy, A stale cursor, DATA errors | Remove access and retry deep link, saved list, detail, comments, stale pages, poster and playback. Prove expiry of a previous grant. Include third actor and prior identity regressions |
| UI-01–04, TIMER-01–07 | All modules preserve input, accessibility and locale boundaries | Offline, multi-tab, account switch, timer precision, PB, reduced motion and prior sync defect on integrated build |

[Social acceptance](../../../specs/social/README.md) and [profiles](../../../specs/profiles/README.md) govern behavior. Verify existing coverage for server-only cases instead of duplicating server features. G2 still needs reviewed lessons and WCA from BE5/WEB5. A labeled local lesson fixture is allowed for the integration test only.

## Product boundaries

- The [approved designs](../design-social.md) govern layout. Actual [BE4 fields](../../../services/api/schema/posts.graphql) and [profile fields](../../../services/api/schema/profiles.graphql) govern available data. Discovery uses the server order. Do not advertise personal ranking or create fake activity.
- No author-post query, following list, profile photo upload, private message or notification feed in the released social schema. Do not approximate an author's posts by filtering a partial global page. Omit unavailable data and expose only honest unavailable states for retained navigation. Keep a clearly inactive inbox affordance until B4. Defer unsupported profile tabs, public PB claims, WCA data and lesson binding. Record each gap in the handoff.
- BE4-R2 is undecided. Do not expose a media library or reuse one video for different results. Retrying the same uncertain publication is required. No new server rule is implied. Keep provider deployment, real video hosting, cost benchmarking and other BE4 follow-ups separate.
- Use [motion decisions](../../design/motion/README.md#founder-decisions--2026-12-20) over older mocks. Preserve centered tabs. No competing animation system. Keep a stable static or accessible loading fallback until INT binds the approved components.

## Definition of done

Each executor supplies head SHA, diff scope, acceptance evidence, exact reproduction, exit codes, skipped checks, sanitized visuals when relevant, integration notes and rollback. Use Node 24 and pnpm 9.11.0, frozen install, pnpm verify and lane-specific tests. Build before browser suites. A local API run uses the [BE4 integration guide](../../../services/api/docs/posts-local-integration.md) with disposable PostgreSQL 17 and synthetic providers only. Report unavailable hardware and providers separately. Revert a defective module through a PR, preserving IndexedDB, pending writes and the offline shell. Disable public entry points before rolling back integrated adapters.
