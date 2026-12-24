import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { importCopy } from "../../features/training-import/copy.ts";
import { createImportController } from "../../features/training-import/controller.ts";
import { parseCstimer } from "../../features/training-import/cstimer.ts";
import {
  completeMapping,
  draftFor,
  emptyColumns,
  inspectCsv,
  openQuestions,
  parseCsv,
  readDate,
  readDuration,
} from "../../features/training-import/csv.ts";
import { createMemoryLedger } from "../../features/training-import/memory-ledger.ts";
import {
  ImportError,
  importLimits,
} from "../../features/training-import/model.ts";
import { replyTo, runJob } from "../../features/training-import/parse.ts";
import {
  buildPlan,
  resultOf,
  toBatch,
} from "../../features/training-import/plan.ts";
import { decodeText } from "../../features/training-import/text.ts";

const encode = (text) => new TextEncoder().encode(text).buffer;
const fixture = async (name) => {
  const data = await readFile(new URL(`fixtures/${name}`, import.meta.url));
  return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength);
};
const cstimer = (sessions, sessionData) =>
  JSON.stringify({
    ...sessions,
    ...(sessionData ? { properties: { sessionData } } : {}),
  });
const solve = (time, scramble = "R U", comment = "", at = 1_700_000_000) => [
  Array.isArray(time) ? time : [0, time],
  scramble,
  comment,
  at,
];
const code =
  (expected, line = null) =>
  (error) =>
    error instanceof ImportError &&
    error.code === expected &&
    (line === null || error.line === line);

const none = { imported: new Set(), similar: new Map() };
const decide = (patch = {}) => ({
  events: {},
  similar: null,
  exceptions: new Set(),
  ...patch,
});
const accounted = ({ counts }) =>
  counts.importing +
  counts.replayed +
  counts.similarSkipped +
  counts.sessionSkipped +
  counts.rejected +
  counts.waiting;

const mapping = (patch = {}) => ({
  delimiter: ",",
  header: false,
  unit: "seconds",
  decimal: ".",
  penalties: "none",
  plusTwo: null,
  dateFormat: null,
  timeZone: null,
  ...patch,
  columns: { ...emptyColumns(), time: 0, ...patch.columns },
});

const inlineParser = async (job, signal) => {
  const reply = await replyTo(job);
  signal.throwIfAborted();
  if (reply.ok) return reply.value;
  throw new ImportError(reply.code, reply.line);
};
const file = (name, contents) => {
  const bytes = typeof contents === "string" ? encode(contents) : contents;
  return { name, size: bytes.byteLength, arrayBuffer: async () => bytes };
};
const start = (memory, owner = "A") =>
  createImportController({
    parser: inlineParser,
    ledger: memory.signIn(owner),
  });
const settleEvents = (controller) => {
  const { plan } = controller.getSnapshot();
  for (const key of plan.unmapped) controller.setEvent(key, "333");
};

test("csTimer keeps units, penalties, dates, notes, phases and order", () => {
  const { solves, groups, rejects, read } = parseCstimer(
    cstimer(
      {
        session1: [
          solve([0, 8429], "R U R'", "limpa", 1_700_000_000),
          solve([2000, 9500, 4000], " U F2 ", "two phases", 1_700_000_012),
          solve([-1, 11000], "L2 U", "", 0),
        ],
      },
      JSON.stringify({ 1: { name: "Treino", opt: { scrType: "333oh" } } }),
    ),
  );
  assert.equal(read, 3);
  assert.deepEqual(rejects, []);
  assert.deepEqual(
    solves.map(({ rawMs, penalty, occurredAt, scramble, note, phases }) => [
      rawMs,
      penalty,
      occurredAt?.at ?? null,
      scramble,
      note,
      phases,
    ]),
    [
      [8429, "OK", "2023-11-14T22:13:20.000Z", "R U R'", "limpa", null],
      [
        9500,
        "PLUS_TWO",
        "2023-11-14T22:13:32.000Z",
        "U F2",
        "two phases",
        [4000, 9500],
      ],
      [11000, "DNF", null, "L2 U", null, null],
    ],
  );
  // The +2 is applied once, by the scoring rules, never to the stored time.
  assert.deepEqual(solves.map(resultOf), [8420, 11500, null]);
  assert.deepEqual(groups, [
    {
      key: "session1",
      number: 1,
      name: "Treino",
      hint: "333oh",
      suggested: "333oh",
      untimed: null,
    },
  ]);
});

