# Delivery roadmap

[Current board](README.md) · [Scope decisions](../product/prd.md) · [Original delivery sequence](../engineering/beta.md) · [Six feature specifications](../../specs/README.md)

The two-week demo is an estimate. Schedule by evidence and dependencies. Keep the eventual social hub, learning, practice and competition features visible even if the demo starts with one event.

## First demonstration

The next parallel tasks are [BE3](backend.md#be3--durable-training-sync) and [WEB3-INT](web.md#web3-int--connect-identity-and-training). Check [UI-01–04](../design/studio/frontend.md#product-ui-rules) during web review. G1 still requires integrated account isolation and durable sync before social publishing.

| Target window | Coordinated work | What Renzo can verify |
| --- | --- | --- |
| Days 1–3 | BE1 and WEB1 in parallel. Start BE2 and WEB2 when their dependencies clear. Check WCA access requirements, mail quotas and video limits | Independent service boot, anonymous denial, two themes and the first signed-in viewer once integrated |
| Days 4–7 | BE2, WEB2, BE3 and WEB3. Prioritize G1 | Two accounts stay separate. Five offline attempts synchronize exactly once |
| Days 8–11 | After WEB4-DRAFT, start [BE4 and WEB-MOTION](be4-web-motion.md) together. Full WEB4 follows the reviewed social contract | Timer draft becomes a video post only on confirmation. Removing a follower revokes access |
| Days 12–14 | BE5 and WEB5. Review G2 on desktop and phone | Post → Sune → practice → return. Source and age of an official result remain visible |

If capacity is tight, reduce lesson and event breadth. Keep privacy, timing, access checks, explicit consent and safe writes. Carry unverified provider and device checks as named blockers.

## First month and full MVP backlog

The coordinator breaks each item into scoped packets and acceptance cases before assigning it. The backend team owns server behavior and data. The web team owns client behavior and device evidence. Expand the existing feature specs where they do not yet cover a row.

| ID | Scope | Exit evidence |
| --- | --- | --- |
| B1 | Recovery, onboarding, profile controls, account deletion, age and consent policy | AUTH-09, failed recovery testing, retention policy and removed-account checks |
| B2 | Timer event catalog, Ao12/50/100, PBs, session statistics, charts, notes, inspection options, csTimer and CSV, backup and export | TIMER-08, duplicate reimport, round-trip fixture, separate event rules and opt-in public statistics |
| B3 | For you, Explore, hashtags, mentions, communities, notifications, post editing and media limits | Authorized pagination, privacy changes, blocked members, duplicate notification and moderation checks |
| B4 | **MVP private messages**, contact permissions, reporting, blocking and review | SOCIAL-06 and SOCIAL-07. Test a third account, blocked sender and report reviewer. Decide younger-member contact policy before broad access |
| B5 | Beginner-to-sub-30 path, reviewed CFOP library, trainer, alternative methods and community tutorials | Revision approval, practice history, accessible fallback, clear editorial labels and withdrawn cases |
| B6 | Live WCA linking, official events, results, rankings, calendar, news and refresh | Real staging consent, full import timing, attribution, corrections, outages and rescheduled or cancelled competitions |
| B7 | Profile progress, goals, optional streaks, achievement rules and main puzzle per event | Private defaults, opt-out, anti-spam, evidence and revocation rules |
| B8 | Installable web beta, support, feedback and operational readiness | Real phone cold start, credential recovery, safe uploads, [restore and capacity checks](../infrastructure/hosting.md), budget review and rollback rehearsal |

## Decision register

| Decision | Evidence to collect | Until resolved |
| --- | --- | --- |
| Credentials and offline grant | [Identity trial](../adr/0004-identity.md), delivery limits, expiry, reset and revocation | Use test adapters. Keep provider and grant lifetime provisional |
| Hosting and encoding | [Nine cost scenarios](../infrastructure/costs.md), peak RAM, disk, database growth, WCA staging, clip throughput and restore time | Local services only. Review monthly total with Renzo before provisioning. Prefer Terraform after selection |
| WCA access | [Official sources and attribution](../architecture/wca.md), registration, callbacks and import coverage | Label fixtures. Keep CubeCore sign-in independent |
| External beta | Privacy, abuse handling, retention, consent, quotas and support owner | No outreach or publication from the work packets |
| Native mobile | Measure PWA usage, storage reliability, touch timing, background sync and secure session needs | Run [MOBILE-SPIKE-01](mobile-spike/README.md) alongside web development. Compare Android first and validate iOS separately. Reuse GraphQL and scoring fixtures. Prioritize native work after web beta |

Revisit paid coaching and advanced analysis, expanded equipment collection and competitive experiences after the core loop is validated. Keep billing, group messaging and broader rollout out of the initial demo.
