# Product atlas · Settings register

[Atlas](README.md) · [Inventory](inventory.md)

Every setting in the MVP, with what it offers, what a new member gets, its effect, where it is kept, who can change it, what happens when saving fails and the screen it returns to. 63 entries. A community has no settings in the MVP. Its [management frames](inventory.md#k16) are deferred. Statuses follow the [inventory](inventory.md).

Switches and radio rows without a footer save on tap and confirm with an undo ([S47](inventory.md#s47)). Forms with a footer warn before discarding ([S49](inventory.md#s49)). Account and privacy changes need the network and are never queued ([S50](inventory.md#s50)).

## Account and security

| Setting | Options | Default | Effect | Kept in | Who can change it | When saving fails | Way back | Status | Frames |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Display name | Text, 1 to 50 characters | Name given at sign-up | Changes on profile, posts and comments | account | Signed-in owner | Field error, text kept | [P14](inventory.md#p14) | Approved reference | [P14](inventory.md#p14) |
| Profile photo | Camera, gallery, remove | Initials on brand color | Changes everywhere the member appears | account | Signed-in owner | Keeps the current photo and offers retry | [P14](inventory.md#p14) | Proposed | [P15](inventory.md#p15) |
| Bio | Text, up to 160 characters | Empty | Changes the profile header | account | Signed-in owner | Field error, text kept | [P14](inventory.md#p14) | Proposed | [P14](inventory.md#p14) |
| Handle | None. Read only after sign-up | Chosen at sign-up | Identifies the member in links and mentions | account | Signed-in owner | Does not apply | [S02](inventory.md#s02) | Approved reference | [S03](inventory.md#s03) |
| Email | New address confirmed by code | Sign-up address | Receives codes and security notices | account | Owner, with a sign-in from the last 5 minutes | Old address stays until the new one is confirmed | [S02](inventory.md#s02) | Decision pending | [S04](inventory.md#s04) |
| Password | Create, change | None for Google and Apple sign-ups | Adds or changes the secondary way to sign in | provider | Owner, with a sign-in from the last 5 minutes | Neutral error, nothing changes | [S02](inventory.md#s02) | Proposed | [S05](inventory.md#s05) |
| Google | Link, unlink | Linked when used to sign up | Adds or removes a way to sign in. The last one cannot be removed | account | Owner, with a sign-in from the last 5 minutes | Conflict does not disclose the owner | [S02](inventory.md#s02) | Proposed | [S06](inventory.md#s06) [S07](inventory.md#s07) [S08](inventory.md#s08) [A20](inventory.md#a20) |
| Apple | Link, unlink | Not linked | Adds or removes a way to sign in. The last one cannot be removed | account | Owner, with a sign-in from the last 5 minutes | Conflict does not disclose the owner | [S02](inventory.md#s02) | Proposed | [S06](inventory.md#s06) [S08](inventory.md#s08) |
| WCA connection | Connect, reconnect, disconnect | Not connected | Shows official results, apart from practice | account | Signed-in owner | Keeps dated results and shows their age | [S02](inventory.md#s02) | Proposed | [S02](inventory.md#s02) [W02](inventory.md#w02) [W10](inventory.md#w10) |
| Open sessions | End one, end all others | All sessions stay for up to 30 days | The ended device must sign in again | account | Owner, with a sign-in from the last 5 minutes | List reloads, session keeps its row | [S02](inventory.md#s02) | Proposed | [S10](inventory.md#s10) [S11](inventory.md#s11) [S12](inventory.md#s12) |
| Sign out | Sign out, sync, export, keep locked, discard | Does not apply | Closes this device. Pending solves need a destination first | device and account | Signed-in owner | Device locks first, revocation is queued when offline | [S01](inventory.md#s01) | Proposed | [S51](inventory.md#s51) [S52](inventory.md#s52) |
| Delete account | Export, confirm with a recent sign-in, cancel or reactivate for 30 days | Does not apply | Hides the profile and content at once and ends sessions. Deletion starts after the window | account | Owner, with a sign-in from the last 5 minutes | Nothing is hidden or deleted without server confirmation. S59 offers retry | [S02](inventory.md#s02) | Founder decision | [S13](inventory.md#s13) [S09](inventory.md#s09) [S14](inventory.md#s14) [S15](inventory.md#s15) [S59](inventory.md#s59) [S60](inventory.md#s60) [S61](inventory.md#s61) [S62](inventory.md#s62) [S63](inventory.md#s63) |

## Privacy and safety

| Setting | Options | Default | Effect | Kept in | Who can change it | When saving fails | Way back | Status | Frames |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Profile visibility | Private (approved followers), public (all signed-in members) | Private. The service still creates public profiles | Changes who sees the profile and posts. Never opens training or notes. Accepted followers stay | account | Signed-in owner | Returns to the server value and says which audience is in effect | [S17](inventory.md#s17) | Founder decision | [O02](inventory.md#o02) [O11](inventory.md#o11) [O12](inventory.md#o12) [S18](inventory.md#s18) [S19](inventory.md#s19) [S53](inventory.md#s53) [S54](inventory.md#s54) [S48](inventory.md#s48) |
| Audience of new posts | Approved followers, all members | Approved followers | Preselects the audience in the composer. Old posts do not change | account | Signed-in owner | Returns to the server value | [S17](inventory.md#s17) | Proposed | [S57](inventory.md#s57) |
| Training statistics audience | Only me, followers, all members | Only me | Shows or hides the training tab | account | Signed-in owner | Returns to the server value | [S17](inventory.md#s17) | Approved reference | [S20](inventory.md#s20) [S21](inventory.md#s21) |
| Personal bests audience | Only me, followers, all members | Only me | Shows or hides personal bests | account | Signed-in owner | Returns to the server value | [S17](inventory.md#s17) | Proposed | [S20](inventory.md#s20) [S21](inventory.md#s21) |
| Charts, sessions and goals audience | Only me, followers, all members, one control each | Only me | Shows or hides each item. Notes never appear | account | Signed-in owner | Returns to the server value | [S17](inventory.md#s17) | Proposed | [S20](inventory.md#s20) [S21](inventory.md#s21) |
| Pending follow requests | Approve, decline | Pending until answered | Approval lets the person see posts for followers | account | Signed-in owner | Request stays pending | [I01](inventory.md#i01) | Approved reference | [P09](inventory.md#p09) |
| Who can ask to follow | All members, people with a connection in common, nobody | All members. Connections in common on protected accounts | Others see the button as unavailable, with no reason | account | Signed-in owner | Returns to the server value | [S17](inventory.md#s17) | Proposed | [S56](inventory.md#s56) |
| Message requests | All members, people who follow me, nobody | All members, always through Solicitações. Limited to approved connections on protected accounts | Others see “contato indisponível”, with no reason. Accepted conversations stay | account | Signed-in owner | Returns to the server value | [S17](inventory.md#s17) | Founder decision | [S22](inventory.md#s22) [I05](inventory.md#i05) [I06](inventory.md#i06) |
| Read receipts | On, off | Off. Never applies to requests | Shows when a message was read, both ways | account | Signed-in owner | Returns to the server value | [S17](inventory.md#s17) | Proposed | [S22](inventory.md#s22) |
| Mentions | All members, approved followers, nobody | Approved followers | Decides whether the @ becomes a link and sends a notice | account | Signed-in owner | Returns to the server value | [S17](inventory.md#s17) | Proposed | [S17](inventory.md#s17) [S58](inventory.md#s58) |
| Comments on my posts | Whoever sees the post, approved followers, nobody | Whoever sees the post. Approved connections on protected accounts | Hides the comment field for others, with no reason | account | Signed-in owner | Returns to the server value | [S17](inventory.md#s17) | Proposed | [S64](inventory.md#s64) |
| Blocked members | Block, unblock | Empty list | Ends contact both ways, also in communities and links | account | Signed-in owner | Block is confirmed only by the server | [S17](inventory.md#s17) | Proposed | [S25](inventory.md#s25) [S23](inventory.md#s23) [S24](inventory.md#s24) [R04](inventory.md#r04) |
| Account protections, 13 to 17 | Read. No switch until the rules are reviewed | On | Private profile, contact and comments only with approved connections, no suggestions | account | Nobody alone. Review pending | Protections stay on | [S01](inventory.md#s01) | Proposed | [S55](inventory.md#s55) [O15](inventory.md#o15) |
| My reports | Read status, add context | Empty list | Shows the progress and the result | account | Signed-in owner | Reload | [S17](inventory.md#s17) | Proposed | [M07](inventory.md#m07) |

## Family

| Setting | Options | Default | Effect | Kept in | Who can change it | When saving fails | Way back | Status | Frames |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Guardian link | Invite, resend, change address, end | None. Required in Brazil from 13 to 16 | Opens profile, posts and messages to the teen | account | Teen invites. Guardian accepts, declines or ends | The account stays limited until a guardian accepts | [S17](inventory.md#s17) | Founder decision | [F01](inventory.md#f01) [F02](inventory.md#f02) [F03](inventory.md#f03) [F04](inventory.md#f04) [F05](inventory.md#f05) [F06](inventory.md#f06) [F15](inventory.md#f15) [F16](inventory.md#f16) |
| New connections approved by the guardian | On, off | On | Each new connection waits for the guardian | account | Linked guardian | Request stays pending | [F12](inventory.md#f12) | Proposed | [F09](inventory.md#f09) [F13](inventory.md#f13) |
| Weekly summary | On, off | On | Sends time of use and new connections, never message text | account | Linked guardian | Returns to the server value | [F12](inventory.md#f12) | Proposed | [F09](inventory.md#f09) [F12](inventory.md#f12) [F14](inventory.md#f14) |
| Messages for the teen | Allowed with approved connections, off | Off | Opens conversations with approved connections only | account | Linked guardian | Returns to the server value, protection stays | [F12](inventory.md#f12) | Proposed | [F09](inventory.md#f09) [F12](inventory.md#f12) |
| Daily time limit | No limit, or a time chosen by the guardian | No limit | Warns the teen when the time ends. The Timer never stops in the middle of a solve | account | Linked guardian | Returns to the server value | [F12](inventory.md#f12) | Proposed | [F12](inventory.md#f12) |

## Experience

| Setting | Options | Default | Effect | Kept in | Who can change it | When saving fails | Way back | Status | Frames |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Language | Português (Brasil), English (United States) | pt-BR, or the saved choice | Changes the interface. Posts keep their language | device, then account after sign-in | Everyone, also on login | Previous language stays | [S01](inventory.md#s01) [A01](inventory.md#a01) | Approved reference | [S26](inventory.md#s26) [A01](inventory.md#a01) |
| Appearance | System, light, dark | System, light when the device reports no preference | Changes the theme of the app | device | Signed-in owner | Works offline | [S01](inventory.md#s01) | Approved reference | [S27](inventory.md#s27) |
| Reduced motion | Follow the system, always reduce | Follow the system | Stops decorative motion. Lessons go step by step. A device that already asks for less motion always wins | device | Everyone | Works offline | [S01](inventory.md#s01) | Proposed | [S28](inventory.md#s28) |
| Video autoplay | On, always muted at first. Off | On, off with data saver or reduced motion | Plays the visible video without sound | device | Signed-in owner | Works offline | [S01](inventory.md#s01) | Proposed | [S28](inventory.md#s28) |

## Training

| Setting | Options | Default | Effect | Kept in | Who can change it | When saving fails | Way back | Status | Frames |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Preferred event | Events delivered by the timer | 3×3 | Opens the Timer in this event | account, cached on device | Signed-in owner | Works offline, syncs later | [S30](inventory.md#s30) | Proposed | [S31](inventory.md#s31) |
| Main puzzle per event | Text, up to 60 characters. Show or hide on profile | Empty and hidden | Fills the puzzle of new solves | account | Signed-in owner | Text kept, retry | [S30](inventory.md#s30) | Proposed | [S32](inventory.md#s32) [S33](inventory.md#s33) |
| Inspection | On, off | On, 15 seconds | Adds 15 seconds before the solve | account, cached on device | Signed-in owner | Works offline | [S01](inventory.md#s01) | Approved reference | [S30](inventory.md#s30) [T10](inventory.md#t10) |
| Inspection cues | Sound on or off, vibration on or off | Sound on, vibration off | Plays at 8 and 12 seconds. The color change stays | device | Signed-in owner | Color and text cues remain | [S01](inventory.md#s01) | Proposed | [S30](inventory.md#s30) [T11](inventory.md#t11) |
| Hold to arm | 0.15 s, 0.3 s, 0.55 s | 0.3 s | Time to hold before the Timer is ready | account, cached on device | Signed-in owner | Works offline | [S30](inventory.md#s30) | Proposed | [S34](inventory.md#s34) [T08](inventory.md#t08) |
| Show time while solving | On, off | On | Shows the running time or only “Resolvendo” | account, cached on device | Signed-in owner | Works offline | [S01](inventory.md#s01) | Proposed | [S30](inventory.md#s30) [T14](inventory.md#t14) |
| Decimal places | 2 or 3. Stored in milliseconds | 2 | Changes the display, not the stored time | account, cached on device | Signed-in owner | Display only | [S01](inventory.md#s01) | Proposed | [S30](inventory.md#s30) |
| Offline training | Enroll, renew, remove | Off until accepted | Keeps the Timer and saved cases without network | device, 7 days at most | Signed-in owner | Never reports ready without verified files and grant | [S35](inventory.md#s35) | Proposed | [S39](inventory.md#s39) [S40](inventory.md#s40) [S41](inventory.md#s41) [N06](inventory.md#n06) |
| Import | csTimer, CSV with explicit mapping | Does not apply | Adds solves in a batch that can be undone | device, then account | Signed-in owner | Cancel writes nothing, a batch can be undone | [S35](inventory.md#s35) | Proposed | [D01](inventory.md#d01) to [D12](inventory.md#d12) |
| Export and backup | Full backup JSON, CSV | Full backup | Creates a file on the device | file saved by the member | Signed-in owner | Works offline | [S35](inventory.md#s35) | Proposed | [D13](inventory.md#d13) [D14](inventory.md#d14) |
| Clear device data | Sync, export, erase, cancel | Does not apply | Erases this device. The account stays | device | Signed-in owner | Blocked until pending work has a destination | [S35](inventory.md#s35) | Proposed | [S36](inventory.md#s36) |
| Sync | Sync now, retry, resolve conflict | Automatic when online | Sends pending solves and resolves conflicts | account | Signed-in owner | Queue is kept | [S35](inventory.md#s35) | Proposed | [Y01](inventory.md#y01) to [Y08](inventory.md#y08) |

## Learning and progress

| Setting | Options | Default | Effect | Kept in | Who can change it | When saving fails | Way back | Status | Frames |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Main method | Beginner, CFOP, Roux, ZZ | Beginner, or the optional interests | Sets the order of lessons and cases | account | Signed-in owner | Previous value stays | [S42](inventory.md#s42) | Proposed | [S42](inventory.md#s42) [S43](inventory.md#s43) |
| Interests | Events and current level | Empty. Never asked during sign-up | Sets first suggestions, the Timer event and the Learn path | account | Signed-in owner | Text kept, retry | [S42](inventory.md#s42) | Proposed | [O03](inventory.md#o03) [S42](inventory.md#s42) |
| Cross color | Six colors or neutral | White | Sets the orientation in lessons | account | Signed-in owner | Previous value stays | [S01](inventory.md#s01) | Proposed | [S42](inventory.md#s42) |
| Finger tricks | Show, hide | Show | Shows or hides hints in the player | account | Signed-in owner | Previous value stays | [S01](inventory.md#s01) | Proposed | [S42](inventory.md#s42) [L13](inventory.md#l13) |
| Player speed | Remember or start at 1× | Start at 1× | Sets the starting speed of the lesson | session, or account when remembered | Signed-in owner | Starts at 1× | [S01](inventory.md#s01) | Proposed | [S42](inventory.md#s42) [L08](inventory.md#l08) |
| Cases per round | 5, 10, 20, unlimited | 10 | Sets the length of a practice round | account | Signed-in owner | Previous value stays | [S01](inventory.md#s01) | Proposed | [S42](inventory.md#s42) [L14](inventory.md#l14) |
| Goals | Create, edit, pause, delete | None, private | Tracks progress on the profile tab | account | Signed-in owner | Draft kept | [P03](inventory.md#p03) | Proposed | [GOL1](inventory.md#gol1) to [GOL7](inventory.md#gol7) |
| Daily streak | On, off | Off and private | Shows the count to the owner | account | Signed-in owner | Previous value stays | [S01](inventory.md#s01) | Decision pending | [S42](inventory.md#s42) [P03](inventory.md#p03) |

## Notifications

| Setting | Options | Default | Effect | Kept in | Who can change it | When saving fails | Way back | Status | Frames |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Reactions, comments, mentions, followers | On, off, one control each | On | Adds or stops items in Atividade | account | Signed-in owner | Returns to the server value | [S01](inventory.md#s01) | Proposed | [S45](inventory.md#s45) [I01](inventory.md#i01) |
| Goals, achievements and case reviews | On, off | Goals on, reviews off | Adds or stops items in Atividade | account | Signed-in owner | Returns to the server value | [S01](inventory.md#s01) | Proposed | [S45](inventory.md#s45) |
| Saved competitions and official results | On, off | On | Adds or stops items in Atividade | account | Signed-in owner | Returns to the server value | [S01](inventory.md#s01) | Proposed | [S45](inventory.md#s45) |
| Security and moderation | None. Always on | On | Keeps account and moderation notices in Atividade | account | Signed-in owner | Does not apply | [S01](inventory.md#s01) | Proposed | [S45](inventory.md#s45) |
| Push and email digests | Not offered | Not offered | None | none | None | Does not apply | [S01](inventory.md#s01) | Post-MVP | [S45](inventory.md#s45) |

## Support and legal

| Setting | Options | Default | Effect | Kept in | Who can change it | When saving fails | Way back | Status | Frames |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Help and feedback | Search help, send feedback, attach diagnostics | Diagnostics off | Sends a message to the team | account | Everyone. Diagnostics need consent each time | Text kept, retry | [S01](inventory.md#s01) | Proposed | [U01](inventory.md#u01) to [U06](inventory.md#u06) |
| Terms and privacy | Read current and accepted versions | Current version | Records version and date of acceptance | account acceptance | Everyone | Cached copy with its date | [S01](inventory.md#s01) | Decision pending | [U07](inventory.md#u07) [U08](inventory.md#u08) |
| Date of birth | Entered once at sign-up. A correction goes to review | Empty, never prefilled | Chooses the protections of the account | account, never shown to members | Owner. The change needs a review | Sign-up does not go on. A correction in review keeps the current protections | [S55](inventory.md#s55) [O01](inventory.md#o01) | Decision pending | [O01](inventory.md#o01) [O10](inventory.md#o10) [O13](inventory.md#o13) [O14](inventory.md#o14) |