test("csTimer rejects each unsupported row by position without its content", () => {
  const secret = "PRIVATE-NOTE";
  const result = parseCstimer(
    cstimer({
      session2: [
        solve([4000, 1000]),
        solve([0, 0]),
        solve([0, 12.5]),
        solve([0, "900"]),
        solve(900, 7),
        solve(900, "R", 7),
        solve(900, "R", secret, 1_700_000_000_000),
        solve(900, "R", secret, -5),
        "text",
        solve(900, "R".repeat(importLimits.scramble + 1)),
        solve(900, "R", secret + "x".repeat(importLimits.note)),
        solve([-1, 0]),
      ],
    }),
  );
  assert.deepEqual(
    result.rejects.map(({ reason, position }) => [position, reason]),
    [
      [1, "PENALTY"],
      [2, "TIME"],
      [3, "TIME"],
      [4, "TIME"],
      [5, "SCRAMBLE"],
      [6, "NOTE"],
      [7, "DATE"],
      [8, "DATE"],
      [9, "SHAPE"],
      [10, "SCRAMBLE"],
      [11, "NOTE"],
    ],
  );
  assert.equal(result.read, result.solves.length + result.rejects.length);
  assert.equal(result.solves[0].rawMs, null);
  assert.ok(!JSON.stringify(result.rejects).includes(secret));
});

test("csTimer reads encoded sessions, reports unreadable ones and refuses other files", () => {
  const result = parseCstimer(
    JSON.stringify({
      session1: JSON.stringify([solve(1000)]),
      session2: { broken: true },
      session3: [],
      session10: [solve([0, 2000, 3000]), [...solve(2000), "extra"]],
      token: "never read",
    }),
  );
  assert.deepEqual(
    result.groups.map(({ number }) => number),
    [1, 10],
  );
  assert.deepEqual(result.unreadableSessions, [2]);
  assert.equal(result.extrasIgnored, 2);
  assert.equal(result.solves[1].phases, null);
  assert.ok(result.metadataMissing);
  assert.ok(!JSON.stringify(result).includes("never read"));

  for (const text of [
    '{"session1":[[[0,1',
    "[]",
    '"x"',
    "null",
    '{"solves":[]}',
    "12.34\n10.1",
  ])
    assert.throws(() => parseCstimer(text), code("NOT_CSTIMER"));
  assert.throws(() => parseCstimer('{"session1":[]}'), code("NO_SOLVES"));
  assert.throws(
    () =>
      parseCstimer(
        '{"session1":[[[0,1],"\\"session1\\":",""]],"sessio\\u006e1":[]}',
      ),
    code("REPEATED_SESSION"),
  );
});

test("only unambiguous event types are suggested", () => {
  const types = {
    1: "333",
    2: "oll",
    3: "333fm",
    4: "r3ni",
    5: "constructor",
    6: 5,
    7: "444wca",
  };
  const { groups } = parseCstimer(
    cstimer(
      Object.fromEntries(
        Object.keys(types).map((id) => [`session${id}`, [solve(1000)]]),
      ),
      JSON.stringify(
        Object.fromEntries(
          Object.entries(types).map(([id, scrType]) => [
            id,
            { name: +id, opt: { scrType } },
          ]),
        ),
      ),
    ),
  );
  assert.deepEqual(
    groups.map(({ suggested, untimed }) => suggested ?? untimed),
    ["333", null, "333fm", "333mbf", null, null, "444"],
  );
});

