# Beta acceptance map

These are implementation contracts. Passing the documentation checker only verifies their structure. Track actual test evidence separately. See [delivery status](../docs/engineering/sprint-0.md) and the [product specification](../docs/product/prd.md).

| Order | Slice | First behavior to implement |
| --- | --- | --- |
| 1 | [Authentication](authentication/README.md) | Restrict the app to a verified CubeCore session |
| 2 | [Profiles](profiles/README.md) | Create a profile and test private follow approval with two accounts |
| 3 | [Timer](timer/README.md) | Save five attempts offline and replay a lost acknowledgement |
| 4 | [Social](social/README.md) | Share one video and remove a viewer's access |
| 5 | [Learning](learning/README.md) | Reach one reviewed case from a post and practice it |
| 6 | [WCA](wca/README.md) | Link a test identity and display one attributable result |

Investigate WCA credentials and video limits early. A delivery order does not make those risks disappear. Keep the default app usable when WCA is down.

## Adding a slice

Use one folder per user-visible capability. Give its README a scope, owned operations, privacy and failure rules and an **Acceptance tests** section with a table. The first column uses a stable identifier such as `TIMER-01`. Retain the ID when moving a case to executable tests. Link out to decisions and diagrams instead of copying them. Run `pnpm check:specs` before review.
