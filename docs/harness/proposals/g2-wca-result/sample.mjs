// Builds sample.html from the contract, the fixture and the canonical mark.
//   node docs/harness/proposals/g2-wca-result/sample.mjs --write
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { CONTRACT, initialState, present, reduce, render } from "./contract.mjs";

const here = (path) => new URL(path, import.meta.url);
const text = (path) =>
  readFileSync(here(path), "utf8").replaceAll("\r\n", "\n");
export const fixtures = JSON.parse(text("./fixtures.json"));

// Color roles from docs/design/studio/frontend.md.
export const themes = {
  light: {
    page: "#FFFFFF", ink: "#102436", raised: "#F1F5F7", muted: "#536574",
    line: "#E0E7EB", primary: "#102436", label: "#FFFFFF", link: "#00699D",
    tint: "#E5F3FB", gold: "#FFF2CD", medal: "#805000",
  },
  dark: {
    page: "#0B121C", ink: "#F6F9FB", raised: "#172634", muted: "#A3B3C2",
    line: "#273847", primary: "#FFBE17", label: "#0B121C", link: "#82D1FD",
    tint: "#163953", gold: "#372C18", medal: "#FFD570",
  },
};
const vars = (theme) =>
  Object.entries(themes[theme]).map(([k, v]) => `--${k}:${v}`).join(";") +
  `;color-scheme:${theme}`;

// The importer fixture has rows for every event. One scenario adds an event
// without rows, outside the snapshot that is checked against the importer.
export function snapshotFor({ extraEvent }) {
  const { snapshot } = fixtures;
  return extraEvent
    ? { ...snapshot, events: [...snapshot.events, extraEvent] }
    : snapshot;
}

// Synthetic peer. A repeated import keeps the original dates, as in #90.
export function apply(state, step, snapshot, now) {
  let next = reduce(state, { type: "started" });
  if (step === "pending") return next;
  const request = next.request;
  if (step === "failure") return reduce(next, { type: "failed", request });
  const prior = state.read?.snapshot ?? null;
  const at = request === 1 ? snapshot.importedAt : now;
  const read = {
    contract: "g2-wca-result-1",
    source: { status: "available", lastCheckedAt: at },
    snapshotStatus: "active",
    snapshot: prior ?? { ...snapshot, importedAt: at },
  };
  if (step === "source_down")
    read.source = { ...state.read.source, status: "unavailable" };
  if (step === "source_down_absent" || step === "source_down_withdrawn")
    read.source = { status: "unavailable", lastCheckedAt: null };
  if (step === "empty" || step === "source_down_absent")
    Object.assign(read, { snapshotStatus: "absent", snapshot: null });
  if (step === "withdrawn" || step === "source_down_withdrawn")
    Object.assign(read, { snapshotStatus: "withdrawn", snapshot: null });
  return reduce(next, { type: "succeeded", request, read });
}

export const play = (scenario) =>
  scenario.steps.reduce(
    (state, step) => apply(state, step, snapshotFor(scenario), scenario.now),
    initialState(),
  );
export const options = (scenario, locale, eventId = scenario.eventId) => ({
  locale,
  eventId,
  now: scenario.now,
  maxAgeMs: fixtures.maxAgeDays * 86_400_000,
});

const css = `
:root{${vars("light")}}
@media (prefers-color-scheme:dark){:root:not([data-theme=light]){${vars("dark")}}}
:root[data-theme=dark]{${vars("dark")}}
*{box-sizing:border-box}
body{margin:0;background:var(--page);color:var(--ink);font:.9375rem/1.5 Inter,Arial,sans-serif;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
p,h1,h2,h3,dl,dd,ol,fieldset{margin:0;padding:0;border:0}
h1{font-size:1.875rem;line-height:1.15;letter-spacing:-.04em}
h2{font-size:1.125rem;letter-spacing:-.03em}
h3{font-size:.8125rem;color:var(--muted);font-weight:600;margin-top:16px}
small{font-size:.8125rem;color:var(--muted)}
a{color:var(--link);display:inline-flex;align-items:center;min-height:44px}
abbr{text-decoration:none}
:focus-visible{outline:3px solid var(--link);outline-offset:2px}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.review{background:var(--raised);border-bottom:1px solid var(--line);padding:8px clamp(16px,5vw,24px)}
.review summary{min-height:44px;display:flex;align-items:center;font-weight:600;cursor:pointer}
.review fieldset{margin-bottom:12px}
.brand{display:flex;align-items:center;gap:6px;font-weight:700;font-size:1.4375rem;letter-spacing:-.05em}
.brand svg{width:34px;height:34px}
header,#root{max-width:600px;margin:auto;padding:16px clamp(16px,5vw,24px) 0}
#root{padding-bottom:40px}
.main{display:grid;gap:16px;min-width:0}
.fixture,.notice{border-radius:14px;padding:12px 14px}
.fixture{background:var(--tint);color:var(--ink)}
.fixture strong{display:block;color:var(--link)}
.notice{background:var(--raised)}
.notice.warning{background:var(--gold);color:var(--medal)}
legend{font-size:.8125rem;color:var(--muted);padding:0;margin-bottom:6px}
.chips{min-width:0}
.chips label{display:inline-flex;position:relative;margin:0 8px 8px 0;max-width:100%}
.chips input{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:pointer}
.chips span{min-height:44px;display:flex;align-items:center;padding:8px 16px;border-radius:22px;background:var(--raised);border:1px solid var(--muted);font-weight:600}
.chips input:checked+span{background:var(--primary);border-color:var(--primary);color:var(--label)}
.chips input:checked+span:before{content:"✓";margin-right:6px}
.chips input:focus-visible+span{outline:3px solid var(--link);outline-offset:2px}
.card{background:var(--raised);border-radius:20px;padding:16px}
.where{display:grid;gap:2px}
.where span{font-size:.8125rem;color:var(--muted)}
.scores{display:flex;flex-wrap:wrap;gap:12px 32px;margin-top:14px}
dt{font-size:.8125rem;color:var(--muted)}
.scores b{font-size:1.375rem;letter-spacing:-.03em}
.attempts{list-style:none;margin-top:4px}
.attempts li{display:flex;justify-content:space-between;gap:16px;padding:7px 0;border-top:1px solid var(--line)}
.attempts li>span:first-child{color:var(--muted)}
.attempts li>span:last-child{text-align:right}
.empty{padding:32px 0;text-align:center}
.cta{min-height:52px;width:100%;border:0;border-radius:15px;background:var(--primary);color:var(--label);font:inherit;font-weight:650;cursor:pointer}
.cta[aria-disabled=true]{cursor:progress}
aside{margin-top:28px;border-top:1px solid var(--line);padding-top:20px}
aside dl{display:grid;gap:12px;margin:12px 0}
aside p{color:var(--muted);font-size:.8125rem}
@media (min-width:960px){
header,#root{max-width:952px}
.layout:has(aside){display:grid;grid-template-columns:minmax(0,600px) 256px;gap:48px;align-items:start}
.layout:not(:has(aside)) .main{max-width:600px;margin:auto}
aside{margin:0;border:0;padding:0}
}`;

