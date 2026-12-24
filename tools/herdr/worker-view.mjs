import { spawn, execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

const here = fileURLToPath(import.meta.url);

export function caption(label, state) {
  const status = {
    connecting: "Conectando",
    working: "Trabalhando",
    blocked: "🟠 Bloqueado",
    done: "🟢 Concluído",
    idle: "Aguardando",
    error: "🔴 Erro",
    detached: "Desconectado",
  };
  return (
    (Object.hasOwn(status, state) ? status[state] : "Estado desconhecido") +
    " · " +
    label
  );
}

export function showWorker({ app, hc, run, cwd, record, manager }) {
  if (!app) return false;
  const { address, job, provider } = record;
  const spaces = JSON.parse(run(app, ["ls"], 5000)).spaces;
  const local = spaces.filter((s) => !s.machine);
  const key = (p) =>
    process.platform === "win32" ? resolve(p).toLowerCase() : resolve(p);
  const matches = local.filter((s) => s.folder && key(s.folder) === key(cwd));
  const space =
    local.find(
      (s) =>
        manager &&
        s.tabs.some((t) => !t.settled && t.name === "Gerente " + manager),
    ) ??
    matches.find((s) => s.active) ??
    matches[0];
  if (!space) return false;
  const role = job.review ? "Revisão" : "Implementação";
  const label = job.id + " " + role + " · " + provider + " " + address;
  if (
    local.some((s) =>
      s.tabs.some(
        (t) =>
          !t.settled &&
          (t.name?.endsWith(" · " + label) ||
            t.terminals?.some((p) => p.terminal === address)),
      ),
    )
  )
    return true;
  const tab = {
    space: space.id,
    name: caption(label, "connecting"),
    folder: cwd,
    focus: false,
    argv: [process.execPath, here, hc, app, address, record.name, label],
  };
  return Boolean(
    JSON.parse(run(app, ["do", "tab.new", JSON.stringify(tab)], 5000)).tab,
  );
}

// A view owns its attachment and title only. Closing it leaves the worker alive.
function invoke(exe, ...args) {
  return execFileSync(exe, args, {
    encoding: "utf8",
    windowsHide: true,
    timeout: 5000,
    stdio: ["ignore", "pipe", "ignore"],
  });
}

export function attach(
  hc,
  app,
  address,
  name,
  label,
  io = { spawn, invoke, setTimeout, clearTimeout },
) {
  const view = io.spawn(hc, ["attach", address], { stdio: "inherit" });
  let title = caption(label, "connecting");
  let requested;
  let id;
  let timer;
  function rename(next) {
    if (next === title && !requested) return;
    const tabs = JSON.parse(io.invoke(app, "ls"))
      .spaces.filter((s) => !s.machine)
      .flatMap((s) => s.tabs)
      .filter(
        (t) =>
          !t.settled &&
          (!id || t.id === id) &&
          (t.name === title || (requested && t.name === requested)),
      );
    // Retry missing listings, but never take over a manually renamed view.
    if (tabs.length !== 1 || !tabs[0].id) return;
    id = tabs[0].id;
    title = tabs[0].name;
    requested = undefined;
    if (next === title) return;
    requested = next;
    // Read back the actual title on the next tick even if the reply is lost.
    io.invoke(app, "do", "tab.rename", JSON.stringify({ id, name: next }));
  }
  function refresh() {
    let delay = 5000;
    try {
      const target = JSON.parse(io.invoke(hc, "get", address));
      if (target.address !== address || target.name !== name) return;
      const state = target.status?.state;
      if (state === "done" || state === "idle") delay = 20000;
      rename(caption(label, state));
    } catch {
      // A transient window error must never interrupt the attachment.
    }
    timer = io.setTimeout(refresh, delay);
  }
  timer = io.setTimeout(refresh, 1500);
  view.on("error", () => console.error("Cannot attach to " + address));
  view.on("close", (code) => {
    io.clearTimeout(timer);
    try {
      rename(caption(label, "detached"));
    } catch {
      // The window may have closed with the attachment.
    }
    process.exitCode = code ?? 1;
  });
}

if (process.argv[1] && resolve(process.argv[1]) === here)
  attach(...process.argv.slice(2));
