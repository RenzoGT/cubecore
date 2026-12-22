# Clickable releases and parallel work

[Board](README.md) · [Full scope B1–B8](roadmap.md) · [Social integration](web4/interfaces.md) · [Review](review.md)

## What runs today

At main `13ae4f7`, the production web build can exercise Go sessions and PostgreSQL training writes with the test-only identity provider. Follow the [G1 runbook](../../apps/web/review/WEB3-INT/README.md) and [local server guide](../../services/api/docs/training-contract.md#local-integration-server) on that revision. Keep API, database, provider control and preview on loopback. Use synthetic accounts and clips. The normal login has no live provider.

In a local Chrome smoke test the founder launcher created a synthetic session, enabled offline training and saved a 3×3 attempt with inspection disabled. Manual sync returned training receipts and zero pending operations. The launcher is a temporary local QA helper outside the application and Git. This check did not repeat offline recovery or verify physical devices.

Feed and composer run independently against fixtures. Community is a separate synthetic preview with an unresolved session invalidation finding. These screens do not share posts. The typed client and Go service exist, but the signed-in social journey is still pending.

## Start together

Proposed assignments, not active implementation claims. Pin each new experiment to the reviewed main above. Keep separate branches and tests. The coordinator assigns shared files once and refreshes bases after reviews.

| Owner | Independent work | First thing the founder can test |
| --- | --- | --- |
| Community executor, then independent reviewer | Continue [C R3](prompts/web4-c-fix-r3.md) on its existing branch. Retest pending requests and stale results across session loss | Switch users during a profile request and verify that no prior content or action survives |
| Integration QA | Package the temporary workflow as a reproducible development command under tools, with startup checks, shutdown and a disposable database. Prepare two-account smoke tests against BE4. No product routes or embedded credentials | Start one local dashboard, time an attempt, sync, reopen and confirm its history |
| Learning web | Isolated Sune viewer and practice fixture with the approved rounded cube, step, pause and reduced motion. Keep the Timer shell untouched | Play a sequence, step back and retry |
| WCA backend | Isolated fixture importer and tests for mapping, attribution, freshness and idempotency. No live access, shared schema edits or account linking yet | Inspect a sample result with source and timestamp, explicitly marked as a fixture |
| Infrastructure | Exercise synthetic clip limits, failed uploads and cleanup locally. Record capacity and cost assumptions without provisioning services | See a failed clip retry without publishing or duplicating a post |

## Critical path and handoff

1. After C passes independent review and merges, pin fresh main for [WEB4-INT](prompts/web4-int.md). One owner wires routes, session boundaries, media proxy and the Timer handoff. QA can run the first connected slice while the owner finishes the next.
2. Show a private Timer draft, preview and explicit publication to a second account's feed. Then test follower removal, video denial, retry and logout. Keep simulated processing visible. A preview does not clear a release gate.
3. In parallel with INT, approve BE5 lesson and WCA contracts separately. Integrate the isolated work behind those contracts. Validate G2 from a video to Sune practice and back on desktop and phone.
4. Continue all B1–B8 goals. Group B1/B4 around identity and safety, B2/B7 around training data, B3 around discovery, B5/B6 around learning and official data. Run B8 device and operations checks throughout. Require explicit owner approval before external beta.

At every usable increment, provide the exact revision, working link or startup command, test account instructions, a short click path, expected saved state, fixture boundaries, reset instructions and unverified behavior. Keep the last working preview available during review. Collect founder feedback before final polish. Reforecast after the first connected publication using observed review and integration time.
