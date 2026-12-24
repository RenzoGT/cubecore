# CubeCore · Product atlas

Every screen, state and setting of the MVP in one editable OpenPencil file. Deferred frames and one concept have their own pages, apart from the MVP. Interface text is in Brazilian Portuguese and all people, times and events are fictional.

**Renzo approved R2.1 as the frontend visual reference in [PR #53](https://github.com/RenzoGT/cubecore/pull/53).** Use the [inventory](inventory.md) for screen IDs and the [frontend standard](../studio/frontend.md) for implementation and motion. Historical review labels describe the design submission. Open policies, proposals and deferred work keep their status in [coverage](coverage.md). The [Learn entry points](../../../specs/learning/README.md#learn-entry-points) were requested after the artwork was delivered.

| Read | To find |
| --- | --- |
| [What changed in R2](previews/r2/README.md) | Community creation, first access, coming back, protected path and visual adjustments |
| [What changed in R1](previews/r1/README.md) | Ten before and after comparisons |
| [CubeCore-Atlas.fig](CubeCore-Atlas.fig) | Components, variables and named frames |
| [Inventory](inventory.md) | Each ID with its entry, exit, status, source, acceptance cases and frame node |
| [Settings](settings.md) | Options, default, effect, persistence, permission, failure and way back of each setting |
| [Navigation](navigation.md) | How the screens connect |
| [Access transitions](transitions.md) | Every exit of sign-in, sign-up, recovery, age, guardian link and deletion, with its condition |
| [Coverage](coverage.md) | Decisions by ID, what is covered and what was measured |
| [Batch 1 gallery](previews/batch-1/README.md) | Navigation, sign-in, onboarding and settings |
| [Batch 2 gallery](previews/batch-2/README.md) | Feed, posts, composer, profile, search, communities, messages, reports and appeals |
| [Batch 3 gallery](previews/batch-3/README.md) | Timer, sessions, statistics, import, export and sync |
| [Batch 4 gallery](previews/batch-4/README.md) | Learn, WCA, goals, achievements, support and privacy |
| [Deferred gallery](previews/later/README.md) | Community management, review queue and shared summaries, after the MVP |
| [Concept gallery](previews/concept/README.md) | Guardian-led experience under 13, outside the MVP |
| [Checks gallery](previews/checks/README.md) | Touch areas, navigation labels, contrast, keyboard, landscape, 200% text, 320 px, English, reduced motion, safe areas and desktop |
| [Area map](previews/map.png) | How the 23 areas of the MVP connect |
| [R2 file](versions/CubeCore-Atlas-R2.fig) · [R1 file](versions/CubeCore-Atlas-R1.fig) · [R0 file](versions/CubeCore-Atlas-R0.fig) | The versions from the earlier reviews |

## IDs

A letter group and a number, such as `S30`. The ID is stable and starts the frame name in the file: `S30 · Timer e modalidades · Claro`. Reserve a new number instead of reusing one. O04 and O05 left in R2 and stay reserved. The age frames O06, O10 and O13 to O15 sit with the guardian link, away from the common sign-up.

| Group | Area | Group | Area |
| --- | --- | --- | --- |
| N, A, O, F | Shell, sign-in, onboarding, guardian link | T, Q, G | Timer, sessions, training statistics |
| S | Settings | D, Y | Import, export, storage, sync |
| H, C | Feed, post, composer | L | Learn |
| P, E, K | Profile, explore, communities | W | WCA |
| I, R, M | Activity, messages, reports, decisions and appeals | GOL, BAD, U | Goals, achievements, support |
| V | Check panels | J | Concept under 13 |

## Decisions carried from planning

The base was `13ae4f7`. Planning was read at `60cb5b3` and wins over older defaults. R1 and R2 follow the founder decisions of 22 December 2026, R2.1 the corrections asked on the same review, and the [planning packet](https://github.com/RenzoGT/cubecore/blob/10d02ae15afbe07eb51bfdcc940a7b401ecb91a2/docs/harness/atlas-r1.md). The [social studies](../social/README.md), the [studio](../studio/README.md) and the [motion system](../motion/README.md) supply the approved identity.

## Redraw

The file is drawn through the local OpenPencil MCP by the scripts in [source](source/build.mjs). [Progress](PROGRESS.md) has the commands. The scripts never overwrite an existing file.
