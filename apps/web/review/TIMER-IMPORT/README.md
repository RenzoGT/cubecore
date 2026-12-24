# TIMER-IMPORT · csTimer and CSV import preview

| Item | Value |
| --- | --- |
| Task | TIMER-IMPORT, covering the preview half of [TIMER-08](../../../../specs/timer/README.md) and part of roadmap B2 |
| Branch | `feat/timer-import-preview` |
| Base | `13ae4f7dbd5b3f1107df2aeb222c8816a28593da` |
| Planning reference (read only) | `60cb5b3f7251d2d25ab2238734317df226b0bc1b` |
| Contract | Reads the scoring rules of [training-v1](../../../../docs/harness/training-v1/README.md). Changes nothing in it |

**TIMER-08 is not integrated.** This is a standalone preview. The parser, plan, controller and screens are production code. The only store behind them is an in-memory adapter. No route, Timer queue, IndexedDB, service worker, contract or dependency changed. The production build contains none of this code.

## Try it

From the repository root, with Node 24, pnpm 9.11.0 and the frozen install:

```sh
node apps/web/tests/training-import/preview.mjs
```

Open `http://127.0.0.1:4178/?lang=pt-BR&theme=light`. Pass another port as the first argument if 4178 is taken. Use `theme=dark`, `lang=en`, or omit `theme` to follow the system. The server listens on loopback only, so a phone cannot open it. Narrow the window or use device emulation at 390 px. Everything saved disappears on reload.

**Controles da prévia**, at the bottom, opens the synthetic files, switches accounts and simulates failures. Those controls belong to the harness, not the product.

| Path | Clicks | Expected |
| --- | --- | --- |
| Cancel | Open `cstimer-synthetic.txt`, then **Cancelar** | "Importação cancelada. Nada foi salvo." The account counter stays at 0 |
| Import | Open it again. Choose **3×3** for Sessão 3, **Importar também**, **Importar 12 tempos** | 14 read, 2 rejected, 12 saved. Both 8.42 solves and both undated 2.15 solves survive |
| Same file twice | **Importar outro arquivo**, open the same file | 12 already imported, no import button |
| Newer backup | Open `cstimer-newer-backup.txt` after the import | 2 new solves, 9 possible repeats. Session 1 item 1 is marked as having another penalty |
| CSV | Open `times-pt.csv`. Choose Ponto e vírgula, Segundos, Vírgula, Junto do tempo, Já somam os 2 s, 31/12/2026, a time zone, then **Conferir tempos** | 9 read, 3 rejected (lines 7, 8 and 10). `Meu 2x2` needs an event |
| Lost reply | Turn on **Salvar e perder a resposta**, import, turn it off, **Tentar salvar de novo** | The retry reports the original save. No second copy |
| Accounts | Import as A, open another file, **Entrar como B** | A's file closes. B sees none of A's data, and the same file is new for B |
| Undo | **Desfazer importação**, **Desfazer** | Only that batch is removed |

Real: file reading, Web Worker, SHA-256, decoding, parsing, scoring, focus and keyboard behavior. Simulated: accounts, storage, write failures and all files. No real csTimer export was available.

## Evidence

Captured at 390 × 844 in Chrome with emulated viewport.

| Screen | Light | Dark |
| --- | --- | --- |
| Whole flow | [video](captures/flow-light.webm) | [video](captures/flow-dark.webm) |
| Choose a file | [still](captures/1-choose-light.png) | [still](captures/1-choose-dark.png) |
| CSV columns | [still](captures/2-csv-columns-light.png) | [still](captures/2-csv-columns-dark.png) |
| CSV review | [still](captures/3-csv-review-light.png) | [still](captures/3-csv-review-dark.png) |
| Cancelled | [still](captures/4-cancelled-light.png) | [still](captures/4-cancelled-dark.png) |
| csTimer review with open questions | [still](captures/5-cstimer-review-light.png) | [still](captures/5-cstimer-review-dark.png) |
| Finished | [still](captures/6-done-light.png) | [still](captures/6-done-dark.png) |
| Same file again | [still](captures/7-same-file-again-light.png) | [still](captures/7-same-file-again-dark.png) |

