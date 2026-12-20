# WEB4-DRAFT review and visual dependency

Accepted for local storage and projection. [Contract PR](https://github.com/RenzoGT/cubecore/pull/23) 585aff3 merged as 01229dc. [Web PR](https://github.com/RenzoGT/cubecore/pull/24) ba11be1 merged as 51d4476. Both started from G1 164d4ef. The observed merge trees matched the expected trees. Both PR workflows passed. See the [executor report](../../../apps/web/review/WEB4-DRAFT/README.md) for reproduction and rollback.

## Coordinator evidence

- Node 24.13.0, pnpm 9.11.0, Windows Chrome 159. Frozen install, pnpm verify, training unit tests (54), draft browser tests (5), training browser tests (7) and isolated identity browser tests (2) passed. Early launches before dependencies and the Next build completed failed. All suites passed once the prerequisites were present.
- Verified real browser IndexedDB restart offline, zero draft network requests, member changes during asynchronous work, optimistic edits, failure recovery, selected fields, penalties, averages and stale attempts. Code changes cover apps/web/features/post-drafts, training database and scoring, draft tests and evidence. Keep both stores on rollback.
- Only local SOCIAL-01 and portions of SOCIAL-02/03 are covered. No production composer, uploads, real provider, social API, physical phones or end-to-end publication. Multiple accumulated +2 penalties are blocked from preview in this revision. Resolve representation in BE4 before widening coverage. Do not silently flatten the penalties.

## Design dependency

[PR #22](https://github.com/RenzoGT/cubecore/pull/22) at 9e18951 corrected all four earlier findings. Checked F02/F05, F08, 21 and 12/23 in both themes. Preview is mandatory and processing stays private. Use the same caption and audience through composer and preview in integration, even though the sample screens show separate examples.

The 804 sequence cases, four harness tests and 80-file spec check passed. Chrome opened the gallery in both motion preference modes. The cube lab forced a 564 px document width at 320, 390 and 430 px. Desktop fit at 1440. [Return to design](https://github.com/RenzoGT/cubecore/pull/22#issuecomment-7893371596) for responsive retest. Generated shader whitespace also triggers diff checks. No OpenPencil edit round trip or production animation test. Full WEB4 awaits the reviewed BE4 SDL and visual handoff.
