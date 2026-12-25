// g2-wca-result-1. Presentation contract for a dated WCA results snapshot.
// Pure functions only: no clock, network, storage, Timer or video input.
// sample.mjs embeds this file in the page, so it must stay free of imports.

export const CONTRACT = "g2-wca-result-1";
export const FORMAT_URL =
  "https://www.worldcubeassociation.org/export/results";
const COVERAGE = "synthetic_fixture";

export class ContractError extends Error {}
const fail = (path, why) => {
  throw new ContractError(`${path}: ${why}`);
};

// Unknown keys are rejected. That keeps training, video, member and account
// fields from travelling through this surface by accident.
function shape(value, path, keys) {
  if (value === null || typeof value !== "object" || Array.isArray(value))
    fail(path, "expected an object");
  for (const key of Object.keys(value))
    if (!keys.includes(key)) fail(`${path}.${key}`, "field outside contract");
  for (const key of keys)
    if (!Object.hasOwn(value, key)) fail(`${path}.${key}`, "missing field");
}
const list = (value, path) =>
  Array.isArray(value) ? value : fail(path, "expected a list");
const key = (value, path) =>
  typeof value === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(value)
    ? value
    : fail(path, "invalid key");
const integer = (value, path, min) =>
  Number.isSafeInteger(value) && value >= min
    ? value
    : fail(path, "invalid integer");
function instant(value, path) {
  const valid =
    typeof value === "string" &&
    /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(value) &&
    !Number.isNaN(Date.parse(value)) &&
    new Date(value).toISOString() === value.replace("Z", ".000Z");
  return valid ? Date.parse(value) : fail(path, "expected a UTC instant");
}

// Raw integers are int32 in the importer. Packed Multi-Blind scores arrive
// decoded: the producer owns that step and this contract does not repeat it.
const MAX_RAW = 2 ** 31 - 1;
const STATUS = { "-2": "dns", "-1": "dnf", 0: "no_result" };
function checkValue(value, path, format, average) {
  shape(value, path, ["raw", "status", "unit", "multi"]);
  if (integer(value.raw, `${path}.raw`, -2) > MAX_RAW)
    fail(`${path}.raw`, "outside the importer range");
  const status = STATUS[value.raw] ?? "valid";
  if (value.status !== status) fail(`${path}.status`, "does not match raw");
  let unit = null;
  if (status === "valid") {
    if (format === "multi" && average) fail(path, "multi-blind average");
    unit =
      format === "time"
        ? "centiseconds"
        : format === "multi"
          ? "multi_blind"
          : average
            ? "hundredths_of_a_move"
            : "moves";
  }
  if (value.unit !== unit) fail(`${path}.unit`, "does not match event");
  if (unit !== "multi_blind") {
    if (value.multi !== null) fail(`${path}.multi`, "unexpected score");
    return;
  }
  const at = `${path}.multi`;
  shape(value.multi, at, ["solved", "attempted", "seconds"]);
  integer(value.multi.solved, `${at}.solved`, 1);
  integer(value.multi.attempted, `${at}.attempted`, value.multi.solved);
  // null means the export did not record a time. Zero is never a stand-in.
  if (value.multi.seconds !== null)
    integer(value.multi.seconds, `${at}.seconds`, 0);
}