## Supported formats

Limits: 16 MiB, 100,000 solves and 500 sessions per file. A larger file is refused whole, never cut. UTF-8 is the default and UTF-16 needs a byte order mark. Undecodable text is refused. For CSV the member can then choose Windows-1252.

### csTimer JSON text

The shape follows the [timer architecture](../../../../docs/architecture/timer.md#cstimer-migration): `sessionN` keys holding `[[penalty, rawMs, ...phaseEnds], scramble, comment, unixSeconds]`, as arrays or JSON-encoded strings.

- Penalty 0, 2000 and −1 mean OK, +2 and DNF. `rawMs` never includes the +2. Other penalties are rejected.
- A DNF may have time 0, kept as unknown. Any other time must be a positive integer.
- Missing, null or zero dates stay unknown. Other invalid dates reject the solve.
- Phase ends are kept when they decrease from the total. Otherwise the solve is kept and counted as having ignored extras.
- From `properties`, only session names and scramble types in `sessionData` are read. Nothing else is read.
- A repeated session key is refused, because JSON parsing would silently drop the first one. A session that is not a list is reported by number.
- Cloud, compressed and encrypted backups are not accepted.

### CSV

Comma, semicolon or tab, RFC 4180 quotes, and LF, CRLF or CR. The delimiter is filled in only when exactly one splits the first 20 records evenly. Columns are filled in only from exact, unrepeated headings. The member always states the unit, decimal mark, penalty style, whether a +2 time already includes the two seconds, the date format and the time zone. Examples from the file show how each answer reads.

| Question | Accepted |
| --- | --- |
| Unit | `12.34`, `1:02.34` or `1:00:02.34` in seconds with one decimal mark, or integer hundredths or milliseconds |
| Penalties | None, inline (`12.34+`, `DNF`, `DNF(12.34)`) or a column (blank, `OK`, `0`, `+2`, `2000`, `PLUS_TWO`, `DNF`, `-1`) |
| Dates | ISO with optional offset, day first, month first, Unix seconds or Unix milliseconds. 24-hour clock only |

A day without a time stays a day. An hour skipped or repeated by a clock change is rejected, not guessed. The Excel `sep=` line, AM/PM and thousands separators are unsupported. csTimer's own CSV layout was not checked against a real export, so there is no preset for it.

## Event mapping

A csTimer scramble type or CSV event name is a hint. Known WCA types preselect an event, visibly marked as a suggestion to check. Unknown types, drills such as `oll` and missing types block the import until the member picks an event or **Não importar**. The type table comes from known csTimer codes and still needs a check against a real export. Fewest Moves and Multi-Blind are named as unsupported, because a duration cannot represent their result.

## Repeats and retries

| Case | Rule |
| --- | --- |
| Same file again | Identified by account, SHA-256 of the bytes and position in the file. Skipped automatically, even if renamed or mapped differently |
| Possible repeat | Same time to the hundredth plus the same second or the same scramble, in this file or an earlier one. The member decides for all, then per solve |
| Merely equal times | Never flagged. Two different scrambles always mean two solves |
| Retry | The confirmed batch keeps its IDs. Repeating it returns the first receipt. The same ID with other contents fails |
| Unanswered save | The plan freezes until retried. Leaving says that the save is uncertain, never that nothing was saved |
| Wrong mapping saved | The same file will not import again until that batch is undone |

Counts always add up to the solves read. A test checks this for each plan.

## Privacy

Files are read in a worker on the device. The preview made no outside request and wrote nothing to IndexedDB, web storage or cookies. Note text never appears on screen. Errors and rejections carry a code and position, never content. Session names, headings and scrambles render as plain text. Sign-out drops the file, ends pending work and invalidates the ledger.

## Mapping to training-v1

training-v1 [excludes imports with unknown dates and other events](../../../../docs/harness/training-v1/README.md#records). Nothing below should be forced into it.

| Imported field | training-v1 | Gap |
| --- | --- | --- |
| `rawMs` | `rawMs`, also without penalties | A DNF without time is null. v1 allows null only for an interrupted attempt |
| `penalty` | OK → null override. +2 and DNF → `override` | Fits. No incident is invented |
| `occurredAt` | UTC timestamp, required | Unknown, day-only and minute-only dates do not fit |
| `event` | `333` only | 14 other events do not fit |
| `scramble` | `setup`, MANUAL source, 1000 characters, no control characters | Multi-line scrambles do not fit. MANUAL would hide that it was imported |
| Origin | `TIMER` or `MANUAL` | No `IMPORT` source |
| `note`, `phases` | None | No field for either |
| Session name | Nonblank, 100 characters | Names can be missing or longer |
| `sourceOrder` | Next local ordinal, ties broken after the date | Order restarts at 1 per batch. An append must allocate new ordinals |
| Batch and file receipt | None | Needed for replay protection and undo, also on the server |

### For the later integration

1. Define a new contract version for the gaps above, with its server receipts. Do not queue imports as v1 operations.
2. Implement `ImportLedger` in [ledger.ts](../../features/training-import/ledger.ts) over the training store, bound to one member and login. `commit` must be one IndexedDB transaction. `known` should also compare with solves from the Timer and from other devices.
3. Create the worker with `createWorkerParser(() => new Worker(new URL("./parse.worker.ts", import.meta.url), { type: "module" }))` and check it under the Next build and the offline worker.
4. Mount `ImportScreen` outside inspection and timing. Recompute averages and bests without announcing an old solve as a new PB.
5. Undo must create tombstones once solves can sync, and must decide what happens to imported solves edited since.

Decisions for Renzo: whether an overlapping backup should append to the session it came from or always create a new one, and whether a changed penalty in a newer backup should offer to update the saved solve. The preview creates new sessions and never edits saved solves.

## Validation

Linux container, Node 24.24.0, pnpm 9.11.0, Go 1.27.5, Chrome for Testing 159.0.8154.112, 22 December 2026.

```sh
node --test apps/web/tests/training-import/unit.test.mjs
npm install --prefix <tools> playwright@1.58.2 axe-core@4.11.1
node apps/web/tests/training-import/browser.test.mjs <tools>
node apps/web/tests/training-import/capture.mjs <tools> apps/web/review/TIMER-IMPORT/captures
```

| Check | Result |
| --- | --- |
| `pnpm install --frozen-lockfile` | Exit 0 |
| `pnpm verify` | Exit 0 |
| Import unit suite | 27 passed |
| Import browser suite | 14 passed |
| `pnpm --filter web test:training` | 59 passed |
| `go vet ./...` and `go test -count=1 ./...` in `services/api` | Exit 0. 92 passed, 83 skipped without PostgreSQL |

| Acceptance | Environment | Expected and observed | Result |
| --- | --- | --- | --- |
| TIMER-08 cancel | Unit and Chrome | Cancelling while reading, reviewing or saving leaves zero solves | Pass in the preview |
| TIMER-08 same file twice | Unit and Chrome | 12 solves after both imports, equal times kept | Pass in the preview |
| TIMER-08 ambiguous event | Unit and Chrome | Import blocked until an event is chosen or skipped | Pass in the preview |
| TIMER-07 for imports | Unit and Chrome | A switch during a save writes to neither account. B sees nothing of A | Pass in the preview |
| Layout | Chrome, both languages and themes | No overflow, split word or target under 44 px at 320, 390, 430 and 1280 px, and at 320 px with 200% text. No axe WCAG A or AA violation | Pass, emulated |
| Large file | Chrome on this container | 100,000 solves (6.6 MB) ready to review in about 1 s. Cancelling ends the worker | Pass, one machine |

Not run: real csTimer or CSV exports, physical phones, screen readers, Safari, Firefox and any real store. Go tests that need PostgreSQL were skipped, and no Go file changed.

## Rollback

Revert the delivery commit. It only adds files under `apps/web/features/training-import/`, `apps/web/tests/training-import/` and `apps/web/review/TIMER-IMPORT/`. There is no stored data, migration or dependency to undo.
