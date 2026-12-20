# Interactions, motion and accessibility

Motion follows the [frontend standard](../studio/frontend.md): expressive but short, never on the timing path, always with a reduced variant. Durations below are targets for WEB4; tune them on device.

## Motion

| Interaction | Duration and curve | Detail |
| --- | --- | --- |
| Press feedback on buttons, actions and rows | 90 ms, ease-out | Scale to 0.96, back on release. No scale on rows in lists, only a background tint |
| Like | 120 ms, spring with light overshoot | Heart scales 1 → 1.18 → 1, fills with `heart`. Count updates with a 120 ms vertical slide of the digits |
| Reaction picker open | 160 ms, ease-out | Fades and rises 8 px from the heart. Items stagger 30 ms. Haptic tick on open where available |
| Reaction picker close | 100 ms, ease-in | Exit is faster than enter |
| Reaction chosen | 180 ms | The chosen emoji travels to the action row and replaces the heart |
| Feed tab change | 180 ms, ease-in-out | Yellow mark slides between tabs; content crossfades. Swipe between tabs is allowed |
| Bottom sheet enter | 240 ms, ease-out (decelerate) | Slides from the bottom, scrim fades to `scrim` in 200 ms |
| Bottom sheet exit | 180 ms, ease-in | Drag down to dismiss. A sheet with unsaved input asks first |
| Dialog | 200 ms | Fade and scale from 0.97 |
| Toast | 200 ms in, 160 ms out | Rises 12 px above the bottom bar. Stays 4 s, or until the action is used. Pauses while touched |
| Upload and processing progress | Continuous | Linear bar tracks real bytes or processing stage. Never fake completion |
| Publish | 260 ms | The composer closes, the feed scrolls to top, the pending post fades in at the top. The toast confirms the audience |
| Skeleton | 1.2 s loop | Soft shimmer from left to right |
| Personal best chip in the Timer | 300 ms once | Gentle scale-in after the result, never during the solve |

### Reduced motion

With the system or in-app reduced-motion setting: replace slides and scales with 120 ms opacity fades, keep the like color change without the bounce, stop the skeleton shimmer, disable autoplay of video, and move the tab mark without travel. Haptics remain.

## Gestures

| Gesture | Where | Result |
| --- | --- | --- |
| Tap heart | Post actions | Like or remove the current reaction |
| Long-press heart (350 ms) | Post actions | Reaction picker. Slide to a reaction and release to choose. Release outside to cancel |
| Double-tap media | Post video | Like. Does not toggle playback |
| Tap media | Post video | Play or pause. A tap on the sound button toggles sound for the whole feed |
| Tap result strip or Solve badge | Solve post | Resolution details sheet |
| Swipe horizontally | Feed tabs | Switch between Seguindo and Para você |
| Pull down | Feed, profile, notifications | Refresh |
| Drag down | Sheets | Dismiss, with the unsaved-input check |
| Swipe left on a draft | Rascunhos | Reveal **Apagar**, which still asks for confirmation |

Every gesture has a visible button equivalent for keyboard, switch and screen-reader users. The reaction picker is also reachable from the post's more menu.

## Video playback

- Autoplay only when at least 60% of the video is visible, the app is in the foreground, data saver is off and reduced motion is off. Otherwise show the play button.
- Start muted. The sound button sets a session-wide preference. Do not unmute because a video got focus.
- Only one video plays at a time. Pause when it leaves the viewport or a sheet covers it.
- Loop short clips silently in the feed. In post details, play once and show replay.
- Show captions when the uploader provides them. Video without captions still needs a text description in the caption for context.
- Upload and processing happen inside the private draft. Viewers never see a broken or half-processed video, because the post is created only with ready media.
- Signed media URLs expire. On expiry the client requests a fresh URL, which rechecks access (SOCIAL-05, PROFILE-04).

## Accessibility

- **Targets** · 44 × 44 px minimum for every action, including chips that are tappable.
- **Contrast** · Text on surfaces meets WCAG AA in both modes. The result strip sits outside the video for this reason. Text on video uses a dark glass background at 79% opacity.
- **State without color** · Active tab has a mark, liked has a filled shape, saved has a filled bookmark, selected rows have a check or a filled radio, errors have an icon.
- **Screen readers** · A solve post reads as one summary first: "Lu Martins, 3×3, 8.42 segundos, Timer, recorde pessoal, com vídeo de 12 segundos". The Solve badge is announced as "Resolução com vídeo". Actions announce counts and state: "Reagir, 124 reações, você reagiu com fogo".
- **Time format** · Visible times keep the decimal point (UI-01). Accessible labels read numbers naturally in Portuguese.
- **Focus** · Opening a sheet moves focus to its title; closing returns it to the control that opened it. The composer traps focus inside sheets.
- **Text scaling** · At 200% text the result strip wraps chips under the time; actions keep icons and drop counts into a second line; captions keep full text.
- **Motion** · See [reduced motion](#reduced-motion).
- **Language** · Portuguese copy throughout the UI. Keep English and Portuguese lengths in mind; the longest strings in this document were tested at 390 px.

## Responsive behavior

| Width | Layout |
| --- | --- |
| 320 to 359 px | Same anatomy. Gutters 16 px. Result chips wrap. Composer field rows keep labels on top of values |
| 360 to 599 px | Reference layout at 390 px, gutters 20 px |
| 600 to 1023 px | Feed column capped at 600 px, centered. Sheets become centered dialogs at 520 px. Bottom bar stays |
| 1024 px and up | Left sidebar navigation from the PRD list. Feed column 600 px. A right column may hold suggestions and the member's PB summary. Composer opens as a 640 px dialog; preview appears side by side with the form |

Video keeps its aspect inside the media frame at every width. Landscape phones show the video full-screen when the member taps expand in post details.