test("decoding is strict about encoding, size and binary content", () => {
  const latin = Uint8Array.from([0x53, 0x65, 0x73, 0x73, 0xe3, 0x6f]);
  assert.throws(() => decodeText(latin), code("ENCODING"));
  assert.equal(decodeText(latin, "windows-1252"), "Sessão");
  const utf16 = (big) =>
    Uint8Array.from([
      ...(big ? [0xfe, 0xff] : [0xff, 0xfe]),
      ...[..."é1"].flatMap((char) => {
        const unit = char.charCodeAt(0);
        return big ? [unit >> 8, unit & 255] : [unit & 255, unit >> 8];
      }),
    ]);
  assert.equal(decodeText(utf16(false)), "é1");
  assert.equal(decodeText(utf16(true)), "é1");
  assert.equal(
    decodeText(Uint8Array.from([0xef, 0xbb, 0xbf, 0xc3, 0xa9]), "windows-1252"),
    "é",
  );
  assert.throws(() => decodeText(new Uint8Array([49, 0, 50])), code("BINARY"));
  assert.throws(() => decodeText(new Uint8Array()), code("EMPTY"));
  assert.throws(() => decodeText(encodeBytes(" \n ")), code("EMPTY"));
  assert.throws(
    () => decodeText(new Uint8Array(importLimits.bytes + 1)),
    code("TOO_LARGE"),
  );
});
const encodeBytes = (text) => new Uint8Array(encode(text));

test("durations accept only the mapped unit and decimal mark", () => {
  const seconds = (decimal) => (value) =>
    readDuration(value, { unit: "seconds", decimal });
  assert.deepEqual(
    ["12.34", "12", "1:02.34", "1:00:02.345", "0.01", "0.123"].map(
      seconds("."),
    ),
    [12340, 12000, 62340, 3602345, 10, 123],
  );
  assert.deepEqual(
    [
      "12,34",
      "1:2.34",
      "1:62.00",
      "12.3456",
      "-1",
      "0.00",
      "",
      "1e3",
      "1,234.5",
      "٣",
    ].map(seconds(".")),
    Array(10).fill(null),
  );
  assert.equal(seconds(",")("12,34"), 12340);
  assert.equal(seconds(",")("12.34"), null);
  // The same digits mean different times, which is why the unit is asked.
  assert.equal(
    readDuration("12345", { unit: "centiseconds", decimal: null }),
    123450,
  );
  assert.equal(
    readDuration("12345", { unit: "milliseconds", decimal: null }),
    12345,
  );
  assert.equal(
    readDuration("12.34", { unit: "milliseconds", decimal: null }),
    null,
  );
});

test("dates follow the chosen format and zone and never resolve a doubtful hour", () => {
  const at = (...args) => {
    const date = readDate(...args);
    return typeof date === "string" ? date : `${date.precision} ${date.at}`;
  };
  assert.equal(
    at("03/04/2026 10:20:30", "dmy", "UTC"),
    "second 2026-04-03T10:20:30.000Z",
  );
  assert.equal(
    at("03/04/2026 10:20:30", "mdy", "UTC"),
    "second 2026-03-04T10:20:30.000Z",
  );
  assert.equal(
    at("2026-01-02 21:00", "iso", "America/Sao_Paulo"),
    "minute 2026-01-03T00:00:00.000Z",
  );
  assert.equal(
    at("2026-01-02T21:00:05.250-03:00", "iso", "UTC"),
    "second 2026-01-03T00:00:05.250Z",
  );
  assert.equal(at("2026-01-02", "iso", "Asia/Tokyo"), "day 2026-01-02");
  assert.equal(
    at("1700000000", "unix-seconds", null),
    "second 2023-11-14T22:13:20.000Z",
  );
  assert.equal(
    at("1700000000000", "unix-milliseconds", null),
    "second 2023-11-14T22:13:20.000Z",
  );
  assert.equal(at("2026-03-08 02:30:00", "iso", "America/New_York"), "DATE");
  assert.equal(
    at("2026-11-01 01:30:00", "iso", "America/New_York"),
    "DATE_AMBIGUOUS",
  );
  assert.equal(
    at("2026-11-01 01:30:00-05:00", "iso", "America/New_York"),
    "second 2026-11-01T06:30:00.000Z",
  );
  for (const [value, format] of [
    ["31/02/2026", "dmy"],
    ["12/31/2026", "dmy"],
    ["2026-01-02 24:00", "iso"],
    ["01/02/26", "dmy"],
    ["01/02/2026 6:00 PM", "mdy"],
    ["1700000000000", "unix-seconds"],
    ["0", "unix-seconds"],
  ])
    assert.equal(at(value, format, "UTC"), "DATE", value);
});