export function checkRead(read) {
  shape(read, "read", ["contract", "source", "snapshotStatus", "snapshot"]);
  if (read.contract !== CONTRACT) fail("read.contract", "unsupported version");
  const { source, snapshot } = read;
  shape(source, "source", ["status", "lastCheckedAt"]);
  if (!["available", "unavailable"].includes(source.status))
    fail("source.status", "unknown status");
  if (source.lastCheckedAt !== null)
    instant(source.lastCheckedAt, "source.lastCheckedAt");
  // A null snapshot alone would not say whether the server removed the data or
  // just could not send it, so every read states which one it means.
  if (!["active", "absent", "withdrawn"].includes(read.snapshotStatus))
    fail("read.snapshotStatus", "unknown status");
  if ((read.snapshotStatus === "active") !== (snapshot !== null))
    fail("read.snapshot", "does not match snapshotStatus");
  if (snapshot === null) return read;

  shape(snapshot, "snapshot", [
    "coverage",
    "sourceUrl",
    "formatVersion",
    "exportedAt",
    "importedAt",
    "events",
    "results",
  ]);
  // No trusted ingestion path exists yet, so nothing may claim to be official.
  if (snapshot.coverage !== COVERAGE)
    fail("snapshot.coverage", "only the synthetic fixture is supported");
  if (snapshot.sourceUrl !== FORMAT_URL)
    fail("snapshot.sourceUrl", "unexpected source");
  if (snapshot.formatVersion !== "v2.0.2")
    fail("snapshot.formatVersion", "unsupported version");
  if (
    instant(snapshot.importedAt, "snapshot.importedAt") <
    instant(snapshot.exportedAt, "snapshot.exportedAt")
  )
    fail("snapshot.importedAt", "earlier than the export");

  const formats = new Map();
  for (const [i, event] of list(snapshot.events, "events").entries()) {
    const path = `events[${i}]`;
    shape(event, path, ["id", "name", "format"]);
    key(event.id, `${path}.id`);
    if (formats.has(event.id)) fail(`${path}.id`, "duplicate");
    if (typeof event.name !== "string" || !event.name.trim())
      fail(`${path}.name`, "blank");
    if (!["time", "number", "multi"].includes(event.format))
      fail(`${path}.format`, "unknown");
    formats.set(event.id, event.format);
  }
  const ids = new Set();
  for (const [i, result] of list(snapshot.results, "results").entries()) {
    const path = `results[${i}]`;
    shape(result, path, [
      "id",
      "competitionId",
      "eventId",
      "roundTypeId",
      "personId",
      "formatId",
      "position",
      "best",
      "average",
      "attempts",
    ]);
    integer(result.id, `${path}.id`, 1);
    if (ids.has(result.id)) fail(`${path}.id`, "duplicate");
    ids.add(result.id);
    for (const name of ["competitionId", "roundTypeId", "personId", "formatId"])
      key(result[name], `${path}.${name}`);
    const format = formats.get(result.eventId);
    if (!format) fail(`${path}.eventId`, "missing event");
    integer(result.position, `${path}.position`, 1);
    checkValue(result.best, `${path}.best`, format, false);
    checkValue(result.average, `${path}.average`, format, true);
    if (!list(result.attempts, `${path}.attempts`).length)
      fail(`${path}.attempts`, "empty");
    let last = 0;
    for (const [n, attempt] of result.attempts.entries()) {
      const at = `${path}.attempts[${n}]`;
      shape(attempt, at, ["number", "value"]);
      last = integer(attempt.number, `${at}.number`, last + 1);
      checkValue(attempt.value, `${at}.value`, format, false);
    }
  }
  return read;
}

// Client state. A failure or an "absent" reply keeps the last known data.
// "active" replaces it even with an older date, so a server rollback reaches the
// screen. Only "withdrawn" removes it, including during an outage.
export const initialState = () => ({
  request: 0,
  busy: false,
  failed: false,
  recovered: false,
  read: null,
});
export const isOutage = (state) =>
  state.failed || state.read?.source.status === "unavailable";

export function reduce(state, event) {
  if (event.type === "started")
    return {
      ...state,
      request: state.request + 1,
      busy: true,
    };
  // A reply to a superseded request must not overwrite a newer one.
  if (event.request !== state.request || !state.busy) return state;
  const failed = { ...state, busy: false, failed: true, recovered: false };
  if (event.type === "failed") return failed;
  if (event.type !== "succeeded") throw new TypeError("unknown event");
  try {
    checkRead(event.read);
  } catch (error) {
    if (error instanceof ContractError) return failed;
    throw error;
  }
  let { read } = event;
  let incomplete = false;
  if (read.snapshotStatus === "absent" && state.read) {
    const { snapshotStatus, snapshot, source } = state.read;
    // A healthy source with nothing to send contradicts the rows on screen.
    incomplete = snapshot !== null && read.source.status === "available";
    read = {
      ...read,
      source: {
        ...read.source,
        lastCheckedAt: read.source.lastCheckedAt ?? source.lastCheckedAt,
      },
      snapshotStatus,
      snapshot,
    };
  }
  const next = { ...state, busy: false, failed: incomplete, read };
  return { ...next, recovered: isOutage(state) && !isOutage(next) };
}

