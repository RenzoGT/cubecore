import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import {
  CONTRACT, ContractError, LOCALES, checkRead, formatValue, initialState,
  present, reduce, render,
} from "./contract.mjs";
import { REVISION, multiBlindFromGit, project, show as importer, snapshotFromGit } from "./fixtures.mjs";
import {
  apply, buildSample, fixtures, options, play, themes,
} from "./sample.mjs";

const { snapshot, scenarios, multiBlind } = fixtures;
const scenario = (id) => scenarios.find((s) => s.id === id);
const view = (id, locale = "en", eventId) =>
  present(play(scenario(id)), options(scenario(id), locale, eventId));
const read = (change = () => {}) => {
  const value = structuredClone({
    contract: CONTRACT,
    source: { status: "available", lastCheckedAt: snapshot.importedAt },
    snapshotStatus: "active",
    snapshot,
  });
  change(value);
  return value;
};
const loaded = (value = read()) =>
  reduce(reduce(initialState(), { type: "started" }), {
    type: "succeeded", request: 1, read: value,
  });
// A reply without a snapshot, sent after the given state.
const reply = (state, source, snapshotStatus) => {
  const next = reduce(state, { type: "started" });
  return reduce(next, {
    type: "succeeded",
    request: next.request,
    read: {
      contract: CONTRACT,
      source: { status: source, lastCheckedAt: null },
      snapshotStatus,
      snapshot: null,
    },
  });
};
const see = (state, now = "2026-01-04T12:05:00Z") =>
  present(state, { locale: "en", now, maxAgeMs: fixtures.maxAgeDays * 86_400_000 });
const show = (v) => `${v.text} ${v.unit}`.trim();

