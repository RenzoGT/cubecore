# 0003 · Offline training after enrollment

Accepted direction · 18 December 2026 · [Timer](../architecture/timer.md) · [Acceptance cases](../../specs/timer/README.md)

A timer cannot depend on a network round trip. First use requires online login. Allow a returning member with valid local authorization to practice offline. Keep publication, identity changes and access checks for other members' data online.

Use a monotonic clock and record raw time, scramble and penalty separately. The proposed web store is IndexedDB. Commit the attempt and pending operation atomically under the signed-in account. After reconnection, authenticate the same owner and retry by immutable operation ID. A lost acknowledgement must never create a second attempt. Lock pending data on account switch.

Offline devices learn about server revocations only on reconnect or local expiry. Trial a bounded grant under [0004](0004-identity.md). Test a cold browser restart, clock changes, storage exhaustion and account switches on real devices. Keep raw attempts exportable. Do not promise offline support for an event until its scramble and persistence checks pass.