const COPY = {
  en: {
    title: "WCA results",
    label: "Example data",
    labelDetail:
      "Invented results in the WCA export format. Not official and not checked with the WCA.",
    loading: "Loading results…",
    retry: "Try again",
    retrying: "Trying again…",
    stale: (d) => `This data is from ${d} and may be out of date.`,
    outage: (d) => `We could not check for updates. Showing data from ${d}.`,
    outageStale: (d) =>
      `We could not check for updates. Showing data from ${d}, which may be out of date.`,
    recovered: (d) => `The source is available again. Showing data from ${d}.`,
    recoveredStale: (d) =>
      `The source is available again, but this data is still from ${d} and may be out of date.`,
    noneTitle: "Results are unavailable right now",
    none: "We could not reach the source and there is no earlier data to show.",
    withdrawnTitle: "These results were removed",
    withdrawn: "This data was withdrawn and is no longer shown.",
    emptyTitle: "No results yet",
    empty: "The source answered, but no results have been imported.",
    noRowsTitle: "No results for this event",
    noRows: (d, event) => `The data from ${d} has no results for ${event}.`,
    events: "Event",
    best: "Single",
    average: "Average",
    attempts: "Attempts",
    attempt: "Attempt",
    place: (n) => `Place ${n}`,
    competitor: "Fictional competitor",
    sourceTitle: "Where this data comes from",
    source: "Source",
    sourceName: "Synthetic fixture, WCA export format",
    dataDate: "Data from",
    updated: "Last update",
    checked: "Last successful check",
    never: "Not recorded",
    link: "About the WCA export",
    separate:
      "Practice times and videos are separate and never change these results.",
    status: {
      dnf: ["DNF", "Did not finish"],
      dns: ["DNS", "Did not start"],
      no_result: ["No result", "No result"],
    },
    moves: "moves",
    cubes: "cubes",
    unknownTime: "time unknown",
    months: "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec",
    names: {
      333: "3×3",
      "333oh": "3×3 One-Handed",
      "333fm": "3×3 Fewest Moves",
      "333mbf": "3×3 Multi-Blind",
      "333mbo": "3×3 Multi-Blind, old style",
    },
    rounds: { 1: "First round", f: "Final" },
    formats: {
      1: "Best of 1",
      3: "Best of 3",
      a: "Average of 5",
      m: "Mean of 3",
    },
    round: "Round",
    format: "Format",
  },
  "pt-BR": {
    title: "Resultados da WCA",
    label: "Dados de exemplo",
    labelDetail:
      "Resultados inventados no formato de exportação da WCA. Não são oficiais nem foram conferidos com a WCA.",
    loading: "Carregando resultados…",
    retry: "Tentar de novo",
    retrying: "Tentando de novo…",
    stale: (d) => `Estes dados são de ${d} e podem estar desatualizados.`,
    outage: (d) =>
      `Não foi possível buscar atualizações. Mostrando dados de ${d}.`,
    outageStale: (d) =>
      `Não foi possível buscar atualizações. Mostrando dados de ${d}, que podem estar desatualizados.`,
    recovered: (d) => `A fonte voltou a responder. Mostrando dados de ${d}.`,
    recoveredStale: (d) =>
      `A fonte voltou a responder, mas estes dados ainda são de ${d} e podem estar desatualizados.`,
    noneTitle: "Resultados indisponíveis no momento",
    none: "Não conseguimos acessar a fonte e não há dados anteriores para mostrar.",
    withdrawnTitle: "Estes resultados foram removidos",
    withdrawn: "Estes dados foram retirados e não são mais exibidos.",
    emptyTitle: "Nenhum resultado ainda",
    empty: "A fonte respondeu, mas nenhum resultado foi importado.",
    noRowsTitle: "Nenhum resultado nesta modalidade",
    noRows: (d, event) => `Os dados de ${d} não têm resultados para ${event}.`,
    events: "Modalidade",
    best: "Single",
    average: "Média",
    attempts: "Tentativas",
    attempt: "Tentativa",
    place: (n) => `${n}º lugar`,
    competitor: "Competidor fictício",
    sourceTitle: "De onde vêm estes dados",
    source: "Fonte",
    sourceName: "Amostra sintética, formato de exportação da WCA",
    dataDate: "Dados de",
    updated: "Última atualização",
    checked: "Última consulta com sucesso",
    never: "Sem registro",
    link: "Sobre a exportação da WCA",
    separate:
      "Tempos de treino e vídeos ficam separados e nunca mudam estes resultados.",
    status: {
      dnf: ["DNF", "Não terminou"],
      dns: ["DNS", "Não começou"],
      no_result: ["Sem resultado", "Sem resultado"],
    },
    moves: "movimentos",
    cubes: "cubos",
    unknownTime: "tempo desconhecido",
    months: "jan fev mar abr mai jun jul ago set out nov dez",
    names: {
      333: "3×3",
      "333oh": "3×3 Com Uma Mão",
      "333fm": "3×3 Menos Movimentos",
      "333mbf": "3×3 Multi-Blind",
      "333mbo": "3×3 Multi-Blind, formato antigo",
    },
    rounds: { 1: "Primeira fase", f: "Final" },
    formats: {
      1: "Melhor de 1",
      3: "Melhor de 3",
      a: "Média de 5",
      m: "Média de 3",
    },
    round: "Fase",
    format: "Formato",
  },
};
export const LOCALES = Object.keys(COPY);

