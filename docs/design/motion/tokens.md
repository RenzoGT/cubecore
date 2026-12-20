# Motion tokens

The values live in one file, [src/tokens.mjs](prototypes/src/tokens.mjs). [build.mjs](prototypes/build.mjs) generates [tokens.css](prototypes/tokens.css) (custom properties, with `linear()` spring curves) and [tokens.json](prototypes/tokens.json). Every gallery demo reads the same values. The existing frontend standard already fixes 120 ms reaction feedback, 180 ms selection changes and 200 ms dialogs ([frontend.md](../studio/frontend.md)); these tokens keep those three and fill in the rest.

## Durations

| Token | ms | Use |
| --- | --- | --- |
| `instant` | 0 | Timer focus and stop, keyboard actions, theme under reduced motion |
| `press` | 90 | Pressed state on touch down |
| `quick` | 120 | Reaction feedback, exits of `select` |
| `select` | 180 | Tabs, toggles, segmented choices, content swaps |
| `dialog` | 200 | Dialogs, menus, scrims, the theme fade |
| `sheet` | 280 | Sheets, push and pop |
| `expand` | 360 | Shared elements without a spring runtime |
| `emphasis` | 520 | The one thing worth noticing: progress ring, new-post tint start |
| `celebrate` | 900 | Ceiling for a personal best choreography |

Exits use 75% of the entry duration (`--motion-duration-*-exit`). Staggers are 30 ms between siblings, at most six items; anything later appears with the last group.

## Easing

| Token | cubic-bezier | Use |
| --- | --- | --- |
| `standard` | 0.2, 0, 0, 1 | Movement and size changes of things already on screen |
| `enter` | 0.16, 1, 0.3, 1 | Elements arriving: fast start, long settle |
| `exit` | 0.4, 0, 1, 1 | Elements leaving: accelerate out of the way |
| `turn` | 0.45, 0, 0.2, 1 | One cube layer: a finger push, then a soft stop |
| `linear` | 0, 0, 1, 1 | Real progress and fades over captured frames only |

## Springs

Mass 1. The damping ratio ζ is `damping / (2 √stiffness)`. Settle time is measured to within 0.1% of the target.

| Token | Stiffness | Damping | ζ | Settles | Overshoot | Use |
| --- | --- | --- | --- | --- | --- | --- |
| `snappy` | 620 | 44 | 0.88 | ≈ 380 ms | none visible | Tab indicator, nav mark, press release, counter digits |
| `gentle` | 260 | 31 | 0.96 | ≈ 545 ms | none | Sheets, cards, shared avatar, full-screen video, time travelling into the composer |
| `bouncy` | 420 | 19 | 0.46 | ≈ 800 ms | ≈ 19% | Small marks only: heart, reaction, PB chip, check, cube hop |
| `release` | 380 | 36 | 0.92 | ≈ 400 ms | none | Gesture release; receives the finger velocity |

Springs are interruptible: a new target starts from the current value and velocity. Settle time is longer than the perceived duration because the last 5% is invisible; `gentle` reads as about 360 ms. On platforms without a spring runtime, use the generated `linear()` curve with its duration, or the cubic-bezier fallback `standard` with `expand`.

## Cube

| Token | Value | Notes |
| --- | --- | --- |
| `cube.quarter` | 220 ms | One face turn of 90°, curve `turn` |
| `cube.half` | 330 ms | A 180° turn is 1.5 × a quarter, like a double flick |
| `cube.gap` | 60 ms | Pause between turns so each move reads |
| `cube.hold` | 320 ms | Pause at the scrambled midpoint and at solved |
| Tempo | calm 0.72× · default 1× · fast 1.45× | Default ≈ 3.5 turns per second including gaps; [UI-03](../studio/frontend.md) suggests about 3 |
| `cube.orbit` | 24 s | One full camera orbit, when orbit is used (splash, login) |
| `cube.showAfter` | 400 ms | A loader never appears for shorter work |
| `cube.exitBudget` | 250 ms | When work ends, the remaining moves of the loop are compressed into this budget |

## CSS names

```css
transition: transform var(--motion-duration-select) var(--motion-ease-standard);
animation-timing-function: var(--motion-spring-gentle); /* with --motion-spring-gentle-duration */
```

Under `prefers-reduced-motion: reduce` the generated file caps every duration above `quick` at 150 ms. Components still decide what to remove; see [accessibility](accessibility.md).