test("CSV handles quotes, blank lines, line endings and damaged rows", () => {
  const result = parseCsv(
    [
      "time,scramble,note",
      '1.00,"R, U","said ""hi""\r\nsecond line"',
      "",
      "2.00,R",
      '3.00,R"U,x',
      '4.00,"R"U,x',
      "5.00,,=1+1",
    ].join("\r\n"),
    mapping({ header: true, columns: { scramble: 1, note: 2 } }),
  );
  assert.deepEqual(
    result.solves.map(({ position, rawMs, scramble, note }) => [
      position,
      rawMs,
      scramble,
      note,
    ]),
    [
      [2, 1000, "R, U", 'said "hi"\r\nsecond line'],
      [8, 5000, null, "=1+1"],
    ],
  );
  assert.deepEqual(
    result.rejects.map(({ position, reason }) => [position, reason]),
    [
      [5, "COLUMNS"],
      [6, "QUOTES"],
      [7, "QUOTES"],
    ],
  );
  assert.throws(
    () => parseCsv('1.00\n2.00,"open\n3.00', mapping()),
    code("UNCLOSED_QUOTE", 2),
  );
  assert.throws(
    () => parseCsv("time\n", mapping({ header: true })),
    code("NO_SOLVES"),
  );
  assert.equal(parseCsv("1.00\r2.00\r", mapping()).read, 2);
});

test("CSV penalties keep the raw time under both +2 conventions", () => {
  const read = (rows, patch) =>
    parseCsv(rows.join("\n"), mapping({ delimiter: ";", ...patch }));
  const results = ({ solves, rejects }) => [
    ...solves.map(({ position, rawMs, penalty }) => [position, rawMs, penalty]),
    ...rejects.map(({ position, reason }) => [position, reason]),
  ];
  const inline = [
    "12.34+",
    "DNF(9.87)",
    "DNF",
    "dnf (1:00.00)",
    "1.50+",
    "DNF(x)",
  ];
  assert.deepEqual(
    results(read(inline, { penalties: "inline", plusTwo: "included" })),
    [
      [1, 10340, "PLUS_TWO"],
      [2, 9870, "DNF"],
      [3, null, "DNF"],
      [4, 60000, "DNF"],
      [5, "TIME"],
      [6, "TIME"],
    ],
  );
  assert.deepEqual(
    results(read(["12.34+"], { penalties: "inline", plusTwo: "excluded" })),
    [[1, 12340, "PLUS_TWO"]],
  );
  assert.deepEqual(results(read(["12.34+", "DNF"], {})), [
    [1, "TIME"],
    [2, "TIME"],
  ]);
  assert.deepEqual(
    results(
      read(
        ["1.00;", "3.00;+2", "3.00;DNF", "DNF;-1", ";dnf", "3.00;4", ";OK"],
        {
          penalties: "column",
          plusTwo: "excluded",
          columns: { penalty: 1 },
        },
      ),
    ),
    [
      [1, 1000, "OK"],
      [2, 3000, "PLUS_TWO"],
      [3, 3000, "DNF"],
      [4, null, "DNF"],
      [5, null, "DNF"],
      [6, "PENALTY"],
      [7, "TIME"],
    ],
  );
});

