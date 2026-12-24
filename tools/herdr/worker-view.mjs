import { spawn, execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

const here = fileURLToPath(import.meta.url);

export function caption(label, state) {
  const status = {
    working: "Trabalhando",
    blocked: "🟠 Bloqueado",
    done: "🟢 Concluído",
    idle: "Aguardando",
  };
  return (status[state] ?? "Conectando") + " · " + label;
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
    name: caption(label),
    folder: cwd,
    focus: false,
    argv: [process.execPath, here, hc, app, address, record.name, label],
  };
  return Boolean(
    JSON.parse(run(app, ["do", "tab.new", JSON.stringify(tab)], 5000)).tab,
  );
}

// A view owns its attachment and title only. Closing it leaves the worker alive.
function attach(hc, app, address, name, label) {
  const read = (exe, ...args) =>
    JSON.parse(
      execFileSync(exe, args, {
        encoding: "utf8",
        windowsHide: true,
        timeout: 5000,
        stdio: ["ignore", "pipe", "ignore"],
      }),
    );
  const view = spawn(hc, ["attach", address], { stdio: "inherit" });
  let title = caption(label);
  let id;
  let timer;
  function refresh() {
    let delay = 5000;
    try {
      const target = read(hc, "get", address);
      if (target.address !== address || target.name !== name) return;
      const state = target.status?.state;
      if (state === "done" || state === "idle") delay = 20000;
      const next = caption(label, state);
      if (next !== title) {
        const tabs = read(app, "ls")
          .spaces.filter((s) => !s.machine)
          .flatMap((s) => s.tabs)
          .filter(
            (t) => !t.settled && t.name === title && (!id || t.id === id),
          );
        if (tabs.length === 1 && tabs[0].id) {
          id = tabs[0].id;
          read(app, "do", "tab.rename", JSON.stringify({ id, name: next }));
          title = next;
        } else if (id) return; // Respect manual renames and closed views.
      }
    } catch {
      // A transient window error must never interrupt the attachment.
    }
    timer = setTimeout(refresh, delay);
  }
  timer = setTimeout(refresh, 1500);
  view.on("error", () => console.error("Cannot attach to " + address));
  view.on("close", (code) => {
    clearTimeout(timer);
    process.exitCode = code ?? 1;
  });
}

if (process.argv[1] && resolve(process.argv[1]) === here)
  attach(...process.argv.slice(2));
