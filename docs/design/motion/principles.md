# Motion principles

These seven rules decide every animation in the [gallery](index.html). When two rules conflict, the earlier one wins.

1. **Never cost a timestamp.** The Timer is the product's instrument. Focus starts in the same frame as the input, the running clock renders from elapsed time, and nothing animates between press and stop. Celebration starts only after the attempt is committed and never blocks the next press. See [accessibility](accessibility.md#timer-precision).
2. **Never wait to look busy.** No minimum display time, no artificial delay. A loader appears only after 400 ms of real work and leaves within 250 ms once the work ends. Fast operations stay fast.
3. **Movement explains something.** Every animation answers one question: where did this come from, what changed, did it work, how far along is it. Decoration without an answer is cut.
4. **The cube is the signature.** Identity motion belongs to one object, the rounded 3×3, moving the way a real cube moves: one layer at a time, valid moves only, always able to return to solved. Everything else stays quiet so the cube reads.
5. **Follow the finger.** Gestures track input one to one, can be caught mid-flight and hand their velocity to a spring on release. Nothing that the person is touching runs on a fixed timeline.
6. **Small things may bounce, big things glide.** Underdamped springs are for marks under about 48 px: the heart, a reaction, a PB chip, the check. Screens, sheets and media use critically damped springs or eased tweens.
7. **Less motion is a complete experience.** Reduced motion and economy rendering are designed states, not degraded ones. Every essential animation has a specified alternative.

## Classification

Each animation in the system has a **purpose** and an **intensity**.

| Purpose | Question it answers | Examples |
| --- | --- | --- |
| Feedback | Did my action register? | Press, like, save, success, error |
| Orientation | Where am I and where did this come from? | Tabs, bottom nav, shared avatar, full-screen video, timer to composer |
| State | What changed? | Counters, theme, sync banner |
| Progress | How far along is it? | Upload, sync, pull to refresh, page and inline loading |
| Celebration | Is this worth noticing? | Personal best, lesson completion |
| Identity | Is this CubeCore? | Splash, cube loader |

| Intensity | Meaning | Budget |
| --- | --- | --- |
| 1 · Subtle | Noticed only if absent | ≤ 200 ms, opacity and ≤ 16 px |
| 2 · Moderate | Seen, not watched | ≤ 400 ms, one moving object plus followers |
| 3 · Expressive | A moment | ≤ 900 ms, at most one per screen, never repeated in a row |

Expressive motion is limited to the splash, the personal best and, optionally, a lesson completion. A screen never runs two intensity 3 animations at once.

## Tiers

| Tier | Meaning |
| --- | --- |
| Essential | Ships with WEB4 or the first motion pass. Without it the product feels broken or unclear |
| Optional | Improves quality. Ship when time allows; nothing depends on it |
| Future | After WEB4, or waiting for a product decision |

The full catalog with tiers is in the [README](README.md#catalog).
