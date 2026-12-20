# Design handoff · Motion Design System

[Motion package](../design/motion/README.md) · [Interactive gallery](../design/motion/index.html) · [Social handoff](design-social.md) · [Delivery board](README.md)

**Status · Accepted motion reference.** [Coordinator retest](reviews/social-motion.md) passed. Follow the founder choices in the [motion package](../design/motion/README.md) over gallery alternatives. Production integration is pending.

## What the package contains

- An interactive gallery that runs from the file system: 26 cards with alternatives, side-by-side comparison, light and dark, reduced motion, speed control and a 3D or economy cube.
- A cube loader built on an exact 3×3 state model. Every loop is made of valid layer turns and returns to solved; [check-sequences.mjs](../design/motion/prototypes/check-sequences.mjs) proves it for 804 cases, including every early exit.
- Tokens for durations, easing, springs and cube timing in one source, with generated CSS and JSON.
- GIF recordings of the main alternatives and an OpenPencil file with storyboards, key states and motion components.
- Rules for timer precision, reduced motion, economy rendering, render cost and implementation options.

## Recommended direction

| Area | Recommendation |
| --- | --- |
| Signature | The rounded 3×3 plays the Sune, pauses and plays its exact inverse at about 3.5 turns per second: slow camera orbit on the splash and page loading, the fixed brand view on small loaders. An early exit takes the shorter way home, at most 7 turns in 250 ms |
| Loading | Nothing under 400 ms; page loading looks like the splash (no skeleton); pagination shows only a cube below the last post; inline loaders use the animated 3D mini cube; the cube leaves within 250 ms; progress drives moves |
| UI motion | Short, interruptible, composite-only; springs bounce only on marks under 48 px |
| Social | Heart at the tap point, hold-and-drag reactions, rolling digits, bookmark hop, new post enters at the top after the server confirms |
| Navigation | Feed tabs and bottom-nav destinations slide as whole pages (the feed tabs also follow a drag), the Timer opens in 0 ms, video grows from its card, the time card travels into the composer |
| Celebration | Personal best after save, gold glow and chip, at most 900 ms, cancelled by any timer input |

## Non-negotiable rules

These hold for any direction the founder picks. See [accessibility.md](../design/motion/accessibility.md#timer-precision).

- Timestamps are captured in the input handler before any animation or render.
- Inspection enters focus in the frame of the input. The Timer tab opens in 0 ms.
- The running clock and every result value are never animated.
- Celebration starts only after the attempt is saved and never blocks the next input.
- Every essential animation has a reduced-motion and an economy alternative.
- No artificial waits or minimum display times.

## For the web executor · [WEB-MOTION](prompts/web-motion.md)

- Ship the essential set listed in the [catalog](../design/motion/README.md#catalog); optional items only when time allows.
- Use `tokens.css` as the starting point for custom properties in `packages/ui`.
- Use CSS transitions for most UI, View Transitions for shared elements, and a small spring engine for gestures that hand off velocity. See [performance.md](../design/motion/performance.md#implementation-options).
- Lazy-load the 3D cube after first paint and never on the Timer route; use the rounded animated mini cube at small sizes in normal mode. Keep flat SVG for economy and fallback.
- `three@0.170.0` is already in the lockfile through `cubing`. Declare a direct runtime dependency in its owning manifest if imported directly. The Motion library is listed only for comparison and is not required.
- Evidence: short recordings of each essential animation in light and dark, reduced motion captures, and frame timing on a mid-range Android phone.

## For the backend executor

Motion only needs what the social design already asks for: real upload progress, processing states, a publish confirmation before the post appears in the feed, and sync confirmations per item. No new operations.

## Founder decisions

Answered on 2026-12-20 and recorded in the [package README](../design/motion/README.md#founder-decisions--2026-12-20): the cube loader always plays the Sune and its exact inverse, the personal best uses the gold glow, and reduced motion follows only the system preference, with no CubeCore setting.

The founder then reviewed every card the same day. The splash keeps the slow orbit with the name above the cube; page loading looks like the splash, with no skeleton; the inline loader is the animated 3D mini cube; feed pagination shows only the cube below the last post; the feed tabs and the bottom navigation slide as whole pages. Everything else was approved as proposed, the duration tokens included. The full list is in the package README.
