# CubeCore Motion Design System

**Status: proposal for founder review.** Nothing here is approved or scheduled. The [handoff](../../harness/design-motion.md) lists what engineering would need after approval.

Motion is part of CubeCore's identity: a rounded 3×3 that scrambles and solves itself with real moves, inside an interface that stays quiet, fast and precise. Motion never delays a timestamp, never invents a wait and always has a reduced alternative.

**Try it:** open [index.html](index.html) in a browser (it works from the file system, no server). Switch theme, reduced motion, speed (0.25× to 2×) and 3D or economy cube at the top. Every card can repeat and compare its alternatives side by side; ★ marks the recommendation.

![Cube loader: scramble and exact inverse](exports/loader-palindrome.gif)

## Documents

| Document | Content |
| --- | --- |
| [principles.md](principles.md) | Seven rules, purpose and intensity classes, tiers |
| [tokens.md](tokens.md) | Durations, easing, springs, cube timing, CSS names |
| [loading.md](loading.md) | The cube loader: rules, sequences, sizes and every loading situation |
| [interactions.md](interactions.md) | Touch, gestures, social, navigation and celebrations |
| [accessibility.md](accessibility.md) | Timer precision, reduced motion, vestibular safety, economy mode |
| [performance.md](performance.md) | Rendering cost, initial load and implementation options |
| [prototypes/](prototypes/README.md) | Gallery source, cube state model, sequence check, build |
| [exports/](exports/) | GIF recordings, the OpenPencil file and its PNG exports |
| [source/](source/README.md) | Scripts that rebuild the OpenPencil file |

## Catalog

Intensity: 1 subtle, 2 moderate, 3 expressive. ★ is the recommended alternative.

| Animation | Purpose | Intensity | Tier | Recommended |
| --- | --- | --- | --- | --- |
| Cube loader | Identity | 2 | Essential | Scramble and exact inverse, fixed camera, 3.5 turns/s |
| Splash | Identity | 3 | Essential | Cube becomes the header mark |
| Page loading | Progress | 1 | Essential | Skeleton, cube after 1 s |
| Inline loading | Progress | 1 | Essential | 20 px flat cube |
| Pull to refresh | Progress · Gesture | 2 | Essential | Pull turns the top layer |
| Feed pagination | Progress | 1 | Essential | Skeleton card with a small cube |
| Video upload and processing | Progress | 2 | Essential | Progress solves the cube |
| Success | Feedback | 2 | Essential | Last move, hop, check |
| Error | Feedback | 2 | Essential | Layer jams and springs back |
| Reconnecting and sync | Progress · State | 1 | Essential | Confirmed items solve the cube |
| Touch feedback | Feedback | 1 | Essential | Press 90 ms, `snappy` release |
| Double-tap like | Feedback | 2 | Essential | Heart at the tap point |
| Reactions | Feedback | 2 | Essential | Hold, drag, release |
| Animated counters | State | 1 | Essential | Changed digits roll |
| Bookmark | Feedback | 1 | Essential | Fill and hop, private toast |
| Post appearing in the feed | Orientation | 2 | Essential | Enters at the top, tint fades |
| Following / For you | Orientation | 1 | Essential | Short slide, `snappy` indicator |
| Bottom navigation | Orientation | 1 | Essential | Fade between siblings; Timer in 0 ms |
| Full-screen video | Orientation · Gesture | 2 | Essential | Grows from the card, drag to close |
| Timer → composer | Orientation | 2 | Essential | Time card travels into the composer |
| Personal best | Celebration | 3 | Essential | Gold glow and chip after save |
| Open a profile | Orientation | 2 | Optional | Shared avatar |
| Theme transition | State | 1 | Optional | 200 ms cross-fade |
| Lesson completion | Celebration | 2 | Optional | Last move, ring closes |
| Sticker burst on PB | Celebration | 3 | Optional | Alternative in the PB card |
| Login cube | Identity | 2 | Essential (UI-03) | Same renderer, Sune loop, slow orbit, pause control |
| Image export, session summary animations | Celebration | 3 | Future | After WEB4 |
| Haptics on like, PB and reactions | Feedback | 1 | Future | Native wrapper only |
| Cube that reacts to the person's own scramble | Identity | 2 | Future | Needs a product decision |

## Recordings

All recordings are frame-exact captures of the gallery (virtual clock at 20–25 fps), in [exports/](exports/).

| Loading | Social | Navigation and moments |
| --- | --- | --- |
| [Palindrome loader](exports/loader-palindrome.gif) | [Double-tap like](exports/double-tap-like.gif) | [Personal best, three alternatives](exports/pb-compare.gif) |
| [Sune, orbit, dark](exports/loader-sune-dark.gif) | [Reactions](exports/reactions.gif) | [Personal best, dark](exports/pb-dark.gif) |
| [Checkerboard, soft light](exports/loader-checker.gif) | [Counters compared](exports/counters-compare.gif) | [Personal best, reduced](exports/pb-reduced.gif) |
| [Economy flat cube](exports/loader-flat.gif) | [New post in the feed](exports/new-post.gif) | [Tabs compared](exports/tabs-compare.gif) |
| [Splash compared](exports/splash-compare.gif) | | [Bottom navigation, dark](exports/bottom-nav-dark.gif) |
| [Page loading compared](exports/page-compare.gif) | | [Open a profile](exports/profile-open.gif) |
| [Pull to refresh](exports/pull-to-refresh.gif) | | [Full-screen video](exports/fullscreen-video.gif) |
| [Upload](exports/upload.gif) · [failure, dark](exports/upload-failure-dark.gif) | | [Timer → composer compared](exports/timer-to-composer-compare.gif) |
| [Error compared](exports/error-compare.gif) | | [Theme compared](exports/theme-compare.gif) |
| [Sync](exports/sync.gif) | | [Lesson completion](exports/lesson.gif) |

The OpenPencil file [CubeCore-Motion.fig](exports/CubeCore-Motion.fig) holds four pages: [cover](exports/cover.png), nine storyboards, [states and components](exports/components.png) and [tokens](exports/tokens.png). Storyboards: [cube loader](exports/storyboard-loader.png), [splash](exports/storyboard-splash.png), [upload](exports/storyboard-upload.png), [personal best](exports/storyboard-pb.png), [like](exports/storyboard-like.png), [reactions](exports/storyboard-reactions.png), [Timer → composer](exports/storyboard-timer2composer.png), [full-screen video](exports/storyboard-fullscreen.png) and [new post](exports/storyboard-newpost.png). The [source scripts](source/README.md) rebuild it.

## Open questions for the founder

1. Is the palindrome (always a different scramble) the right signature, or should the loader use one recognizable algorithm such as the Sune?
2. Should the personal best stay quiet (gold glow) or more festive (sticker burst in the cube colors)?
3. Should "Reduzir movimento" be a CubeCore setting in addition to the system preference?
4. Is a slow orbit acceptable on the splash, or should the camera always stay at the brand view?
