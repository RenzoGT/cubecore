# Research

This note records what was studied before drawing and which principles survived into the design. Reference products are analysed for patterns only. Nothing here copies another product's look, and CubeCore's own identity in the [identity record](../identity.md) and the [frontend standard](../studio/frontend.md) wins every conflict.

## Design skill repositories

Both repositories were cloned read-only at the revisions below and read as reference material. No script from them was executed.

| Repository | Revision | What was used |
| --- | --- | --- |
| [nextlevelbuilder/ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill/tree/04665d8cfaaa4d2ea8e87f759de2cd3a95b3d05f) | `04665d8` | Product rows for social media, fitness and video streaming; UX rows for autoplay, loading, empty and error states; quick reference on accessibility, touch, animation and forms |
| [ceorkm/mobile-app-ui-design](https://github.com/ceorkm/mobile-app-ui-design/tree/0ad61f025fc647417d4b8fb0ca786cb493c5156a) | `0ad61f0` | Skill guide and industry conventions: thumb zone, peak-end moments, empty states, four sizes and two weights, 8 pt grid |

The Studio already ran the first repository's search engine at an earlier revision for the approved screens. See the [Studio README](../studio/README.md).

### Rules adopted from them

| Rule | Source | Where it lands |
| --- | --- | --- |
| Video starts muted, plays only when visible, has a visible sound control and captions when available | ui-ux-pro-max UX rows on autoplay | [Video component](components.md#post-video), [interactions](interactions.md#video-playback) |
| Loading uses skeletons shaped like the real content; errors say what happened and offer the next action | ui-ux-pro-max loading and error rows | [04](light/04-feed-carregando.png), [06](light/06-feed-erro.png), [F11](light/F11-falha-envio.png) |
| Empty states teach the next step instead of showing a blank list | both | [05](light/05-feed-vazio.png) |
| Sheets that hold unsaved input ask before dismissing; forms autosave | ui-ux-pro-max forms rows | [14](light/14-descartar.png), "Rascunho salvo neste aparelho" lines |
| Exit motion is faster than enter; stagger lists by 30 to 50 ms; press feedback scales between 0.95 and 1.05 | ui-ux-pro-max animation rows | [Motion table](interactions.md#motion) |
| Primary actions sit in the lower half; targets are at least 44 px | mobile-app-ui-design thumb zone | Fixed action bars in the composer and preview, actions row in each post |
| Celebrate at the end of the flow, not during it | mobile-app-ui-design peak-end | Toast after publishing in [F09](light/F09-publicado.png), personal best chip in the Timer |
| Four type sizes and two weights per screen where possible | mobile-app-ui-design | Post anatomy uses 30, 15, 13 and 12 px with 400 and 650 |

## Reference products

| Product | Pattern studied | What CubeCore takes | What it avoids |
| --- | --- | --- | --- |
| Strava | Activity cards highlight a few notable stats and achievements; details sit one level deeper; chronological feed is an opt-in setting; year-end recaps are shareable cards | A result strip with the three facts that matter (time, source, PB) and a details sheet behind it. Following stays reverse chronological, as the PRD already says | Long stat grids in the feed. Direction B in the [feed explorations](explorations/feed-directions.png) shows why |
| Instagram | Media first, actions row under the media, save as a private bookmark, close-friends audience | Actions row and private saves. A two-step audience instead of a list picker | Full-bleed media that turns text posts into second-class content |
| Threads | Text-first conversation, one-level replies, discard or save draft sheet | One reply level, draft sheet with Save as the primary action ([14](light/14-descartar.png)) | Quote posts and reposts, which the PRD defers |
| TikTok | Vertical video, muted autoplay with one sound toggle, upload progress while the author keeps editing | Global sound toggle, background upload in the composer, processing state visible only to the author | Endless immersive feed as the default. Kept as a future video mode (direction A) |
| Letterboxd | Logging a film is separate from reviewing it; a diary is private until a review is written | The Timer saves training privately. Sharing creates a separate post snapshot only on confirmation | Star ratings and lists, which do not apply |
| Duolingo | Streaks and milestones celebrate progress; reminders are friendly | Personal best chip and a notification that invites sharing a new PB ([22](light/22-notificacoes.png)) | Mascots, leagues and pressure mechanics |
| Speedcubing timers (csTimer exports, Cuberly, CuberPal, Kubo, SubX share cards, SpeedSolving forum threads) | Solves are shared as stat cards or replays; video lives on other platforms; forums ask for reconstructions and feedback | A Solve badge tied to real video, a "Pede feedback" chip, an optional scramble and a "Treinar com este scramble" action | Presenting a practice time as official. None of these apps validate times, and neither does CubeCore |

Strava references: the support article on [activity stats in the feed](https://support.strava.com/en-us/articles/15401664-activity-stats-in-the-feed) and the Strava design team's essay on how athletes use the feed. Letterboxd reference: the [about page](https://letterboxd.com/about/). Other products were studied from their current public apps and general knowledge; their interfaces change often, so no screenshot is stored here.

## Principles

1. **Content before decoration.** One divider between posts, no card inside a card, shadows only on floating layers such as sheets, the reaction picker and toasts.
2. **The result reads at a glance.** Time with a decimal point in 30 px tabular figures, then source and PB. Everything else is one tap away.
3. **Publishing is always a choice.** Training data is private by default. The Timer never publishes. A linked solve always goes through a preview.
4. **The author controls what leaves.** Required facts are shown locked, optional facts start unchecked, and notes and session history can never be selected.
5. **Evidence without confusion.** Timer, Manual, video and WCA are separate facts with separate visuals. Only imported WCA results carry the word "oficial".
6. **One hand, one thumb.** Primary actions in the lower half, 44 px targets, sheets instead of new screens for short choices.
7. **Same identity, both themes.** Three faces colors, Inter, the cube art and the yellow tab mark appear unchanged. Dark mode is a variable mode, not a redraw.
