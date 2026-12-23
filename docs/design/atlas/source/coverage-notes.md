## Decisions and open questions

Every question has one ID, and each frame points to it. **Founder decision** means Renzo set the rule in R1 or R2. **Proposal** is the option drawn, not an approval. The answers suggested in R2.1 (D14, D50, D52 and D54) stay proposals until Renzo confirms them. **Technical dependency** needs a contract or a service change. **Open** has no answer yet. A question that is not marked as a founder decision is not approved, even when nobody objected to it.

| Class | MVP | Future | Legal text |
| --- | --- | --- | --- |
<!--SUM-->

### MVP

<!--MVP-->

### Proposals for later

Nothing in this table is part of the MVP or has a date.

<!--FUTURE-->

### Provisional legal content

These texts show where the information goes. They are not a policy and need a legal review.

<!--LEGAL-->

### Where the drawing and the current service differ

| Topic | Drawing | Service today |
| --- | --- | --- |
| Video size | Up to 500 MB, a product target | 32 MiB |
| Video length | Up to 10 minutes | 10 minutes |
| New profile | Private | Public |
| Age | Accepted signal or date of birth, then a check only when needed | One confirmation, `ageConfirmed` |
| New member with Google | Straight to the date or the profile when no check is left | Sign-up code for every new identity |
| Apple | Same buttons as Google | No contract |
| Deletion in progress, pending guardian | Checked after sign-in, with their own frames | No such account state |
| Reduced motion | System, or always reduced | System only |
| Messages, communities, guardian link | Full flow | No contract |

### The 60 questions of R0

The first version listed 60 frames in one table. Each one now points to its decision. Deferred frames point to the decision that moved them out of the MVP.

| Frame | Decision and class |
| --- | --- |
<!--R0-->

### References for the age rules

- [Instagram, minimum age and teen protections](https://about.fb.com/br/news/2026/05/novas-medidas-para-garantir-que-adolescentes-tenham-experiencias-adequadas-a-faixa-etaria/), used as a product reference.
- [Law 15.211 of 2025](https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2025/lei/l15211.htm), articles 7, 16 and 24, for the legal review. This atlas does not interpret the law.

## What was measured

These values come from node sizes in the file or from exported pixels.

| Check | Result |
| --- | --- |
| Touch areas | The four areas from R0 now reach the minimum of 44 × 44 px: notice action 44 × 44, toast action 61 × 44, “Responder” 68 × 44, audience selector 186 × 44. The V-TQ panels draw the real rectangle over each one. Icons kept their size. With text at 200%, the three targets of the bottom bar are 141 × 81, 92 × 81 and 141 × 81 px, all above the 34 px of the system |
| Contrast over covers | Lowest text value 8.1:1 (video time in full screen, busy cover), target 4.5:1. Lowest control value 6.6:1 (feed progress bar, busy cover), target 3:1. Badges, thumbnail times and feed durations: 8.7:1. Captions: 13.9:1. Full screen icons: 11.8:1. Measured pixel by pixel on the bright, dark and busy covers, in light and dark, over 150 texts and controls (panels V-CPa and V-CPb). Measured in R1 and not repeated in R2 or R2.1: the exported panels are byte-identical |
| Active tab line | `#A86B00` on white has 4.4:1, against 1.7:1 in R0. In dark, `#FFBE17` has 11.3:1. The active tab also changes weight and color, and the active item of the bottom navigation changes icon color and weight |
| Text and background pairs | The OpenPencil contrast rule found no failure on any page |
| Navigation labels | 12 px fits at 320 and 390 px in Portuguese and English, light and dark. V-NAV shows both sizes side by side. At 200% each label is drawn at 24 px without a cut, at both widths. At 135% the five labels fit at 390 px, and at 320 px the compact bar takes over (V-2Xc and V-2Xd) |
| Saved file | Closed, reopened from disk and compared: all 993 frames and 235 panels of the index are there, with no empty frames. The overlap analysis flags only items that cross their box on purpose: the avatar over the cover, the last point of a chart, map connectors, icon strokes, a touch area inside its card, and lines that wrap or scroll |

## What was only checked by eye

| Check | Frames | Result |
| --- | --- | --- |
| Keyboard open | 6, light and dark | Sign-in, composer, messages, comments, search and settings keep the field and its main action above the keyboard |
| Visible focus | 5 controls | 2 px outline with a 2 px gap |
| Landscape | 10 | 844 × 390 with 50 px on each side and 24 px at the bottom. The main action moves to a side column |
| Text at 200% | 16 | Buttons, titles and chips break into lines and screens scroll. The bottom bar no longer limits its labels |
| Text 35% larger | 8 | No cut text |
| 320 px | 15 | No text runs off the screen |
| Sign-up without the date | 2, light | No step count and no way back to a screen that was not shown |
| English | 17 | Every label fits. Posts written by members stay in their own language |
| Reduced motion | 4 | The cube is still and each lesson step shows before and after |
| Safe areas | 5 | 47 px at the top and 34 px at the bottom stay free |
| Desktop, 1280 px | 10 | Side navigation from 1024 px, two-column messages and centered dialogs |

## Not covered, or covered only in part

- **Real devices.** Every check runs on the drawing. Keyboard height, safe areas and text scaling still need a test on iOS and Android.
- **Prototype links.** OpenPencil 0.18 has no frame-to-frame links. Connections are arrows on the map page and the entry and exit columns of the inventory.
- **Motion.** Frames are still. Durations and curves stay in the motion system, and each animated state names its rule in the inventory.
- **Emoji.** Reactions use vector drawings, because the editor turns system emoji into cropped bitmaps. The app uses the system emoji.
- **Covers.** Contrast was measured on three synthetic covers. A member's video can have other colors, but the panels behind text bound the result: on pure white they keep the same minimum as the light cover.
- **Size checks.** They cover the most demanding screens of each family, not every frame.
- **Install flow.** Installation, push and splash assets of a PWA are left out as asked.