test("the CSV draft answers what the file states and asks the rest", () => {
  const clear = draftFor(inspectCsv("Time,Date,Comment\n1.00,2026-01-01,x\n"));
  assert.equal(clear.delimiter, ",");
  assert.equal(clear.header, true);
  assert.deepEqual(
    [clear.columns.time, clear.columns.date, clear.columns.note],
    [0, 1, 2],
  );
  assert.deepEqual(openQuestions(clear), ["unit", "penalties", "dateFormat"]);
  assert.equal(completeMapping(clear), null);

  // Both the comma and the semicolon split every line.
  const unclear = draftFor(inspectCsv("12,34;R U\n10,20;L D\n"));
  assert.equal(unclear.delimiter, null);
  assert.equal(unclear.header, null);
  assert.deepEqual(openQuestions(unclear).slice(0, 3), [
    "delimiter",
    "header",
    "time",
  ]);
  assert.equal(draftFor(inspectCsv("time;time\n1;2\n")).columns.time, null);

  const answered = {
    ...clear,
    unit: "milliseconds",
    decimal: ",",
    penalties: "none",
    plusTwo: "included",
    dateFormat: "iso",
    timeZone: "UTC",
  };
  const finished = completeMapping(answered);
  assert.equal(finished.decimal, null);
  assert.equal(finished.plusTwo, null);
  assert.deepEqual(openQuestions({ ...answered, timeZone: "Mars/Base" }), [
    "timeZone",
  ]);
  assert.deepEqual(
    openQuestions({ ...answered, columns: { ...answered.columns, note: 0 } }),
    ["sharedColumn"],
  );
});

test("equal times survive while true repeats wait for a decision", () => {
  const parsed = {
    ...parseCstimer(
      cstimer({
        session1: [
          solve(8000, "R U", "", 1_700_000_000),
          solve(8000, "L D", "", 1_700_000_060),
          solve(8000, "F B", "", 1_700_000_060),
          solve(8000, "", "", 0),
          solve(8000, "", "", 0),
          solve(8003, "R  U", "", 1_700_000_000),
          solve([2000, 8000], "L D", "", 0),
        ],
      }),
    ),
    digest: "d",
  };
  const events = { session1: "333" };
  const undecided = buildPlan(parsed, none, decide({ events }));
  assert.deepEqual(
    undecided.similar.map(({ solve: { position }, samePenalty }) => [
      position,
      samePenalty,
    ]),
    [
      [6, true],
      [7, false],
    ],
  );
  assert.deepEqual(
    [undecided.counts.importing, undecided.counts.waiting],
    [5, 2],
  );
  assert.throws(() => toBatch(parsed, undecided), /PLAN_INCOMPLETE/);
  const mixed = buildPlan(
    parsed,
    none,
    decide({ events, similar: "skip", exceptions: new Set(["session1/7"]) }),
  );
  assert.deepEqual(
    [mixed.counts.importing, mixed.counts.similarSkipped],
    [6, 1],
  );
  for (const plan of [undecided, mixed])
    assert.equal(accounted(plan), parsed.read);
});

test("sessions without an event block the save and skipped ones are counted", () => {
  const parsed = {
    ...parseCstimer(
      cstimer({
        session1: [solve(1000), solve([5, 1])],
        session2: [solve(2000)],
      }),
    ),
    digest: "d",
  };
  const open = buildPlan(parsed, none, decide());
  assert.deepEqual(open.unmapped, ["session1", "session2"]);
  assert.equal(open.counts.importing, 0);
  const ready = buildPlan(
    parsed,
    none,
    decide({ events: { session1: "222", session2: "skip" } }),
  );
  assert.deepEqual(ready.counts, {
    read: 3,
    importing: 1,
    replayed: 0,
    similarSkipped: 0,
    sessionSkipped: 1,
    rejected: 1,
    waiting: 0,
    undated: 0,
    notes: 0,
  });
  const batch = toBatch(parsed, ready);
  assert.deepEqual(batch.sessions, [
    { key: "session1", name: null, event: "222" },
  ]);
  assert.equal(batch.solves[0].event, "222");
  assert.equal(accounted(open), 3);
});

