## Needs a product decision

Each drawing shows one option so the choice can be discussed. None of them is approved.

| Frame | Open question |
| --- | --- |
<!--GAPS-->

## What the checks found

| Check | Frames | Result |
| --- | --- | --- |
| 320 px | 10 | The Timer tools button, the profile tabs and the audience label ran off the screen. All three were fixed. The seven moves of a lesson wrap to two lines |
| Text 35% larger | 8 | No cut text. Rows and screens grow in height |
| English | 10 | Every label fits. Posts written by members stay in their own language |
| Reduced motion | 4 | The cube is still and each lesson step shows before and after |
| Safe areas | 5 | 47 px at the top and 34 px at the bottom stay free |
| Desktop, 1280 px | 10 | Side navigation from 1024 px, two-column messages and centered dialogs. The Timer bar and the repeated sign-in art were fixed |
| Contrast | All pages | Text and background color pairs reach 4.5:1 in both themes. Control borders reach 3.9:1. The yellow line under the active tab has 1.7:1 on white, so the active tab also changes weight and color |
| Touch targets | All pages | Buttons, chips, rows and icon buttons are 44 px or more. The exceptions are listed below |
| Text size | All pages | 12 px or more, except the 11 px labels of the bottom navigation |
| Empty frames | All pages | None |
| Saved file | 173 panels | The file was closed, opened again and exported. The panels match the drawing, and every id in `frames.json` exists |

All panels were inspected in light and dark, on the exports of the final file, with no cut text, overlap or empty frame left.

### Touch areas to extend in the app

The measurement found four elements drawn smaller than 44 px. The file keeps them as they are. The app must extend the tappable area around each one to 44 px, which does not change the drawing.

| Element | Drawn height | Where |
| --- | --- | --- |
| Action inside a notice, such as “Tentar” | 16 px | Notices in every family |
| Action inside a toast, such as “Desfazer” | 17 px | Toasts |
| “Responder” under a comment | 32 px | H15 to H18 |
| Audience selector under the author | 28 px | Composer, C01 to C25 |

## Not covered, or covered only in part

- **Prototype links.** OpenPencil 0.18 has no frame-to-frame links. Connections are arrows on the map page and the entry and exit columns of the inventory.
- **Motion.** Frames are still. Durations and curves stay in the motion system, and each animated state names its rule in the inventory.
- **Emoji.** Reactions use vector drawings, because the editor turns system emoji into cropped bitmaps. The app uses the system emoji.
- **Contrast over pictures.** Times and labels on top of video covers were checked by eye, not measured.
- **Size checks.** Narrow, large-text, English and desktop checks cover the most demanding screens of each family, not every frame.
- **Install flow.** The drawings are for the phone browser. Installation, push and splash assets of a PWA are left out as asked.
- **Legal text.** Terms, privacy, age and retention texts are placeholders until a legal review.
