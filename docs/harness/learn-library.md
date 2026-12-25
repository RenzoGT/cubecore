# Learn · One library, many routes

Product sketch for Renzo, 25 December 2026. The direction is a visual learning path and one data-driven case screen. The map, progression rules and collection model below are proposals. They do not change the approved learning contract or hold up G2.

## One case, three ways in

Imagine a member learning last-layer orientation. They tap **Continue** on the path and see the Sune pattern. They identify the oriented corner, check the recommended grip, choose a hand, step through seven moves and practice. Later they find the same case by searching for OLL 27. A video can also open its reviewed revision. Each entry uses the same reader, with a different way back.

| Entry | What opens | Where Back goes |
| --- | --- | --- |
| Path | Saved step, variant and move when still valid | The same node, scrolled into view |
| Algorithms | Matching variation on the current reviewed case | The same collection, search, filters and scroll position |
| Video | The attached case and revision if available | The post after a fresh access check, or an available Learn destination |

Keep **Paths** and **Algorithms** as equal tabs. A solver who knows the case name can go straight there. The library stays open regardless of path completion.

## The path on a phone

Use CubeCore's own Studio colors, type and 3×3 mark. Arrange a short chapter along a winding line of tappable cube diagrams. The path follows the order of the underlying list. Each chapter starts with a concrete cubing goal and ends with a short mixed practice. No required streaks, lives or artificial waits.

| Example chapter · Orient the last layer | Interaction |
| --- | --- |
| ✓ Recognize the yellow cross | Reopen the guide |
| ✓ Identify the corner pattern | Compare two diagrams |
| ▶ Sune · Move 3 of 7 | Continue at the saved position |
| ○ Anti-Sune | Preview the next case |
| ◇ Tell the two apart | Practice recognition in a mixed order |

Use one primary **Continue** action at the next meaningful step. Show a check, current marker, review symbol or availability text as well as color. Allow revisiting completed steps and browsing ahead. Use a compact ordered list for screen readers, reduced motion and members who prefer it. Preserve keyboard order and restore focus after return. Load the 3D renderer only for the active case.

Begin with the PRD sequence of beginner 3×3, CFOP structure, cross and intuitive F2L, two-look OLL and PLL, full PLL, full OLL and advanced F2L. Develop recognition and mixed practice alongside each set. Other methods and puzzles follow once their content and renderer are reviewed.

## What is stored

The [catalog](https://github.com/RenzoGT/cubecore/blob/4b7dd11523fae4022bb8f90d1ae1d928985c1968/services/api/schema/learn.graphql) already serves lessons, case diagrams, ordered variants, credits and member marks. [Path progress](https://github.com/RenzoGT/cubecore/blob/4b7dd11523fae4022bb8f90d1ae1d928985c1968/services/api/schema/learn_progress.graphql) already carries a step, lesson revision, variant and move. Reuse both. The table describes the proposed relationships.

| Concept | Store once | Example |
| --- | --- | --- |
| Case lesson | Stable UUID, slug, event, category and case number | Sune, 3×3, OLL 27 |
| Reviewed revision | Recognition diagram, setup, orientation, grip, localized explanations, goal per variant, attribution, license and status | The version attached to a post |
| Variant within a revision | Stable key, adjustment, starting facelets, moves, groups and finger tips | Right hand or left hand |
| Collection | Stable ID, method, level, event, localized title and editorial order | Full OLL, two-look OLL, recognition practice |
| Collection item | Collection ID, case lesson ID, position and optional preferred variant | The same Sune case can belong to several sets |
| Path step | Path revision, position, local teaching title and lesson ID | A guided step can reference a guide or a case |
| Member state | Separate mark, path position and practice records, scoped to the confirmed member | A saved move is independent of learned status |

Keep category as classification. Add a many-to-many relationship for collection membership. Make each case unique within one collection and resolve its current published revision for browsing. Preserve pinned revisions for posts and practice history. Keep editorial membership separate from private favorites. A second collection or translation must never copy the algorithm or create a second progress identity.

## One reusable screen

Resolve the lesson by UUID, revision and locale. Select the requested variant, validate its setup and show one screen with recognition diagram, grip, variant selector, step controls, notation, finger tips and **Practice**. The same player takes a move sequence of any supported length. A guide uses the guide reader. A new reviewed case in a supported family requires only catalog data. Avoid branches keyed to Sune or a collection name.

Library search should match case name, number, alias and notation across variations. Combine it with event, method, collection and member marks. Keep filters consistent across pages. Show the matching variation on the result card. Keep card diagrams lightweight and preserve a readable static sequence when animation is unavailable. Show a withdrawn state without leaking removed content. On a revised lesson, explain why playback restarted.

The [current move parser](https://github.com/RenzoGT/cubecore/blob/4b7dd11523fae4022bb8f90d1ae1d928985c1968/apps/web/features/learning/case.ts) accepts outer face turns and their inverse or double form, up to 40 moves. The [catalog adapter](https://github.com/RenzoGT/cubecore/blob/4b7dd11523fae4022bb8f90d1ae1d928985c1968/apps/web/features/learning/catalog-case.ts) expects event 333. Before promising full coverage, define and test slice moves, wide turns, rotations and other orientations across publishing, search, diagram generation, playback and practice. Never silently drop an unknown move. For other events, keep the reader and provide a renderer and validation rules appropriate to the puzzle.

## Delivery and acceptance

1. **G2 now.** Verify the reusable path from a post to Sune, seven move boundaries including the double turn, both hands, local practice and authorized return. Keep drills out of ordinary 3×3 times. A play, solve or drill cannot silently set a member mark.
2. **Prove reuse.** Publish a second distinct reviewed case and add it to two collections. Confirm both routes render the same UUID using the existing screen, without frontend edits. Add an alternate variation, search by its notation and verify setup, each move, the final goal and fallback diagrams in both languages.
3. **Build the map.** Render one chapter in light and dark, on desktop and phone. Test resume, focus, withdrawal, an offline return and a newer position from another device. Path progress, recognition practice and explicit marks remain independent.
4. **Measure completeness.** Maintain a reviewed inventory per named collection. Report expected, published, missing, withdrawn and unsupported cases separately from alternate algorithm counts. Count each canonical case once per collection. Require attribution, usage rights, two locales and validated playback before publishing. A set is complete only when its agreed case list is covered.

Open decisions for Renzo include the first complete sets after the demonstration, whether advanced chapters recommend prerequisites, and whether recognition practice should suggest a review schedule. Start with free browsing, optional recommendations and private progress.