// UTC is explicit so a viewer's time zone cannot move the snapshot's day.
function date(iso, t) {
  const d = new Date(iso);
  const day = `${d.getUTCDate()} ${t.months.split(" ")[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  return { iso, day, text: `${day}, ${iso.slice(11, 16)} UTC` };
}

const two = (n) => String(n).padStart(2, "0");
function clock(seconds) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor(seconds / 60) % 60;
  return h
    ? `${h}:${two(m)}:${two(seconds % 60)}`
    : `${m}:${two(seconds % 60)}`;
}
// Integer arithmetic throughout. Both languages use a period.
export function formatValue(value, locale) {
  const t = COPY[locale];
  if (value.status !== "valid") {
    const [text, label] = t.status[value.status];
    return { status: value.status, text, unit: "", label };
  }
  const whole = Math.floor(value.raw / 100);
  const cents = two(value.raw % 100);
  let text;
  let unit = "";
  if (value.unit === "centiseconds") {
    text = `${whole < 60 ? whole : clock(whole)}.${cents}`;
    unit = whole < 60 ? "s" : whole < 3600 ? "min" : "h";
  } else if (value.unit === "moves") [text, unit] = [`${value.raw}`, t.moves];
  else if (value.unit === "hundredths_of_a_move")
    [text, unit] = [`${whole}.${cents}`, t.moves];
  else {
    const { solved, attempted, seconds } = value.multi;
    text = `${solved}/${attempted}`;
    unit = `${t.cubes} · ${seconds === null ? t.unknownTime : clock(seconds)}`;
  }
  return { status: "valid", text, unit, label: `${text} ${unit}` };
}

export function present(state, { locale, now, maxAgeMs, eventId = "333" }) {
  const t = COPY[locale];
  if (!t) throw new TypeError("unsupported locale");
  const time = instant(now, "now");
  if (!(maxAgeMs > 0)) throw new TypeError("maxAgeMs must be positive");
  const outage = isOutage(state);
  const snapshot = state.read?.snapshot ?? null;
  const view = {
    contract: CONTRACT,
    evidence: "wca_snapshot",
    official: false,
    locale,
    title: t.title,
    label: { text: t.label, detail: t.labelDetail },
    busy: state.busy,
    stale: false,
    notice: null,
    message: null,
    retry: outage ? { text: state.busy ? t.retrying : t.retry } : null,
    events: [],
    results: [],
    source: null,
    text: t,
  };
  if (!snapshot) {
    const withdrawn = state.read?.snapshotStatus === "withdrawn";
    view.state = withdrawn
      ? "withdrawn"
      : outage
        ? "unavailable"
        : state.read
          ? "empty"
          : "loading";
    view.message = {
      withdrawn: { title: t.withdrawnTitle, text: t.withdrawn },
      unavailable: { title: t.noneTitle, text: t.none },
      empty: { title: t.emptyTitle, text: t.empty },
      loading: { title: t.loading, text: "" },
    }[view.state];
    return view;
  }

  const data = date(snapshot.exportedAt, t);
  // Same rule as SnapshotInfo.StaleAt: age is measured from the export date.
  view.stale = time - Date.parse(snapshot.exportedAt) >= maxAgeMs;
  view.state = outage ? "outage" : view.stale ? "stale" : "current";
  const copy = outage
    ? view.stale
      ? t.outageStale
      : t.outage
    : state.recovered
      ? view.stale
        ? t.recoveredStale
        : t.recovered
      : view.stale
        ? t.stale
        : null;
  if (copy)
    view.notice = {
      tone: outage || view.stale ? "warning" : "info",
      text: copy(data.day),
    };

  const chosen =
    snapshot.events.find((e) => e.id === eventId) ?? snapshot.events[0];
  view.events = snapshot.events.map((e) => ({
    id: e.id,
    name: t.names[e.id] ?? e.name,
    selected: e === chosen,
  }));
  view.results = snapshot.results
    .filter((r) => r.eventId === chosen?.id)
    .map((r) => ({
      // Row IDs are local to one export, so the key includes its date.
      key: `${snapshot.exportedAt}/${r.id}`,
      event: t.names[r.eventId] ?? chosen.name,
      competition: r.competitionId,
      competitor: r.personId,
      round: t.rounds[r.roundTypeId] ?? `${t.round} ${r.roundTypeId}`,
      format: t.formats[r.formatId] ?? `${t.format} ${r.formatId}`,
      place: t.place(r.position),
      best: formatValue(r.best, locale),
      average: formatValue(r.average, locale),
      attempts: r.attempts.map((a) => ({
        number: a.number,
        ...formatValue(a.value, locale),
      })),
    }));
  if (!snapshot.results.length)
    view.message = { title: t.emptyTitle, text: t.empty };
  else if (!view.results.length)
    view.message = {
      title: t.noRowsTitle,
      text: t.noRows(data.day, t.names[chosen.id] ?? chosen.name),
    };
  const checked = state.read.source.lastCheckedAt;
  view.source = {
    name: t.sourceName,
    version: snapshot.formatVersion,
    url: snapshot.sourceUrl,
    dataDate: data,
    updated: date(snapshot.importedAt, t),
    checked: checked && date(checked, t),
  };
  return view;
}

const esc = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const timeTag = (d) => `<time datetime="${esc(d.iso)}">${esc(d.text)}</time>`;
const measure = (v) =>
  v.status === "valid"
    ? `<b>${esc(v.text)}</b> <small>${esc(v.unit)}</small>`
    : v.text === v.label
      ? `<b>${esc(v.text)}</b>`
      : `<b><abbr title="${esc(v.label)}">${esc(v.text)}</abbr></b> <small>${esc(v.label)}</small>`;

export function render(view) {
  const t = view.text;
  const result = (r) => `
<article class="card">
  <p class="where"><strong>${esc(r.competition)}</strong><span>${esc(r.event)} · ${esc(r.round)} · ${esc(r.place)}</span><span>${esc(t.competitor)} ${esc(r.competitor)} · ${esc(r.format)}</span></p>
  <dl class="scores"><div><dt>${esc(t.best)}</dt><dd>${measure(r.best)}</dd></div><div><dt>${esc(t.average)}</dt><dd>${measure(r.average)}</dd></div></dl>
  <h3>${esc(t.attempts)}</h3>
  <ol class="attempts">${r.attempts.map((a) => `<li><span><span class="sr">${esc(t.attempt)} </span>${a.number}</span><span>${measure(a)}</span></li>`).join("")}</ol>
</article>`;
  const s = view.source;
  return `<div class="layout" data-state="${view.state}" aria-busy="${view.busy}">
<div class="main">
<h1 id="title" tabindex="-1">${esc(view.title)}</h1>
<p class="fixture"><strong>${esc(view.label.text)}</strong> ${esc(view.label.detail)}</p>
${view.notice ? `<p class="notice ${view.notice.tone}">${esc(view.notice.text)}</p>` : ""}
${
  view.events.length
    ? `<fieldset class="chips"><legend>${esc(t.events)}</legend>${view.events.map((e) => `<label><input type="radio" name="event" id="event-${esc(e.id)}" value="${esc(e.id)}"${e.selected ? " checked" : ""}><span>${esc(e.name)}</span></label>`).join("")}</fieldset>`
    : ""
}
${view.message ? `<div class="empty"><h2>${esc(view.message.title)}</h2><p>${esc(view.message.text)}</p></div>` : ""}
${view.results.map(result).join("")}
${view.retry ? `<button type="button" id="retry" class="cta" aria-disabled="${view.busy}">${esc(view.retry.text)}</button>` : ""}
</div>
${
  s
    ? `<aside aria-labelledby="source-title"><h2 id="source-title">${esc(t.sourceTitle)}</h2>
<dl><div><dt>${esc(t.source)}</dt><dd>${esc(s.name)} ${esc(s.version)}</dd></div><div><dt>${esc(t.dataDate)}</dt><dd>${timeTag(s.dataDate)}</dd></div><div><dt>${esc(t.updated)}</dt><dd>${timeTag(s.updated)}</dd></div><div><dt>${esc(t.checked)}</dt><dd>${s.checked ? timeTag(s.checked) : esc(t.never)}</dd></div></dl>
<p>${esc(t.separate)}</p><a href="${esc(s.url)}" rel="noreferrer">${esc(t.link)}</a></aside>`
    : ""
}
</div>`;
}
