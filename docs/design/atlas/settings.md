# Product atlas · Settings register

[Atlas](README.md) · [Inventory](inventory.md)

> **Batches 2 to 4, the checks and the area map are drafts.** Their previews are exported, but they are not in CubeCore-Atlas.fig yet. See [Progress](PROGRESS.md).

Every setting in the MVP, with what it offers, what a new member gets, where it is kept and what happens when saving fails. 53 entries. Statuses follow the [inventory](inventory.md).

Switches and radio rows without a footer save on tap and confirm with an undo ([S47](inventory.md#s47)). Forms with a footer warn before discarding ([S49](inventory.md#s49)). Account and privacy changes need the network and are never queued ([S50](inventory.md#s50)).

## Account and security

| Setting | Options | Default | Kept in | When saving fails | Who can change it | Status | Frames |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Display name | Text, 1 to 50 characters | Name given at sign-up | account | Field error, text kept | Signed-in owner | Approved reference | [P14](inventory.md#p14) |
| Profile photo | Camera, gallery, remove | Initials on brand color | account | Keeps the current photo and offers retry | Signed-in owner | Proposed | [P15](inventory.md#p15) |
| Bio | Text, up to 160 characters | Empty | account | Field error, text kept | Signed-in owner | Proposed | [P14](inventory.md#p14) |
| Handle | None. Read only after sign-up | Chosen at sign-up | account | Does not apply | Signed-in owner | Approved reference | [S03](inventory.md#s03) |
| Email | New address confirmed by code | Sign-up address | account | Old address stays until the new one is confirmed | Owner, with a sign-in from the last 5 minutes | Decision pending | [S04](inventory.md#s04) |
| Password | Create, change | None for Google and Apple sign-ups | provider | Neutral error, nothing changes | Owner, with a sign-in from the last 5 minutes | Proposed | [S05](inventory.md#s05) |
| Google | Link, unlink | Linked when used to sign up | account | Conflict does not disclose the owner | Owner, with a sign-in from the last 5 minutes | Proposed | [S06](inventory.md#s06) [S07](inventory.md#s07) [S08](inventory.md#s08) [A20](inventory.md#a20) |
| Apple | Link, unlink | Not linked | account | Conflict does not disclose the owner | Owner, with a sign-in from the last 5 minutes | Proposed | [S06](inventory.md#s06) [S08](inventory.md#s08) |
| WCA connection | Connect, reconnect, disconnect | Not connected | account | Keeps dated results and shows their age | Signed-in owner | Proposed | [S02](inventory.md#s02) [W02](inventory.md#w02) [W10](inventory.md#w10) |
| Open sessions | End one, end all others | All sessions stay for up to 30 days | account | List reloads, session keeps its row | Owner, with a sign-in from the last 5 minutes | Proposed | [S10](inventory.md#s10) [S11](inventory.md#s11) [S12](inventory.md#s12) |
| Sign out | Sign out, sync, export, keep locked, discard | Does not apply | device and account | Device locks first, revocation is queued when offline | Signed-in owner | Proposed | [S51](inventory.md#s51) [S52](inventory.md#s52) |
| Delete account | Export, confirm, cancel within the window | Does not apply | account | Nothing is deleted without server confirmation | Owner, with a sign-in from the last 5 minutes | Decision pending | [S13](inventory.md#s13) [S14](inventory.md#s14) [S15](inventory.md#s15) |

## Privacy and safety

| Setting | Options | Default | Kept in | When saving fails | Who can change it | Status | Frames |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Profile and posts audience | All members, approved followers | Undecided. The drawing recommends approved followers | account | Returns to the server value and says which audience is in effect | Signed-in owner | Decision pending | [S18](inventory.md#s18) [S19](inventory.md#s19) [S48](inventory.md#s48) [O04](inventory.md#o04) |
| Training statistics audience | Only me, followers, all members | Only me | account | Returns to the server value | Signed-in owner | Approved reference | [S20](inventory.md#s20) [S21](inventory.md#s21) |
| Personal bests audience | Only me, followers, all members | Only me | account | Returns to the server value | Signed-in owner | Proposed | [S20](inventory.md#s20) [S21](inventory.md#s21) |
| Charts, sessions and goals audience | Only me, followers, all members, one control each | Only me | account | Returns to the server value | Signed-in owner | Proposed | [S20](inventory.md#s20) [S21](inventory.md#s21) |
| Follow requests | Approve, decline | Pending until answered | account | Request stays pending | Signed-in owner | Approved reference | [P09](inventory.md#p09) |
| Who can message me | Mutual follows, any follower, nobody | Mutual follows | account | Returns to the server value | Signed-in owner | Decision pending | [S22](inventory.md#s22) [I06](inventory.md#i06) |
| Read receipts | On, off | Off | account | Returns to the server value | Signed-in owner | Decision pending | [S22](inventory.md#s22) |
| Mentions | All members, followers, nobody | All members | account | Returns to the server value | Signed-in owner | Proposed | [S17](inventory.md#s17) |
| Blocked members | Block, unblock | Empty list | account | Block is confirmed only by the server | Signed-in owner | Proposed | [S25](inventory.md#s25) [S23](inventory.md#s23) [S24](inventory.md#s24) [R04](inventory.md#r04) |
| My reports | Read status, add context | Empty list | account | Reload | Signed-in owner | Decision pending | [M07](inventory.md#m07) |

## Experience

| Setting | Options | Default | Kept in | When saving fails | Who can change it | Status | Frames |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Language | Português (Brasil), English (United States) | pt-BR, or the saved choice | device, then account after sign-in | Previous language stays | Everyone, also on login | Approved reference | [S26](inventory.md#s26) [A01](inventory.md#a01) |
| Appearance | System, light, dark | System, light when the device reports no preference | device | Works offline | Signed-in owner | Approved reference | [S27](inventory.md#s27) |
| Reduced motion | None in the app. Follows the device | Device preference | device system | Does not apply | Everyone | Decision pending | [S28](inventory.md#s28) V-MR |
| Video autoplay | On, always muted at first. Off | On, off with data saver or reduced motion | device | Works offline | Signed-in owner | Proposed | [S28](inventory.md#s28) |

## Training

| Setting | Options | Default | Kept in | When saving fails | Who can change it | Status | Frames |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Preferred event | Events delivered by the timer | 3×3 | account, cached on device | Works offline, syncs later | Signed-in owner | Proposed | [S31](inventory.md#s31) |
| Main puzzle per event | Text, up to 60 characters. Show or hide on profile | Empty and hidden | account | Text kept, retry | Signed-in owner | Proposed | [S32](inventory.md#s32) [S33](inventory.md#s33) |
| Inspection | On, off | On, 15 seconds | account, cached on device | Works offline | Signed-in owner | Approved reference | [S30](inventory.md#s30) [T10](inventory.md#t10) |
| Inspection cues | Sound on or off, vibration on or off | Sound on, vibration off | device | Color and text cues remain | Signed-in owner | Proposed | [S28](inventory.md#s28) [S30](inventory.md#s30) [T11](inventory.md#t11) |
| Hold to arm | 0.15 s, 0.3 s, 0.55 s | 0.3 s | account, cached on device | Works offline | Signed-in owner | Proposed | [S34](inventory.md#s34) [T08](inventory.md#t08) |
| Show time while solving | On, off | On | account, cached on device | Works offline | Signed-in owner | Proposed | [S30](inventory.md#s30) [T14](inventory.md#t14) |
| Decimal places | 2 or 3. Stored in milliseconds | 2 | account, cached on device | Display only | Signed-in owner | Proposed | [S30](inventory.md#s30) |
| Offline training | Enroll, renew, remove | Off until accepted | device, 7 days at most | Never reports ready without verified files and grant | Signed-in owner | Proposed | [S39](inventory.md#s39) [S40](inventory.md#s40) [S41](inventory.md#s41) [N06](inventory.md#n06) |
| Import | csTimer, CSV with explicit mapping | Does not apply | device, then account | Cancel writes nothing, a batch can be undone | Signed-in owner | Proposed | [D01](inventory.md#d01) to [D12](inventory.md#d12) |
| Export and backup | Full backup JSON, CSV | Full backup | file saved by the member | Works offline | Signed-in owner | Proposed | [D13](inventory.md#d13) [D14](inventory.md#d14) |
| Clear device data | Sync, export, erase, cancel | Does not apply | device | Blocked until pending work has a destination | Signed-in owner | Proposed | [S36](inventory.md#s36) |
| Sync | Sync now, retry, resolve conflict | Automatic when online | account | Queue is kept | Signed-in owner | Proposed | [Y01](inventory.md#y01) to [Y08](inventory.md#y08) |

## Learning and progress

| Setting | Options | Default | Kept in | When saving fails | Who can change it | Status | Frames |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Main method | Beginner, CFOP, Roux, ZZ | From onboarding, or beginner | account | Previous value stays | Signed-in owner | Proposed | [S42](inventory.md#s42) [S43](inventory.md#s43) |
| Cross color | Six colors or neutral | White | account | Previous value stays | Signed-in owner | Proposed | [S42](inventory.md#s42) |
| Finger tricks | Show, hide | Show | account | Previous value stays | Signed-in owner | Proposed | [S42](inventory.md#s42) [L13](inventory.md#l13) |
| Player speed | Remember or start at 1× | Start at 1× | session, or account when remembered | Starts at 1× | Signed-in owner | Proposed | [S42](inventory.md#s42) [L08](inventory.md#l08) |
| Cases per round | 5, 10, 20, unlimited | 10 | account | Previous value stays | Signed-in owner | Proposed | [S42](inventory.md#s42) [L14](inventory.md#l14) |
| Goals | Create, edit, pause, delete | None, private | account | Draft kept | Signed-in owner | Proposed | [GOL1](inventory.md#gol1) to [GOL7](inventory.md#gol7) |
| Daily streak | On, off | Off and private | account | Previous value stays | Signed-in owner | Decision pending | [S42](inventory.md#s42) [P03](inventory.md#p03) |

## Notifications

| Setting | Options | Default | Kept in | When saving fails | Who can change it | Status | Frames |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Reactions, comments, mentions, followers | On, off, one control each | On | account | Returns to the server value | Signed-in owner | Proposed | [S45](inventory.md#s45) [I01](inventory.md#i01) |
| Goals, achievements and case reviews | On, off | Goals on, reviews off | account | Returns to the server value | Signed-in owner | Proposed | [S45](inventory.md#s45) |
| Saved competitions and official results | On, off | On | account | Returns to the server value | Signed-in owner | Proposed | [S45](inventory.md#s45) |
| Security and moderation | None. Always on | On | account | Does not apply | Signed-in owner | Proposed | [S45](inventory.md#s45) |
| Push and email digests | Not offered | Not offered | none | Does not apply | None | Post-MVP | [S45](inventory.md#s45) |

## Support and legal

| Setting | Options | Default | Kept in | When saving fails | Who can change it | Status | Frames |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Help and feedback | Search help, send feedback, attach diagnostics | Diagnostics off | account | Text kept, retry | Everyone. Diagnostics need consent each time | Proposed | [U01](inventory.md#u01) to [U06](inventory.md#u06) |
| Terms and privacy | Read current and accepted versions | Current version | account acceptance | Cached copy with its date | Everyone | Decision pending | [U07](inventory.md#u07) [U08](inventory.md#u08) |
| Age and consent | Confirmed once at sign-up | Unchecked | account | Sign-up does not finish | New member | Decision pending | [O01](inventory.md#o01) [O06](inventory.md#o06) |