test("cancelling at every step writes nothing", async () => {
  const memory = createMemoryLedger();
  const controller = start(memory);
  const source = file("a.txt", await fixture("cstimer-synthetic.txt"));

  const reading = controller.open(source);
  controller.cancel();
  await reading;
  assert.equal(controller.getSnapshot().step, "choose");
  assert.equal(controller.getSnapshot().notice, "cancelled");

  await controller.open(source);
  assert.equal(controller.getSnapshot().step, "review");
  controller.cancel();
  assert.equal(controller.getSnapshot().parsed, null);

  await controller.open(source);
  settleEvents(controller);
  controller.decideSimilar("import");
  let release;
  memory.faults.beforeApply = () =>
    new Promise((resolve) => (release = resolve));
  const saving = controller.confirm();
  while (!release) await new Promise((resolve) => setTimeout(resolve));
  controller.cancel();
  assert.equal(controller.getSnapshot().busy, "cancelling");
  release();
  await saving;
  assert.equal(controller.getSnapshot().notice, "cancelled");
  assert.equal(memory.stored("A").length, 0);
});

test("a lost answer is retried with the same batch and the file never imports twice", async () => {
  const memory = createMemoryLedger();
  const controller = start(memory);
  const source = file("a.txt", await fixture("cstimer-synthetic.txt"));
  await controller.open(source);
  settleEvents(controller);
  controller.decideSimilar("import");
  memory.faults.loseReply = true;
  await controller.confirm();
  assert.equal(controller.getSnapshot().failure, "UNKNOWN");
  assert.equal(memory.stored("A").length, 12);
  controller.setEvent("session1", "222");
  assert.equal(controller.getSnapshot().decisions.events.session1, "333");
  memory.faults.loseReply = false;
  await controller.confirm();
  assert.equal(controller.getSnapshot().step, "done");
  assert.equal(controller.getSnapshot().receipt.imported, 12);
  assert.equal(memory.stored("A").length, 12);
  // Two solves of 8.429 and two undated ones of 2.150 are all there.
  const raw = memory.stored("A").map(({ rawMs }) => rawMs);
  assert.equal(raw.filter((ms) => ms === 8429).length, 2);
  assert.equal(raw.filter((ms) => ms === 2150).length, 2);

  controller.cancel();
  await controller.open(
    file("renamed.txt", await fixture("cstimer-synthetic.txt")),
  );
  const { counts } = controller.getSnapshot().plan;
  assert.deepEqual(
    [counts.importing, counts.replayed, counts.waiting],
    [0, 12, 0],
  );
  await controller.confirm();
  assert.equal(memory.stored("A").length, 12);
});

test("cancelling after a lost answer does not claim that nothing was saved", async () => {
  const memory = createMemoryLedger();
  const controller = start(memory);
  await controller.open(file("a.txt", cstimer({ session1: [solve(1000)] })));
  settleEvents(controller);
  memory.faults.loseReply = true;
  await controller.confirm();
  controller.cancel();
  assert.equal(controller.getSnapshot().notice, "uncertain");
  assert.equal(memory.stored("A").length, 1);
});

test("a slow lookup for a closed file cannot affect the next one", async () => {
  const ledger = createMemoryLedger().signIn("A");
  const waiting = [];
  const controller = createImportController({
    parser: inlineParser,
    ledger: {
      ...ledger,
      known: () => new Promise((resolve) => waiting.push(resolve)),
    },
  });
  const contents = (time) => cstimer({ session1: [solve(time)] });
  const lookups = async (total) => {
    while (waiting.length < total)
      await new Promise((resolve) => setTimeout(resolve));
  };
  const first = controller.open(file("a.txt", contents(1000)));
  await lookups(1);
  const second = controller.open(file("b.txt", contents(2000)));
  await lookups(2);
  waiting[1](none);
  await second;
  waiting[0]({ imported: new Set(["session1/1"]), similar: new Map() });
  await first;
  settleEvents(controller);
  const { fileName, plan } = controller.getSnapshot();
  assert.equal(fileName, "b.txt");
  assert.deepEqual([plan.counts.importing, plan.counts.replayed], [1, 0]);
});

test("a failed write keeps the plan and the retry saves it once", async () => {
  const memory = createMemoryLedger();
  const controller = start(memory);
  await controller.open(file("a.txt", cstimer({ session1: [solve(1000)] })));
  settleEvents(controller);
  memory.faults.failWrite = true;
  await controller.confirm();
  assert.equal(controller.getSnapshot().failure, "WRITE_FAILED");
  assert.equal(memory.stored("A").length, 0);
  memory.faults.failWrite = false;
  await controller.confirm();
  assert.equal(memory.stored("A").length, 1);
});

