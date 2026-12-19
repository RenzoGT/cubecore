# Daily 3×3 training

Open the timer after sign-in, time with touch or Space and save immediately, including offline. The [timer specification](../../docs/architecture/timer.md) owns scoring, storage, import and synchronization. The client owns transient input and commits an attempt plus pending operation in one IndexedDB transaction. The server validates ownership and replays by immutable operation ID through `syncTraining`.

Show the scramble before inspection and keep the exact sequence bound to the attempt. Enter [full-screen focus](../../docs/design/studio/frontend.md#ui-02--focus-while-timing) at inspection start, hiding the scramble and showing only the logo and centered clock through the solve. Without inspection, enter focus at solve start. Measure elapsed time with a monotonic clock. Preserve raw duration and penalty separately. Repeated setups and assisted drills have their own history. A posted result is always opt-in.

## Acceptance tests

| ID | Action | Observable result |
| --- | --- | --- |
| TIMER-01 | Start with no prior sign-in while offline, then repeat after online enrollment and completed caching | First use is locked. A valid returning account can reopen the installed app and generate a fresh scramble offline |
| TIMER-02 | Hold and release Space, trigger repeated keyboard events, then press to stop and release | Exactly one measured attempt and one outgoing operation. The stop release cannot restart the clock |
| TIMER-03 | End inspection at 14,999, 15,000, 16,999 and 17,000 ms | Respectively OK, +2, +2 and DNF, evaluated before display rounding |
| TIMER-04 | Record 8, 9, 10, 11 and 12 seconds. Apply +2 to the first solve, then change two attempts to DNF | Ao5 goes from 10.00 to 10.33 to DNF. Original durations survive all edits |
| TIMER-05 | Close every tab, reopen offline, reconnect and replay the same batch twice after a lost acknowledgement | Five local and remote attempts remain. Remove pending items only after success. Reusing an ID with modified input fails |
| TIMER-06 | Suspend during a solve or exhaust local storage | Identify the interruption or write failure. Never display a false PB or successful save |
| TIMER-07 | Lock account A with unsynced attempts, then sign in as B | No A history, pending operation or cached private response appears or uploads under B |
| TIMER-08 | Preview and cancel a csTimer import, then import the same file twice | Cancellation writes nothing. Replays preserve distinct identical times without duplicating rows. Flag ambiguous event mappings |
