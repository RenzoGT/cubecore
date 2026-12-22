# CubeCore · Product atlas

Every screen, state and setting of the MVP in one editable OpenPencil file, plus one concept page kept apart from it. Interface text is in Brazilian Portuguese and all people, times and events are fictional.

**Status: R1, waiting for Renzo's second review. The atlas is not approved.** A frame marked *Founder decision* shows a rule Renzo set. A frame marked *Approved reference* follows behavior or an earlier screen that was approved. The new frame itself is still a proposal. [Progress](PROGRESS.md) says which batches are drawn.

| Read | To find |
| --- | --- |
| [What changed in R1](previews/r1/README.md) | Ten before and after comparisons |
| [CubeCore-Atlas.fig](CubeCore-Atlas.fig) | Components, variables and named frames |
| [Inventory](inventory.md) | Each ID with its entry, exit, status, source, acceptance cases and frame node |
| [Settings](settings.md) | Options, default, effect, persistence, permission, failure and way back of each setting |
| [Navigation](navigation.md) | How the screens connect |
| [Coverage](coverage.md) | Decisions by ID, what is covered and what was measured |
| [Batch 1 gallery](previews/batch-1/README.md) | Navigation, sign-in, onboarding and settings |
| [Batch 2 gallery](previews/batch-2/README.md) | Feed, posts, composer, profile, search, communities, messages and moderation |
| [Batch 3 gallery](previews/batch-3/README.md) | Timer, sessions, statistics, import, export and sync |
| [Batch 4 gallery](previews/batch-4/README.md) | Learn, WCA, goals, achievements, support and privacy |
| [Concept gallery](previews/concept/README.md) | Guardian-led experience under 13, outside the MVP |
| [Checks gallery](previews/checks/README.md) | Touch areas, navigation labels, contrast, keyboard, landscape, 200% text, 320 px, English, reduced motion, safe areas and desktop |
| [Area map](previews/map.png) | How the 24 areas connect |
| [R0 file](versions/CubeCore-Atlas-R0.fig) | The version from the first review |

## IDs

A letter group and a number, such as `S30`. The ID is stable and starts the frame name in the file: `S30 · Timer e modalidades · Claro`. Reserve a new number instead of reusing one.

| Group | Area | Group | Area |
| --- | --- | --- | --- |
| N, A, O, F | Shell, sign-in, onboarding, guardian link | T, Q, G | Timer, sessions, training statistics |
| S | Settings | D, Y | Import, export, storage, sync |
| H, C | Feed, post, composer | L | Learn |
| P, E, K | Profile, explore, communities | W | WCA |
| I, R, M | Activity, messages, reports, moderation | GOL, BAD, U | Goals, achievements, support |
| V | Check panels | J | Concept under 13 |

## Decisions carried from planning

The base was `13ae4f7`. Planning was read at `60cb5b3` and wins over older defaults. R1 follows the founder decisions of 22 December 2026 and the [planning packet](https://github.com/RenzoGT/cubecore/blob/66e7e0243a8096666cede1fe58ef3538ffa302ab/docs/harness/atlas-r1.md). The [social studies](../social/README.md), the [studio](../studio/README.md) and the [motion system](../motion/README.md) supply the approved identity.

## Redraw

The file is drawn through the local OpenPencil MCP by the scripts in [source](source/build.mjs). [Progress](PROGRESS.md) has the commands. The scripts never overwrite an existing file.