test("a newer backup brings new solves and flags the overlap, including a changed penalty", async () => {
  const memory = createMemoryLedger();
  const controller = start(memory);
  await controller.open(file("a.txt", await fixture("cstimer-synthetic.txt")));
  settleEvents(controller);
  controller.decideSimilar("skip");
  await controller.confirm();
  const before = memory.stored("A");
  controller.cancel();

  await controller.open(
    file("b.txt", await fixture("cstimer-newer-backup.txt")),
  );
  const { plan } = controller.getSnapshot();
  assert.equal(plan.similar.length, 9);
  assert.deepEqual(
    plan.similar
      .filter(({ samePenalty }) => !samePenalty)
      .map(({ solve: { ref } }) => ref),
    ["session1/1"],
  );
  assert.ok(plan.similar.every(({ origin }) => origin === "earlier"));
  controller.decideSimilar("skip");
  await controller.confirm();
  assert.equal(controller.getSnapshot().receipt.imported, 2);
  assert.deepEqual(memory.stored("A").slice(0, before.length), before);
});

test("undo removes one batch and lets the file be imported again", async () => {
  const memory = createMemoryLedger();
  const controller = start(memory);
  const run = async (contents) => {
    await controller.open(file("x.txt", contents));
    settleEvents(controller);
    await controller.confirm();
  };
  await run(cstimer({ session1: [solve(1000)] }));
  controller.cancel();
  const second = cstimer({ session1: [solve(5000, "L"), solve(6000, "D")] });
  await run(second);
  await controller.undo();
  assert.equal(controller.getSnapshot().notice, "undone");
  assert.deepEqual(
    memory.stored("A").map(({ rawMs }) => rawMs),
    [1000],
  );
  await run(second);
  assert.equal(memory.stored("A").length, 3);
});

test("switching from A to B mid-save writes to neither and shows B nothing", async () => {
  const memory = createMemoryLedger();
  const a = start(memory, "A");
  const contents = cstimer({ session1: [solve(1000, "R", "nota de A")] });
  await a.open(file("a.txt", contents));
  settleEvents(a);
  let release;
  memory.faults.beforeApply = () =>
    new Promise((resolve) => (release = resolve));
  const saving = a.confirm();
  while (!release) await new Promise((resolve) => setTimeout(resolve));
  memory.faults.beforeApply = null;
  a.dispose();
  const b = start(memory, "B");
  release();
  await saving;
  assert.equal(memory.stored("A").length + memory.stored("B").length, 0);
  assert.equal(a.getSnapshot().parsed, null);

  await b.open(file("a.txt", contents));
  settleEvents(b);
  await b.confirm();
  const again = start(memory, "A");
  await again.open(file("a.txt", contents));
  // B's import is no evidence about A's history.
  assert.equal(again.getSnapshot().plan.counts.replayed, 0);
  assert.equal(memory.stored("B").length, 1);
});

test("a ledger from an ended login refuses reads, writes and undo", async () => {
  const memory = createMemoryLedger();
  const controller = start(memory);
  await controller.open(file("a.txt", cstimer({ session1: [solve(1000)] })));
  settleEvents(controller);
  memory.signOut();
  await controller.confirm();
  assert.equal(controller.getSnapshot().notice, "locked");
  assert.equal(controller.getSnapshot().parsed, null);
  await controller.open(file("a.txt", cstimer({ session1: [solve(1000)] })));
  assert.equal(controller.getSnapshot().notice, "locked");
  assert.equal(memory.stored("A").length, 0);
});