// Runs in the page only. Everything it calls is embedded beside it.
function page() {
  const root = document.getElementById("root");
  const live = document.getElementById("live");
  let scenario, state, retries, timer;
  let locale = "en";
  let eventId = "333";
  const draw = () => {
    const focused = root.contains(document.activeElement)
      ? document.activeElement.id
      : null;
    const view = present(state, {
      locale,
      eventId,
      now: scenario.now,
      maxAgeMs: fixtures.maxAgeDays * 86_400_000,
    });
    document.documentElement.lang = locale;
    document.title = `${view.title} · ${view.label.text}`;
    root.innerHTML = render(view);
    if (focused !== null)
      (document.getElementById(focused) ?? document.getElementById("title")).focus();
    const said =
      (state.busy && view.retry?.text) ||
      view.notice?.text ||
      (view.message ? `${view.message.title}. ${view.message.text}` : "");
    if (live.textContent !== said) live.textContent = said;
  };
  const open = (id) => {
    clearTimeout(timer);
    scenario = fixtures.scenarios.find((s) => s.id === id);
    retries = [...scenario.retry];
    eventId = scenario.eventId ?? "333";
    state = initialState();
    for (const step of scenario.steps)
      state = apply(state, step, snapshotFor(scenario), scenario.now);
    draw();
  };
  root.addEventListener("click", (e) => {
    if (!e.target.closest("#retry") || state.busy) return;
    const before = state;
    const step = retries.shift() ?? "failure";
    state = apply(before, "pending");
    draw();
    timer = setTimeout(() => {
      state = apply(before, step, snapshotFor(scenario), scenario.now);
      draw();
    }, 900);
  });
  root.addEventListener("change", (e) => {
    if (e.target.name !== "event") return;
    eventId = e.target.value;
    draw();
  });
  document.querySelector(".review").addEventListener("change", (e) => {
    const { name, value } = e.target;
    if (name === "scenario") return open(value);
    if (name === "theme") document.documentElement.dataset.theme = value;
    if (name === "locale") locale = value;
    draw();
  });
  document.querySelector(".review").open = innerWidth >= 960;
  open(document.querySelector("[name=scenario]:checked").value);
}

const choice = (name, legend, items) =>
  `<fieldset class="chips"><legend>${legend}</legend>${items
    .map(
      ([value, label], i) =>
        `<label><input type="radio" name="${name}" value="${value}"${i ? "" : " checked"} autocomplete="off"><span>${label}</span></label>`,
    )
    .join("")}</fieldset>`;

export function buildSample() {
  const mark = text("../../../design/three-faces.svg")
    .trim()
    .replace(/ role="img" aria-labelledby="title"/, ' aria-hidden="true"')
    .replace(/\s*<title[^>]*>.*?<\/title>/, "");
  const first = fixtures.scenarios[0];
  const contract = text("./contract.mjs").replaceAll(/^export /gm, "");
  const data = JSON.stringify(fixtures).replaceAll("<", "\\u003c");
  const html = `<!doctype html>
<html lang="en" data-theme="system">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>WCA results · Example data</title>
<!-- Generated by sample.mjs for ${CONTRACT}. Do not edit by hand. -->
<style>${css}</style>
</head>
<body>
<details class="review" lang="en" open><summary>Review controls, not part of the product</summary>
${choice("scenario", "Scenario", fixtures.scenarios.map((s) => [s.id, s.name]))}
${choice("locale", "Language", [["en", "English"], ["pt-BR", "Português"]])}
${choice("theme", "Theme", [["system", "System"], ["light", "Light"], ["dark", "Dark"]])}
</details>
<header><div class="brand">${mark}CubeCore</div></header>
<p id="live" class="sr" role="status"></p>
<main id="root">${render(present(play(first), options(first, "en")))}</main>
<script type="module">
${contract}
const fixtures = ${data};
${snapshotFor}
${apply}
(${page})();
</script>
</body>
</html>
`;
  // Function source text keeps the checkout's CRLF, so normalize the result.
  return html.replaceAll("\r\n", "\n");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv[2] !== "--write") throw new Error("usage: sample.mjs --write");
  writeFileSync(here("./sample.html"), buildSample());
}
