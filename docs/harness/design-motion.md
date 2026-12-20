# Design handoff · Motion Design System

[Motion package](../design/motion/README.md) · [Interactive gallery](../design/motion/index.html) · [Social handoff](design-social.md) · [Delivery board](README.md)

**Status · Proposal awaiting founder review.** This handoff does not change the delivery board. The founder asked to try the animations before approving a direction. After approval, the coordinator decides which packets take the essential set; the [social package](design-social.md) remains the visual reference for WEB4.

## What the package contains

- An interactive gallery that runs from the file system: 26 cards with alternatives, side-by-side comparison, light and dark, reduced motion, speed control and a 3D or economy cube.
- A cube loader built on an exact 3×3 state model. Every loop is made of valid layer turns and returns to solved; [check-sequences.mjs](../design/motion/prototypes/check-sequences.mjs) proves it for 705 cases.
- Tokens for durations, easing, springs and cube timing in one source, with generated CSS and JSON.
- GIF recordings of the main alternatives and an OpenPencil file with storyboards, key states and motion components.
- Rules for timer precision, reduced motion, economy rendering, render cost and implementation options.

## Recommended direction

| Area | Recommendation |
| --- | --- |
| Signature | The rounded 3×3 scrambles with four random turns, pauses and plays the exact inverse, from the fixed brand view, at about 3.5 turns per second |
| Loading | Nothing under 400 ms, skeleton first where the layout is known, cube leaves within 250 ms, progress drives moves |
| UI motion | Short, interruptible, composite-only; springs bounce only on marks under 48 px |
| Social | Heart at the tap point, hold-and-drag reactions, rolling digits, bookmark hop, new post enters at the top after the server confirms |
| Navigation | Short tab slide, fade between bottom-nav siblings, video grows from its card, the time card travels into the composer |
| Celebration | Personal best after save, gold glow and chip, at most 900 ms, cancelled by any timer input |

## Non-negotiable rules

These hold for any direction the founder picks. See [accessibility.md](../design/motion/accessibility.md#timer-precision).

- Timestamps are captured in the input handler before any animation or render.
- Inspection enters focus in the frame of the input. The Timer tab opens in 0 ms.
- The running clock and every result value are never animated.
- Celebration starts only after the attempt is saved and never blocks the next input.
- Every essential animation has a reduced-motion and an economy alternative.
- No artificial waits or minimum display times.

## For the web executor, after approval

- Ship the essential set listed in the [catalog](../design/motion/README.md#catalog); optional items only when time allows.
- Use `tokens.css` as the starting point for custom properties in `packages/ui`.
- Use CSS transitions for most UI, View Transitions for shared elements, and a small spring engine for gestures that hand off velocity. See [performance.md](../design/motion/performance.md#implementation-options).
- Lazy-load the 3D cube after first paint and never on the Timer route; use the flat SVG cube for small sizes and economy mode.
- `three@0.170.0` is already in the lockfile through `cubing`. A direct import is an engineering decision, not a new package. The Motion library is listed only for comparison and is not required.
- Evidence: short recordings of each essential animation in light and dark, reduced motion captures, and frame timing on a mid-range Android phone.

## For the backend executor

Motion only needs what the social design already asks for: real upload progress, processing states, a publish confirmation before the post appears in the feed, and sync confirmations per item. No new operations.

## Open questions for the founder

1. Signature loop: always-different palindrome, or one recognizable algorithm such as the Sune?
2. Personal best: quiet gold glow, or a festive sticker burst in the cube colors?
3. A CubeCore "Reduzir movimento" setting in addition to the system preference?
4. Slow orbit on the splash, or always the fixed brand view?
