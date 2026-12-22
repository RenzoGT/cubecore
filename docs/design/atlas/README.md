# CubeCore · Product atlas

Every screen, state and setting of the MVP in one editable OpenPencil file. Interface text is in Brazilian Portuguese and all people, times and events are fictional.

**Status: waiting for Renzo's review.** A frame marked *Approved reference* follows behavior or an earlier screen that was approved. The new frame itself is still a proposal. [Progress](PROGRESS.md) says which batches are drawn.

| Read | To find |
| --- | --- |
| [CubeCore-Atlas.fig](CubeCore-Atlas.fig) | Components, variables and named frames |
| [Inventory](inventory.md) | Each ID with its entry, exit, status, source, acceptance cases and frame node |
| [Settings](settings.md) | Options, default, persistence, failure and permission of each setting |
| [Navigation](navigation.md) | How the screens connect |
| [Coverage](coverage.md) | What is covered, what is missing and what needs a decision |
| [Batch 1 gallery](previews/batch-1/README.md) | Navigation, sign-in, onboarding and settings |
| [Batch 2 gallery](previews/batch-2/README.md) | Feed, posts, composer, profile, search, communities, messages and moderation |
| [Batch 3 gallery](previews/batch-3/README.md) | Timer, sessions, statistics, import, export and sync |
| [Batch 4 gallery](previews/batch-4/README.md) | Learn, WCA, goals, achievements, support and privacy |
| [Checks gallery](previews/checks/README.md) | 320 px, large text, English, reduced motion, safe areas and desktop |
| [Area map](previews/map.png) | How the 22 areas connect |

## IDs

A letter group and a number, such as `S30`. The ID is stable and starts the frame name in the file: `S30 · Timer e modalidades · Claro`. Reserve a new number instead of reusing one.

| Group | Area | Group | Area |
| --- | --- | --- | --- |
| N, A, O | Shell, sign-in, onboarding | T, Q, G | Timer, sessions, training statistics |
| S | Settings | D, Y | Import, export, storage, sync |
| H, C | Feed, post, composer | L | Learn |
| P, E, K | Profile, explore, communities | W | WCA |
| I, R, M | Activity, messages, reports, moderation | GOL, BAD, U | Goals, achievements, support |

## Decisions carried from planning

The base was `13ae4f7`. Planning was read at `60cb5b3` and wins over older defaults. The [social studies](../social/README.md), the [studio](../studio/README.md) and the [motion system](../motion/README.md) supply the approved identity.

## Redraw

The file is drawn through the local OpenPencil MCP by the scripts in [source](source/build.mjs). [Progress](PROGRESS.md) has the commands. The scripts never overwrite an existing file.