test("a batch is atomic, bound to its contents and safe against a second tab", async () => {
  const memory = createMemoryLedger();
  const ledger = memory.signIn("A");
  const parsed = await runJob({
    task: "cstimer",
    bytes: encode(cstimer({ session1: [solve(1000), solve(2000)] })),
  });
  const plan = buildPlan(parsed, none, decide({ events: { session1: "333" } }));
  const batch = toBatch(parsed, plan);
  const options = { signal: new AbortController().signal };
  const receipt = await ledger.commit(batch, options);
  assert.deepEqual(await ledger.commit(batch, options), receipt);
  await assert.rejects(
    ledger.commit({ ...batch, sessions: [] }, options),
    ({ code: value }) => value === "BATCH_REUSED",
  );
  assert.deepEqual(
    await ledger
      .commit(toBatch(parsed, plan), options)
      .then(({ imported, alreadyImported }) => [imported, alreadyImported]),
    [0, 2],
  );
  assert.equal(memory.stored("A").length, 2);
});

test("a remapped CSV is still recognised as the same file", async () => {
  const memory = createMemoryLedger();
  const controller = start(memory);
  const contents = "12.34\n10.00\n";
  const save = async (unit) => {
    controller.chooseFormat("csv");
    await controller.open(file("t.csv", contents));
    controller.splitBy(",");
    const { columns } = controller.getSnapshot().csv.draft;
    controller.editMapping({
      header: false,
      columns: { ...columns, time: 0 },
      unit,
      decimal: ".",
      penalties: "none",
    });
    await controller.applyMapping();
    settleEvents(controller);
    await controller.confirm();
  };
  await save("seconds");
  assert.equal(memory.stored("A").length, 2);
  controller.cancel();
  await save("seconds");
  assert.equal(controller.getSnapshot().plan.counts.replayed, 2);
  assert.equal(memory.stored("A").length, 2);
});

test("size limits refuse the whole file instead of cutting it", async () => {
  const rows = (count) => Array(count).fill("1.00").join("\n");
  assert.equal(
    parseCsv(rows(importLimits.solves), mapping()).read,
    importLimits.solves,
  );
  assert.throws(
    () => parseCsv(rows(importLimits.solves + 1), mapping()),
    code("TOO_MANY_SOLVES"),
  );
  const groups = Array.from(
    { length: importLimits.groups + 1 },
    (_, i) => `1.00,s${i}`,
  );
  assert.throws(
    () => parseCsv(groups.join("\n"), mapping({ columns: { session: 1 } })),
    code("TOO_MANY_GROUPS"),
  );
  const controller = start(createMemoryLedger());
  let read = false;
  await controller.open({
    name: "huge.txt",
    size: importLimits.bytes + 1,
    arrayBuffer: async () => (read = true),
  });
  assert.equal(controller.getSnapshot().problem.code, "TOO_LARGE");
  assert.equal(read, false);
});

test("one hundred thousand identical solves are all held for review", () => {
  const parsed = {
    ...parseCstimer(
      cstimer({ session1: Array(importLimits.solves).fill(solve(1000)) }),
    ),
    digest: "d",
  };
  const plan = buildPlan(parsed, none, decide({ events: { session1: "333" } }));
  assert.equal(plan.similar.length, importLimits.solves - 1);
});

test("no failure or log carries file content", async (t) => {
  const secret = "SEGREDO";
  const logs = [];
  for (const method of ["log", "info", "warn", "error", "debug"])
    t.mock.method(console, method, (...args) => logs.push(args));
  for (const job of [
    { task: "cstimer", bytes: encode(`{"${secret}": [`) },
    { task: "cstimer", bytes: encode(`{"${secret}": 1}`) },
    {
      task: "csv",
      encoding: "utf-8",
      mapping: mapping(),
      bytes: encode(`1.00\n"${secret}`),
    },
    { task: "csv", encoding: "utf-8", mapping: null, bytes: encode(secret) },
  ]) {
    const reply = await replyTo(job);
    assert.equal(reply.ok, false);
    assert.ok(!JSON.stringify(reply).includes(secret));
  }
  assert.deepEqual(logs, []);
});

test("both languages cover the same copy", () => {
  const shape = (value) =>
    value && typeof value === "object"
      ? Object.fromEntries(
          Object.entries(value).map(([key, item]) => [key, shape(item)]),
        )
      : typeof value;
  assert.deepEqual(shape(importCopy.en), shape(importCopy["pt-BR"]));
});
