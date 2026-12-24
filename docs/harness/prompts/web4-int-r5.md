# WEB4-INT R5 · Offline ownership across account changes

[Board](../README.md) · [Handoff](../round-handoff.md) · [Independent R4 review](https://github.com/RenzoGT/cubecore/pull/70) · [Implementation](https://github.com/RenzoGT/cubecore/pull/62)

## Decision and scope

Hold #62 at `3df9eea92fe9dbf2999305fd860ad9e9b1ad17b9`. Main is `f0aca83259307758ca22a7bf52a93de529a10227`. The web login and the R4 case with an identified new owner passed. The synthetic unresolved-owner observation still recorded a prior owner's caption. The normal login did not reproduce that observation. This is a local display finding. No production incident is established.

Apply [AUTH-08](../../../specs/authentication/README.md), [SOCIAL-01](../../../specs/social/README.md), [training-v1](../training-v1/README.md), [posts-v1](../posts-v1/README.md) and [BE2](../../../services/api/docs/identity-contract.md). Revocation on the server and closure of local access are separate responsibilities.

Across every supported flow, a different account cannot take over a browser with the former owner's private content still eligible for display. Close the prior local authorization and invalidate its generation before ownership changes, or enforce an equivalent authoritative boundary. Preserve stored drafts. When ownership is unresolved during a transition, keep private content closed. A failed network request never establishes identity. Preserve genuine offline access for the same enrolled member, including a cold Timer start. Publishing always requires explicit confirmation and online authorization.

## Parallel assignments

| Lane | Base and owned paths | Evidence required |
| --- | --- | --- |
| BE2-OWNER | New `docs/offline-owner-contract` from main. Only `docs/harness/proposals/offline-owner/`. | Map supported issuance, adoption, same-owner renewal, sign-out, enrollment and return paths to the responsible component and the guarantee it provides. Distinguish current web behavior, test-only paths and future providers. Cite code and existing tests. For each path record the owner before and after, generation, outcome under interrupted connectivity and required web action. If existing guarantees are insufficient, propose the minimum shared change with compatibility, failure behavior, rollout and rollback. No production contract changes in this packet. |
| WEB4-INT-R5 | Continue `feat/social-integration` on #62. Only web integration, focused browser tests and review evidence. | Verify each supported client transition with synthetic fixtures. Record the preconditions and the expected UI before, during and after the transition. Assert zero transient display for the previous owner and a positive observation for the authorized owner. Keep the R4 observation visible and separate from the ordinary product login. Implement a scoped correction only where supported by the current contract. If a guarantee is missing, document the pending dependency and preserve the failing evidence. |

Neither lane edits the other lane's files. Neither changes authentication transport, adds a persistent identifier or makes a product decision about offline availability. Do not substitute timeouts for identity evidence.

## Coordinator and independent review

Reconcile the two transition tables by path. If every supported entry enforces prior retirement, require tests for each and an explicit explanation for any test-only state. Merely labeling a case synthetic does not establish that it is unreachable. If a supported path lacks the guarantee, keep #62 on hold and review the minimal shared contract before producer and consumer changes. No automatic approval of a new marker or backend migration.

Retest the final head and disposable combination with current main. Cover the complete social matrix, account changes across tabs, expiry, sign-out, same-owner offline recovery, keyboard Back, eventual return of retained drafts, explicit publication and media regressions. Record any initial failures and clean reruns separately. Keep G2 separate. No merge until an independent verdict covers the supported ownership boundary.
