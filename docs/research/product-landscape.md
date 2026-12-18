# CubeCore · Product landscape and beta tests

18 December 2026 · Desk research for the [product specification](../product/prd.md) and [first beta](../engineering/beta.md)

**Recommendation.** Start with two cubers and one teachable moment. A creator shares a video and attaches the case they used. A follower can study that case in 3D, practice it offline with an ordinary cube and return to the discussion. Test whether that exchange makes either person come back. Keep practice results private until the member chooses to post.

Several products already combine timing, teaching and community. [Cube Rats](https://cuberats.com/) does this in Brazil, [CubeDesk](https://www.cubedesk.io/cubedesk-vs-cstimer) shows official results beside practice and [Cube Coach](https://cubecoach.app/blog/share-rubiks-cube-solves-challenge-friends) lets followers try the posted scramble. A broad feature list alone gives a cuber little reason to switch.

This review uses first-party product pages, developer documentation, developer-supplied store descriptions and public source repositories. It establishes advertised capabilities. It does not establish adoption, quality, continued availability of every feature or demand for CubeCore. No accounts were created, apps installed or private user data collected. The mobile apps and signed-in flows still need hands-on tests.

## Closest alternatives

| Product | Public evidence | Decision to test in CubeCore |
| --- | --- | --- |
| [Cube Rats · Cuber Brasil](https://cuberats.com/) | Supports a standard timer, guided smart-cube learning, a social feed, events and store rewards. Its [rules](https://cuberats.com/regras/) document account verification through WCA. [Cuber Club](https://cuberbrasil.com/pages/club-ranking) displays official times for participating members. | Treat it as a close alternative for Brazilian cubers. Ask people who already use it to share a teachable video, repeat the lesson on an ordinary cube and identify which results came from a competition. |
| [Cube Coach sharing guide](https://cubecoach.app/blog/share-rubiks-cube-solves-challenge-friends) and [3D lessons](https://cubecoach.app/learn) | Opt-in posts, following and discovery, comments, reactions, replay for connected cubes, a button to attempt the same scramble and interactive instruction. | Distinguish **Try this scramble** from **Learn this case**. The latter opens a reviewed explanation of a repeatable pattern. An author selects the case explicitly. No video analysis is required. |
| [CubeDesk](https://www.cubedesk.io/cubedesk-vs-cstimer) | Synced history, public profiles, friends, shareable solves, community trainers and WCA results. Its own comparison says it needs a connection. Its [timer](https://www.cubedesk.io/) offers a demo before account creation. | Keep the agreed login requirement. Measure friction from a shared link and resume the exact post after login. Test an offline restart after an authenticated visit. |
| [NexusTimer](https://nexustimer.com/) | Installable offline timer, algorithms, messages, profiles, multiplayer and local use before registration. The FAQ describes csTimer and Twisty Timer imports, with csTimer sessions initially assigned to 3×3. | Benchmark phone and desktop continuity. Detect event mappings where reliable and ask before assigning an ambiguous session. Show the number of pending local solves. |
| [Cubing Chain · developer listing](https://apps.apple.com/th/app/cubing-chain-cube-battle/id6761001947) | Describes a social wall for photos and solves alongside a timer, algorithm collection and ranked matches. | Keep questions, ordinary videos and Solve posts in the same feed. Delay battles until repeat use justifies another mode. |

### Cube Rats and WCA overlap

Separate three experiences when comparing these products. Public documentation is enough to establish feature overlap. It does not reveal how Cube Rats obtains or refreshes its data.

| User question | What the public material supports | CubeCore implication |
| --- | --- | --- |
| Can I prove I own a WCA account? | [Cube Rats verification instructions](https://cuberats.com/regras/) direct a competitor to sign in on the WCA site. A separate video verification path is available. | Call our badge **WCA linked**. Linking alone is already available elsewhere. |
| Can I see real WCA results? | [Cuber Club's WCA tab](https://cuberbrasil.com/pages/club-ranking) describes official WCA times for members. This establishes a member ranking. Coverage of every WCA competitor, historical position, upcoming competition and record update remains unverified. | Test how easily a member finds official history, an upcoming competition and a dated source. Avoid claims of exclusivity. |
| Is a time in the app's official mode a WCA result? | [Cube Rats ranking rules](https://cuberats.com/regras/) describe a separate competition-style list based on smart-cube sets. This mode records activity inside the product. | Reserve the WCA result label for an imported, attributed record. Keep the timer source, video evidence and verified account as distinct facts. |

The immediate overlap is real for training, social interaction and account verification. The degree of direct competition depends on which activity people would switch for. During the Brazilian study, ask each participant to demonstrate the same tasks in their current app first. Record success, time, help needed and whether they would adopt CubeCore alongside or instead of that app.

## Specialist references

| Reference | What is useful | What it implies for the first release |
| --- | --- | --- |
| [csTimer](https://cstimer.net/) | Event and subset scrambles, case selection, session statistics, offline use after loading, file backups and restore options. | Protect the path from stop to next scramble. Save locally before exposing sharing controls. Test a real backup before making migration claims. |
| [CubeTime](https://apps.apple.com/us/app/cubetime/id1600392245) and [Twisty Timer](https://github.com/aricneto/TwistyTimer) | CubeTime describes multiphase sessions, competition simulation and charts. Twisty Timer documents a native Android timer using TNoodle. | Use both as mobile references. Test thumb reach, hold feedback, accidental stops and immediate penalty correction on a phone. Defer multiphase simulation. |
| [SpeedCubeDB · PLL](https://speedcubedb.com/a/3x3/PLL) | Cases have a setup, a standard algorithm, alternatives, move metrics and community votes. | Teach one reliable option first. Give each case a stable link and explicit orientation so the diagram, animation and practice setup agree. Distinguish editor review from popularity. |
| [Cubeast](https://www.cubeast.com/) | Bluetooth turn data supports phase analysis, recognition and execution times, targeted exercises and shareable analysis. | A stopwatch captures duration. Claim phase splits only when the member records them or reliable move data exists. A video attachment alone supplies no turn trace. |
| [cubers.io · project documentation](https://github.com/euphwes/cubers.io) | Documents weekly WCA-style online competitions with bonus events and event results. Live service availability was not confirmed. | An example of a recurring community activity for later. Keep any future community rankings clearly distinct from WCA standings. |

## What to reuse, build or leave alone

| Decision | Boundary and evidence |
| --- | --- |
| Evaluate **cubing.js** for practice | [Scramble API](https://js.cubing.net/cubing/scramble/) generates event-specific sequences and documents filtering limitations and unofficial use. [TwistyPlayer](https://js.cubing.net/cubing/twisty/) displays algorithms. Start with one local 3×3 case and verify the solved end state, orientation, touch controls, offline assets and fallback diagram. Avoid relying on experimental controls without a versioned adapter. |
| Review the exact release before distributing | The [project licensing notes](https://github.com/cubing/cubing.js#license) describe using the library under MPL terms, dual licensing of original code and separately licensed dependencies. Keep notices and record the source version. Review source availability obligations and any changed files before release. |
| Build timer behavior, imports and the social experience independently | [csTimer](https://github.com/cs0x7f/cstimer), [CubeDesk](https://github.com/kash/cubedesk) and [Twisty Timer](https://github.com/aricneto/TwistyTimer) identify GPL-3.0 licenses. Use observed workflows and user-exported data to define compatibility. Review distribution obligations before copying, porting or embedding code. A public repository alone does not grant blanket rights to its content. |
| Create the educational catalog | Write original explanations and examples, produce diagrams from puzzle states and commission or obtain permission for videos. Link to useful external reference pages. Do not ingest a competitor's catalog, comments, votes, screenshots or tutorial media without rights review. |
| Connect WCA identity | [WCA OAuth guidance](https://docs.worldcubeassociation.org/knowledge_base/v0_api.html) describes authorization for linked accounts. Keep CubeCore sign-in separate. Show **WCA linked** only after the callback confirms ownership. Support a linked account with no competitor ID and allow disconnect. |
| Source official results and standings | Use the [official results export and its Allowed Use section](https://www.worldcubeassociation.org/export/results). Display the required WCA ownership and maintenance notice, source URL and actual snapshot date wherever results are republished. Preserve the release metadata. Check attribution in shared images as well as screens. Treat data freshness separately from account linkage. |
| Verify future events and news | Cross-check upcoming entries against the [WCA calendar](https://www.worldcubeassociation.org/competitions). A historical export alone cannot establish complete future coverage. Test postponements and cancellations. Compare snapshots before announcing a new record. The [WCA data overview](https://docs.worldcubeassociation.org/knowledge_base/wca_data_overview.html) distinguishes WCA exports from an endorsed third-party read API. Never promise live final results from periodic ingestion. |

### Migration is a trust test

The [CubeDesk import guide](https://www.cubedesk.io/guides/migrate-from-cstimer) explicitly warns that importing the same file again creates more sessions. It documents omitted inspection times, splits and options. The [NexusTimer FAQ](https://nexustimer.com/) describes manual event reassignment. These are specific problems worth testing before prioritizing additional charts.

1. Generate a small synthetic backup in csTimer. Include a 3×3 session, one-handed attempts, a +2, a DNF, notes, dates and two legitimately identical times. Add a multiphase session if supported by the export.
2. Preview counts, event guesses, penalties, rejected rows and unsupported fields. Never silently map all sessions to 3×3. Allow cancellation before writing.
3. Import, re-import the same backup and then try an overlapping newer backup. Preserve distinct attempts that share a time. Compare counts, penalties and averages with the source. Confirm that existing CubeCore sessions remain intact.
4. Export again and check the resulting data. Record any loss before describing compatibility. Prefer synthetic or explicitly donated, anonymized fixtures for a future repository test suite.

## Suggested first experience

| Step | Member action | Product rule |
| --- | --- | --- |
| Discover | Open a follower's 3×3 video, tagged with a reviewed PLL case | The Solve badge requires a video, event and result. Timer or manual entry describes the input. Only an imported competition record carries WCA attribution. |
| Understand | Tap **Learn this case**, rotate the cube, step back and replay | Keep the case name, setup orientation and notation visible. Include a static alternative and text instructions. A video without an attached case remains an ordinary viewing experience. |
| Practice | Start a focused drill, then switch to full solves | Mark a drill as a drill. Exclude case repetitions from full-solve PBs, averages, official results and rankings. Provide the same distinction when repeating a known scramble. |
| Return | Reopen the installed app offline after sign-in, then sync | Preserve the case and each attempt through restart. Do not publish or expose local history during reconnection. |
| Contribute | Share a full solve with video or leave advice on the original post | Preview the audience and the optional fields. Never require posting to finish a lesson. A video-free time card remains a proposal in the PRD. |

## Proposed Brazilian beta study

Recruit 12 volunteers in three overlapping interest groups, with four primary participants each. Include four beginners, four regular timer users and four WCA competitors. Include people familiar with Cube Rats, ordinary cubes, both phone operating systems and desktop practice. Use consenting adults for the initial study. Ask each participant to show their existing routine before introducing CubeCore. Pair testers for the social task. Use test accounts for privacy and negative cases.

These are proposed thresholds for deciding the next iteration. They are not measured outcomes or population estimates.

| Hypothesis | Task and decision criterion | If it fails |
| --- | --- | --- |
| The shared link survives sign-in | At least 10 of 12 return to the intended authorized post without help. A non-follower sees no private content. | Repair the redirect or access checks before recruiting more people. |
| A video can start a lesson | At least 8 of 12 find the linked case, demonstrate the correct starting orientation and finish one drill unaided. | Test the action label, setup diagram and playback controls separately. |
| Practice remains trustworthy | Each tester saves five attempts offline and reconnects twice. Require zero lost, duplicated or cross-account attempts and zero drill results in full-solve PBs. | Block wider release and reproduce the failing device sequence. |
| People understand evidence | Show a linked member's practice video and an imported result. Ask which counts toward a WCA ranking and why. Require all 12 to identify the official result correctly. | Rework source labels before enabling competitive announcements. |
| Feedback motivates return | In the seven days after the guided session, count voluntary second practice days, cases opened from someone else's post and replies from a different member. Interview at least one returning and one non-returning member when available. | If practice repeats but social use does not, test more useful teaching prompts before building competitive modes. |

Collect task outcomes and opt-in notes. Keep message bodies, videos, raw backup files and exact locations out of analytics. A small guided study can reveal usability defects. Broader retention and willingness to switch need a separate cohort.