const hasImporter = (() => {
  try {
    execFileSync("git", ["cat-file", "-e", `${REVISION}^{commit}`], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
})();

test("the fixture matches the reviewed importer data",
  { skip: !hasImporter && `commit ${REVISION} is not in this clone` }, () => {
    assert.equal(fixtures.importerRevision, REVISION);
    assert.deepEqual(snapshotFromGit(snapshot.importedAt), snapshot);
    const attempts = snapshot.results.flatMap((r) => r.attempts);
    assert.deepEqual([snapshot.events.length, snapshot.results.length, attempts.length], [4, 6, 18]);
  });

test("the packed score vectors match the importer's own tests",
  { skip: !hasImporter && `commit ${REVISION} is not in this clone` }, () => {
    assert.deepEqual(multiBlindFromGit(), multiBlind);
    // The contract's upper limit is the width of the importer's field.
    assert.match(importer("model.go"), /\n\tRaw +int32\n/);
  });

// Runs without the importer commit, against the vectors saved in the fixture.
const checkPacked = (data) => {
  const seen = [];
  for (const r of data.results.filter((r) => r.eventId.startsWith("333mb")))
    for (const v of [r.best, ...r.attempts.map((a) => a.value)]) {
      const { raw, legacy, ...multi } = multiBlind.accepted.find((m) => m.raw === v.raw);
      assert.deepEqual(v.multi, multi);
      assert.equal(legacy, r.eventId === "333mbo");
      seen.push(raw);
    }
  return seen;
};
test("fixture scores agree with the importer in both packed formats", () => {
  assert.deepEqual(checkPacked(snapshot), [930036001, 930036001, 1901299999, 1901299999]);
  const changed = structuredClone(snapshot);
  changed.results[4].best.multi = { solved: 1, attempted: 2, seconds: 1 };
  assert.throws(() => checkPacked(changed), assert.AssertionError);
  for (const raw of multiBlind.rejected)
    assert.throws(() => project(raw, "multi", false), /no importer vector/);
});

test("packed scores show a zero time and an unknown time differently", () => {
  const shown = (locale) =>
    multiBlind.accepted.map(({ raw }) => show(formatValue(project(raw, "multi", false), locale)));
  assert.deepEqual(shown("en"), ["7/8 cubes · 6:00", "9/12 cubes · time unknown",
    "7/8 cubes · time unknown", "7/8 cubes · 0:00", "9/12 cubes · 9:00"]);
  assert.deepEqual(shown("pt-BR"), ["7/8 cubos · 6:00", "9/12 cubos · tempo desconhecido",
    "7/8 cubos · tempo desconhecido", "7/8 cubos · 0:00", "9/12 cubos · 9:00"]);
});

test("raw values stay inside the importer's signed 32-bit field", () => {
  const max = 2 ** 31 - 1;
  const fields = [
    [0, "best", "time", false], [0, "average", "time", true],
    [3, "best", "number", false], [3, "average", "number", true],
  ];
  for (const [row, field, format, average] of fields) {
    const set = (raw) => read((r) => (r.snapshot.results[row][field] = project(raw, format, average)));
    for (const raw of [-2, -1, 0, 1, max]) assert.doesNotThrow(() => checkRead(set(raw)));
    for (const raw of [-3, max + 1]) assert.throws(() => checkRead(set(raw)), ContractError, `${field} ${raw}`);
  }
  const attempt = read((r) => (r.snapshot.results[0].attempts[0].value = project(max + 1, "time", false)));
  assert.throws(() => checkRead(attempt), ContractError);
});

test("an event without rows is not described as an empty import", () => {
  const expected = {
    en: ["No results for this event", "The data from 2 Jan 2026 has no results for 3×3 One-Handed."],
    "pt-BR": ["Nenhum resultado nesta modalidade", "Os dados de 2 jan 2026 não têm resultados para 3×3 Com Uma Mão."],
  };
  for (const locale of LOCALES) {
    const v = view("event-empty", locale);
    assert.deepEqual([v.message.title, v.message.text], expected[locale]);
    assert.equal(v.source.dataDate.iso, snapshot.exportedAt);
    assert.equal(view("event-empty", locale, "333").results.length, 3);
    assert.equal(view("event-empty", locale, "333").message, null);
    // A first read without data, and an import with no rows at all, differ.
    const first = view("empty", locale);
    assert.notEqual(first.message.title, v.message.title);
    assert.equal(first.source, null);
    const none = loaded(read((r) => (r.snapshot.results = [])));
    assert.deepEqual(present(none, options(scenario("current"), locale)).message, first.message);
  }
});

test("WCA-04 units and statuses in both languages", () => {
  const expected = {
    en: {
      333: [["8.42 s", "9.00 s"], ["8.42 s", "DNF"], ["8.42 s", "No result"]],
      "333fm": [["28 moves", "28.67 moves"]],
      "333mbf": [["7/8 cubes · 6:00", "No result"]],
      "333mbo": [["9/12 cubes · time unknown", "No result"]],
    },
    "pt-BR": {
      333: [["8.42 s", "9.00 s"], ["8.42 s", "DNF"], ["8.42 s", "Sem resultado"]],
      "333fm": [["28 movimentos", "28.67 movimentos"]],
      "333mbf": [["7/8 cubos · 6:00", "Sem resultado"]],
      "333mbo": [["9/12 cubos · tempo desconhecido", "Sem resultado"]],
    },
  };
  for (const locale of LOCALES)
    for (const [event, rows] of Object.entries(expected[locale]))
      assert.deepEqual(
        view("current", locale, event).results.map((r) => [show(r.best), show(r.average)]),
        rows,
      );
  const [, second, third] = view("current").results;
  assert.deepEqual(second.attempts.map(show), ["8.42 s", "DNF", "DNS", "9.00 s", "9.50 s"]);
  assert.deepEqual(third.attempts.map((a) => a.status), ["valid", "dnf", "no_result"]);
  assert.deepEqual([second.attempts[1].label, second.attempts[2].label], ["Did not finish", "Did not start"]);
  assert.equal(second.place, "Place 2");
});

test("time boundaries keep every centisecond", () => {
  const time = (raw) => show(formatValue(project(raw, "time", false), "pt-BR"));
  assert.deepEqual([1, 5999, 6000, 6234, 360000].map(time),
    ["0.01 s", "59.99 s", "1:00.00 min", "1:02.34 min", "1:00:00.00 h"]);
});

test("each scenario has the expected state, notice and retry", () => {
  const rows = scenarios.map(({ id }) => {
    const v = view(id);
    return [id, v.state, v.stale, v.results.length, Boolean(v.notice), Boolean(v.retry)];
  });
  assert.deepEqual(rows, [
    ["current", "current", false, 3, false, false],
    ["event-empty", "current", false, 0, false, false],
    ["stale", "stale", true, 3, true, false],
    ["outage", "outage", false, 3, true, true],
    ["outage-absent", "outage", false, 3, true, true],
    ["outage-stale", "outage", true, 3, true, true],
    ["unavailable", "unavailable", false, 0, false, true],
    ["recovered", "current", false, 3, true, false],
    ["withdrawn", "withdrawn", false, 0, false, false],
    ["withdrawn-outage", "withdrawn", false, 0, false, true],
    ["empty", "empty", false, 0, false, false],
    ["loading", "loading", false, 0, false, false],
  ]);
});

test("WCA-07 an outage keeps dated rows, then retry fails and recovers", () => {
  const s = scenario("outage");
  const see = (state) => present(state, options(s, "en"));
  let state = play(s);
  const before = see(state);
  assert.match(before.notice.text, /2 Jan 2026/);
  assert.deepEqual(before.results, view("current").results);

  const busy = see(apply(state, "pending"));
  assert.deepEqual([busy.busy, busy.retry.text, busy.results.length], [true, "Trying again…", 3]);

  state = apply(state, "failure", snapshot, s.now);
  assert.deepEqual([see(state).state, see(state).results.length], ["outage", 3]);

  state = apply(state, "success", snapshot, s.now);
  const after = see(state);
  assert.equal(after.retry, null);
  assert.match(after.notice.text, /available again/);
  // A replayed import moves the check, never the data date or the last update.
  assert.deepEqual(after.source.dataDate, before.source.dataDate);
  assert.deepEqual(after.source.updated, before.source.updated);
  assert.equal(after.source.checked.iso, s.now);
});

test("an outage without prior data shows no value, then recovers", () => {
  const s = scenario("unavailable");
  const v = view("unavailable");
  assert.deepEqual([v.results, v.events, v.source], [[], [], null]);
  assert.doesNotMatch(render(v), /<article|<time|0\.00/);
  const back = present(apply(play(s), "success", snapshot, s.now), options(s, "en"));
  assert.equal(back.results.length, 3);
  assert.equal(back.source.updated.iso, s.now);
});

test("an outage reply without the snapshot keeps the dated rows", () => {
  const before = see(loaded());
  let state = reply(loaded(), "unavailable", "absent");
  for (let i = 0; i < 2; i++) {
    const v = see(state);
    assert.deepEqual([v.state, v.results], ["outage", before.results]);
    assert.match(v.notice.text, /could not check.*2 Jan 2026/);
    assert.deepEqual(v.source, before.source);
    assert.ok(v.retry);
    state = reply(state, "unavailable", "absent");
  }
  // Recovery with the same old export brings the source back, not freshness.
  const now = "2026-01-20T09:00:00Z";
  const back = see(apply(state, "success", snapshot, now), now);
  assert.deepEqual([back.state, back.stale, back.results.length, back.retry], ["stale", true, 3, null]);
  assert.match(back.notice.text, /available again, but/);
});

test("the same outage reply on a first read shows no value", () => {
  const v = see(reply(initialState(), "unavailable", "absent"));
  assert.deepEqual([v.state, v.results, v.source], ["unavailable", [], null]);
  assert.ok(v.retry);
});

test("a healthy source that sends nothing does not erase the rows", () => {
  const v = see(reply(loaded(), "available", "absent"));
  assert.deepEqual([v.state, v.results.length], ["outage", 3]);
  assert.equal(see(reply(initialState(), "available", "absent")).state, "empty");
});

test("only a withdrawal removes the rows, and no failure restores them", () => {
  for (const source of ["available", "unavailable"]) {
    let state = reply(loaded(), source, "withdrawn");
    const steps = [
      (s) => s,
      (s) => apply(s, "failure"),
      (s) => reply(s, "unavailable", "absent"),
      (s) => reply(s, "available", "absent"),
    ];
    for (const step of steps) {
      state = step(state);
      const v = see(state);
      assert.deepEqual([v.state, v.results, v.source], ["withdrawn", [], null]);
      assert.doesNotMatch(render(v), /<article|<time|8\.42/);
    }
    assert.equal(see(apply(state, "success", snapshot, "2026-01-04T12:05:00Z")).results.length, 3);
  }
});

test("a null snapshot without a reason is refused and keeps the rows", () => {
  const old = read((r) => {
    r.source.status = "unavailable";
    r.snapshot = null;
    delete r.snapshotStatus;
  });
  const state = reduce(reduce(loaded(), { type: "started" }), { type: "succeeded", request: 2, read: old });
  assert.deepEqual([see(state).state, see(state).results.length], ["outage", 3]);
});

test("recovery of an old export is still stale", () => {
  const s = scenario("outage-stale");
  const v = present(apply(play(s), "success", snapshot, s.now), options(s, "en"));
  assert.deepEqual([v.state, v.stale, v.retry], ["stale", true, null]);
  assert.match(v.notice.text, /available again, but/);
});

test("staleness starts exactly at the limit and uses the export date", () => {
  const at = (now) => present(loaded(), { locale: "en", now, maxAgeMs: 86_400_000 }).stale;
  assert.equal(at("2026-01-03T03:04:04Z"), false);
  assert.equal(at("2026-01-03T03:04:05Z"), true);
  // The limit is undecided, so the contract has no default to fall back on.
  assert.throws(() => present(loaded(), { locale: "en", now: snapshot.importedAt }), /maxAgeMs/);
});

test("late replies are ignored and a server rollback is shown", () => {
  let state = reduce(loaded(), { type: "started" });
  state = reduce(state, { type: "started" });
  assert.equal(reduce(state, { type: "failed", request: 2 }), state);
  const older = read((r) => (r.snapshot.exportedAt = "2026-01-01T00:00:00Z"));
  state = reduce(state, { type: "succeeded", request: 3, read: older });
  assert.equal(state.read.snapshot.exportedAt, "2026-01-01T00:00:00Z");
  assert.equal(reduce(state, { type: "failed", request: 3 }), state);
});

test("the boundary rejects foreign, official or inconsistent data", () => {
  const bad = {
    "Timer field": (r) => (r.snapshot.results[0].durationMs = 8420),
    "video field": (r) => (r.snapshot.results[0].videoId = "v1"),
    "member field": (r) => (r.source.memberId = "m1"),
    "training list": (r) => (r.training = []),
    "attempt note": (r) => (r.snapshot.results[0].attempts[0].note = "x"),
    "official coverage": (r) => (r.snapshot.coverage = "official"),
    "other source": (r) => (r.snapshot.sourceUrl = "https://example.test/"),
    "other version": (r) => (r.snapshot.formatVersion = "v3.0.0"),
    "other contract": (r) => (r.contract = "g2-wca-result-2"),
    "impossible date": (r) => (r.snapshot.exportedAt = "2026-02-30T00:00:00Z"),
    "import before export": (r) => (r.snapshot.importedAt = "2026-01-01T00:00:00Z"),
    "DNF as a number": (r) => (r.snapshot.results[1].average.status = "valid"),
    "moves as time": (r) => (r.snapshot.results[3].best.unit = "centiseconds"),
    "missing event": (r) => (r.snapshot.results[0].eventId = "222"),
    "duplicate attempt": (r) => (r.snapshot.results[0].attempts[1].number = 1),
    "active without snapshot": (r) => (r.snapshot = null),
    "withdrawn with snapshot": (r) => (r.snapshotStatus = "withdrawn"),
    "absent with snapshot": (r) => (r.snapshotStatus = "absent"),
    "unknown snapshot status": (r) => (r.snapshotStatus = "gone"),
    "missing status": (r) => delete r.snapshot.results[0].best.status,
  };
  assert.doesNotThrow(() => checkRead(read()));
  for (const [name, change] of Object.entries(bad)) {
    assert.throws(() => checkRead(read(change)), ContractError, name);
    const state = reduce(loaded(), { type: "started" });
    const next = reduce(state, { type: "succeeded", request: 2, read: read(change) });
    assert.equal(next.failed, true, name);
    assert.equal(next.read, state.read, name);
  }
});

test("every view is labelled as an example and never as official", () => {
  for (const { id } of scenarios)
    for (const locale of LOCALES) {
      const v = view(id, locale);
      assert.deepEqual([v.official, v.evidence], [false, "wca_snapshot"]);
      const html = render(v);
      assert.match(html, locale === "en" ? /Example data.*Not official/ : /Dados de exemplo.*Não são oficiais/);
      assert.doesNotMatch(html, /undefined|\[object|NaN/);
      if (v.source) assert.match(html, /datetime="2026-01-02T03:04:05Z">2 [Jj]an 2026, 03:04 UTC/);
    }
});

test("supplied text is escaped and unknown codes stay visible", () => {
  const value = read((r) => {
    r.snapshot.events[0] = { id: "new", name: "<img src=x>", format: "time" };
    r.snapshot.results = [{ ...r.snapshot.results[0], eventId: "new", roundTypeId: "z", formatId: "9" }];
  });
  const html = render(present(loaded(value), { ...options(scenario("current"), "en"), eventId: "new" }));
  assert.match(html, /&lt;img src=x&gt;/);
  assert.doesNotMatch(html, /<img/);
  assert.match(html, /Round z/);
  assert.match(html, /Format 9/);
});

test("the saved sample is current, self-contained and cannot connect", () => {
  const html = readFileSync(new URL("./sample.html", import.meta.url), "utf8").replaceAll("\r\n", "\n");
  assert.equal(html, buildSample());
  assert.match(html, /default-src 'none'/);
  assert.doesNotMatch(html, /\b(?:fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|localStorage|indexedDB)\b|\bimport\b\s*[({"']|<link|<img|<iframe|\ssrc=|url\(/);
  // Links wait for a click. The only destination is the export's own page.
  assert.deepEqual([...new Set([...html.matchAll(/href="(https?:[^"]+)"/g)].map((m) => m[1]))], [snapshot.sourceUrl]);
  const mark = readFileSync(new URL("../../../design/three-faces.svg", import.meta.url), "utf8");
  const paths = [...mark.matchAll(/ d="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(paths.length, 3);
  for (const d of paths) {
    assert.equal(d.match(/M/g).length, 9);
    assert.ok(html.includes(d));
  }
});

// Function source text keeps the checkout's line endings, so a Windows
// checkout must still build the same bytes as an LF one.
test("LF and CRLF checkouts build the same sample", async () => {
  const root = mkdtempSync(join(tmpdir(), "g2-wca-"));
  try {
    const built = [];
    for (const [name, end] of [["lf", "\n"], ["crlf", "\r\n"]]) {
      const dir = join(root, name, "docs/harness/proposals/g2-wca-result");
      mkdirSync(dir, { recursive: true });
      mkdirSync(join(root, name, "docs/design"), { recursive: true });
      for (const file of ["contract.mjs", "sample.mjs", "fixtures.json", "../../../design/three-faces.svg"]) {
        const source = readFileSync(new URL(file, import.meta.url), "utf8");
        writeFileSync(join(dir, file), source.replace(/\r?\n/g, end));
      }
      const copy = await import(pathToFileURL(join(dir, "sample.mjs")).href);
      built.push(copy.buildSample());
    }
    assert.ok(!built[1].includes("\r"), "CRLF leaked into the sample");
    assert.equal(built[1], built[0]);
    assert.equal(built[0], buildSample());
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

// Drives the embedded page script with a minimal DOM stand-in, not a browser.
test("the embedded script draws, switches and retries", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const script = buildSample().match(/<script type="module">\n([\s\S]*)<\/script>/)[1];
  const node = () => ({
    innerHTML: "", textContent: "", on: {}, contains: () => false,
    addEventListener(type, handler) { this.on[type] = handler; },
  });
  const nodes = { root: node(), live: node(), title: { focus() {} }, review: node() };
  const document = {
    documentElement: { dataset: {} },
    getElementById: (id) => nodes[id] ?? null,
    querySelector: (q) => (q === ".review" ? nodes.review : { value: "current" }),
  };
  new Function("document", "innerWidth", "setTimeout", "clearTimeout", `"use strict";${script}`)(
    document, 390, setTimeout, clearTimeout);
  const pick = (name, value) => nodes.review.on.change({ target: { name, value } });
  const retry = () => nodes.root.on.click({ target: { closest: () => ({}) } });
  assert.match(nodes.root.innerHTML, /data-state="current"/);
  pick("locale", "pt-BR");
  pick("theme", "dark");
  assert.deepEqual([document.documentElement.lang, document.documentElement.dataset.theme], ["pt-BR", "dark"]);
  pick("scenario", "unavailable");
  assert.match(nodes.live.textContent, /indisponíveis/);
  retry();
  retry();
  assert.match(nodes.root.innerHTML, /aria-busy="true"[\s\S]*Tentando de novo/);
  t.mock.timers.tick(900);
  assert.match(nodes.root.innerHTML, /data-state="unavailable" aria-busy="false"/);
  retry();
  t.mock.timers.tick(900);
  assert.match(nodes.root.innerHTML, /data-state="current"/);
  pick("scenario", "event-empty");
  assert.match(nodes.live.textContent, /nesta modalidade/);
  nodes.root.on.change({ target: { name: "event", value: "333fm" } });
  assert.match(nodes.root.innerHTML, /28\.67<\/b> <small>movimentos/);
});

test("text colors keep a 4.5 to 1 contrast in both themes", () => {
  const light = (hex) => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const pairs = ["ink page", "muted page", "link page", "ink raised", "muted raised",
    "ink tint", "link tint", "medal gold", "label primary"];
  for (const [name, theme] of Object.entries(themes))
    for (const pair of pairs) {
      const [a, b] = pair.split(" ").map((k) => light(theme[k])).sort((x, y) => y - x);
      const ratio = (a + 0.05) / (b + 0.05);
      assert.ok(ratio >= 4.5, `${name} ${pair} ${ratio.toFixed(2)}`);
    }
});
