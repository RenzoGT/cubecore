# CubeCore · Product specification v2

18 December 2026 · Product decisions from the founder's 68 answers

CubeCore is a social hub for cubers. A member can discover a solution in the feed, learn it on an interactive cube, practice offline, share a video and follow the same people into official competition. The home screen is a visual social feed. The timer is always one tap away.

This document supersedes conflicting scope and stack choices in the December 17 handoff. It describes intended behavior. The [delivery plan](../engineering/beta.md) distinguishes the proposed first build from the full MVP and records what exists in the repository.

## Founder update · Login and mobile acceptance

Follow the [login and phone decisions](../harness/parallel.md#product-decisions) for the System default with Light fallback, settings-only theme, compact flag switch, decorative motion and first-class Google and Apple sign-in. Defer PWA installation and founder phone testing to roughly 80–90% MVP readiness. Design mobile first now. These decisions supersede earlier conflicting preferences.

## Founder update · Atlas review

Follow the [Atlas decisions](../harness/atlas-r1.md) for private onboarding, community creation, message requests, deletion and upload targets. These describe intended behavior. Existing contracts remain in effect until revised and tested.

## Audience and priorities · Q1–6

Launch internationally in English and Brazilian Portuguese, starting with a Brazilian beta. Welcome beginners, competitors, collectors and creators. Anyone with a CubeCore account can take part. WCA membership is optional. Start with the official WCA events as the structured event catalog. Teach 3×3 first.

| Area | Relative attention | What the member gets |
| --- | ---: | --- |
| Community | 35% | Find people, share videos and talk to other cubers |
| Training | 20% | Practice anywhere and keep a reliable history |
| Learning | 20% | Understand a case, practice it and see progress |
| WCA and competition | 20% | Find official results, rankings and upcoming events |
| Progression | 5% | See meaningful milestones and maintain habits |

These weights guide product discussion. They do not allocate engineering hours. CubeCore is primarily a personal portfolio project with room to become a business. Keep core social features, timing, essential statistics and basic learning free. Consider paid AI, advanced analysis and customization later. Pricing and billing are deferred.

## Social home · Q7–14, Q20, Q28

Use a familiar photo and video feed with one composer, one post detail view and one interaction model. A post can include text, ordered photos, video, mentions, up to ten normalized hashtags and optional training data. Authors can edit and delete their posts. A plain text post remains valid. People can ask questions in ordinary posts. A separate Q&A area, accepted answers and voting are deferred.

| What the author shares | What appears in the feed |
| --- | --- |
| A photo, text, question or ordinary video | A standard post |
| A solve with video, event and result | The same post layout with a **Solve** badge, result and source |
| A training session | A post with a summary of selected statistics. Individual attempts stay private unless explicitly shared |
| A single time without a video | **Proposed** · Allow a standard post with a time card. Never grant the Solve badge |

**Video is mandatory for the Solve badge.** Show how the result was recorded (Timer or Manual), whether video is attached, and whether an official result was actually imported from WCA. These facts are independent. Neither a video nor a linked WCA account validates a practice time. Never let the author manually designate a result as official.

From the timer, prefill the event and result, offer video attachment, a caption, optional scramble and averages, a preview and image export. Preserve optional method, brand and model. Publishing always requires an explicit action. Proposed behavior for later edits is to preserve the shared snapshot, flag or remove invalid references and let the author delete the post independently of their training history.

### Discovery and interaction

- **Following** shows eligible posts from followed accounts in reverse chronological order. **For You** starts with transparent rules based on interests, events, recency and popularity. A new member can discover content immediately. Avoid duplicates across pages.
- Explore supports user and hashtag search, recent and popular content, and time filters. Include CubeCore-run and unofficial communities. Examples include Beginners, CFOP, Roux, Blindfolded, Square-1, Hardware, Reconstruction and regional groups. Any eligible signed-in member can create a community without prior staff approval. Defer community administration, roles, moderator appointments and management dashboards until after MVP. Keep member reporting, blocking and a platform safety review path. Unofficial groups do not imply WCA recognition.
- MVP interactions include follows, requests for private accounts, comments with one visible reply level, multiple reaction choices, saved posts, links, mentions, **private messages** and in-app notifications. Start with heart, fire, applause, mind-blown and laughter. Proposed rule is one reversible reaction per person per post.
- Notify members about follows and requests, replies, comments, reactions, mentions and achievements. Protect private content in previews. Push, email digests, reposts, stories and livestreams can follow.
- **Proposed first messaging release** · One-to-one text with message requests or mutual follows, participant-only access, block and report, rate limits and an abuse review path. Decide who may contact younger members before opening messaging. Defer group chat and attachments.

## Training · Q15–22, Q56

Build a daily-use timer. Require a signed-in CubeCore account, including for training. After initial online sign-in, a returning member can open the installed app offline, generate scrambles, time attempts, apply penalties, browse history and calculate statistics locally. Never require a network round trip to start, stop or save a solve.

| Priority | Capabilities |
| --- | --- |
| Essential | Spacebar and touch, event scrambles and diagrams, configurable inspection, +2, DNF, deletion, manual entry, multiple sessions and history |
| Essential | Best and worst, session mean, rolling Ao5, Ao12, Ao50 and Ao100, and personal best detection where applicable |
| High | Progress charts, consistency and standard deviation, notes, timer customization, csTimer and CSV import, export and backup |
| Later | Advanced statistics, Stackmat, smart cubes and additional training hardware |

Respect event-specific scoring. Fewest Moves and Multi-Blind need distinct representations. Keep original values, penalties and displayed results separate. A personal best in practice is distinct from an official personal record. Test averages with ties, insufficient samples, penalties and DNFs.

Protect each member's local history on shared devices. Show pending synchronization and retry safely without creating duplicates. Decide offline session lifetime, logout with unsynced data, edit conflicts and deletion behavior before broad rollout. Prevent a second account from reading or syncing the first account's attempts.

Let members choose which charts, personal bests and sessions other people can see. Propose private training by default. Goals can cover a target average, practice volume, a technique or algorithms learned. A goal can be personal even when the profile is public.

## Learn · Q23–29

Combine curated lessons, an algorithm library, guided practice and community tutorials. Label reviewed material clearly. Members can share tips and tutorials without gaining editorial privileges. Start with a beginner-to-sub-30 journey and useful CFOP reference material for experienced solvers.

1. Learn beginner 3×3, then the structure of CFOP.
2. Practice cross and intuitive F2L, then two-look OLL and PLL.
3. Learn full PLL followed by full OLL, then advanced F2L.
4. Expand into Roux, alternative methods and other events.

Each case should connect a diagram to an **interactive 3D cube** with play, pause, step forward and back, replay and speed control. Include recognition advice, notation, finger tricks, alternate algorithms, videos, discussion, favorites, learned status and a direct practice action. A learner should be able to repeat a specific case without searching for it again in the timer.

The algorithm trainer records case-specific recognition and execution practice. Expand from selected OLL and PLL cases to F2L, cross, recognition and spaced review. AI coaching and analysis are candidates for a later paid feature.

## WCA and competition · Q30–36

Members sign into CubeCore and can then connect or disconnect WCA from settings. Resolve account ownership through WCA OAuth. Handle accounts without an official competitor ID, conflicting links, revoked access and stale results. Show the last successful update. The linked-account badge describes the connection only.

| Surface | Intended behavior |
| --- | --- |
| Profile | WCA ID, country, official singles and averages by event, placements, medals, podiums, records, competition history, progression and links to the source |
| Rankings | Official world, continental and national standings by event when available. Preserve event units, ties, source and update date |
| Calendar | Official WCA competitions only, with country, region, event and date filters and a link to the organizer's official page. Verify coverage of upcoming events, cancellations and changes |
| News | Generate attributed, deduplicated updates about published records, podiums and improvements. Respect privacy and avoid announcing provisional results as final |

Start with profiles, results, competitions and rankings. Separate community and friends' training rankings from official standings. Challenge rankings depend on a future challenge feature. A broader competitive center can follow. Side-by-side competitor comparison and friend challenges are out of current scope.

## Identity, progression and equipment · Q37–41

- Profiles bring together avatar, name, unique handle, bio, country or region, links, follower and post counts, optional banner, preferred event, method and equipment. Use Posts, Solves, Stats, WCA and Badges as the starting tabs. Inherit private follow approval and revocation from the original specification.
- Support badges, levels, XP and optional learning and practice streaks. Reward milestones and helpful contributions while limiting repetitive activity. Define eligibility, evidence, revocation and anti-spam rules before awarding performance badges.
- Begin equipment support with each member's main puzzle per event. Expand into a personal collection with model, setup, lubricants, reviews and wishlist later.

## Experience and access · Q42–46

Keep the name **CubeCore**. The founder selected [Three faces](../design/identity.md) as the visual direction. Preserve the yellow, orange and blue cube in light and dark modes. Center Following and For you together in the feed. The founder approved all 16 [mobile screen references](../design/studio/README.md) in light and dark. Apply the [frontend standard](../design/studio/frontend.md) across form factors. Feature specifications still govern behavior and access. Use a minimal, modern interface with expressive motion, a reduced-motion option, accessible focus and keyboard controls. Keep animation off the timing path.

The Learn player should show a physical-looking 3×3 with rounded pieces and facelets, legible gaps and restrained highlights. Keep the six instructional colors stable across themes. Hide floating hints by default. The [3D architecture](../architecture/cube-3d.md) separates mathematical correctness from presentation.

| Platform | Initial navigation |
| --- | --- |
| Mobile web and PWA | Home · Explore · Timer · Learn · Profile. Provide direct access to inbox and notifications |
| Desktop | Home · Explore · Timer · Performance · Learn · Competitions · Rankings · Notifications · Profile · Create, plus inbox |

Start with web. Schedule the installable PWA by MVP readiness. Prepare native mobile work early and prioritize it immediately after that beta. Use [React Native](../adr/0007-mobile.md) for Android and iOS. Retire the three-framework comparison.

**Access rule** · Require login for the product. For now, treat public profiles as visible to signed-in members. A shared link should resume at its destination after login and recheck authorization. Public indexing of member content from the older plan needs a separate decision. Keep private posts, statistics, messages and media out of public caches and metadata.

## Beta feedback · Q67–68

Invite Brazilian testers once a useful build is ready. The founder may recruit through Reddit and cubing groups. No outreach has been scheduled. Ask testers to learn a case, train offline, return online, share a video and find a competition. Record where they stop, whether they return to train and whether other members respond. Track sync failures and duplicate attempts alongside sign-ups, activity, posts, comments and reactions.
