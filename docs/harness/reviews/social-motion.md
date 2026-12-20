# DESIGN-SOCIAL · Gallery retest and adoption

Accepted as design references for WEB4 and motion planning. [PR #22](https://github.com/RenzoGT/cubecore/pull/22) head 27ed3ad merged as 4cf069d on b4916f6. Verified the resulting tree against the local merge. This closes the [previous review](web4-draft.md#design-dependency).

- Chrome at 320, 390, 430 and 1440 CSS px, light and dark themes, normal and reduced motion preferences. All 16 combinations matched document and viewport widths. Visible segmented buttons fit horizontally and were tabbable. Tab reached each cube sequence in order at 320 px. No page errors during the checks.
- The responsive grid and wrapping controls in docs/design/motion/prototypes/gallery.css replace the temporary experiment. The generator removes shader trailing spaces. Full branch whitespace check passed. The sequence checker passed 804 cases, pnpm check:specs checked 80 files and 43 IDs on the design head, and pnpm test:harness passed four tests.
- Use [social screens](../design-social.md) for the composer and feed and [founder motion choices](../../design/motion/README.md#founder-decisions--2026-12-20) for movement. Sune followed by its inverse is the signature. Keep timing immediate. Never wait for an animation to finish before recording input or showing ready content.
- This validates the prototype layout. Production behavior, physical devices, renderer performance and an editable OpenPencil round trip were not tested. WEB4 still needs the reviewed BE4 schema. No app bundle or provider changed.
