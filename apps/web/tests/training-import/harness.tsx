import { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import "@repo/ui/styles.css";
import "./harness.css";
import {
  ImportScreen,
  createImportController,
  createWorkerParser,
} from "../../features/training-import/index.ts";
import type { ImportController } from "../../features/training-import/index.ts";
import { createMemoryLedger } from "../../features/training-import/memory-ledger.ts";

const params = new URLSearchParams(location.search);
const locale = params.get("lang") === "en" ? "en" : "pt-BR";
const theme = params.get("theme");
document.documentElement.lang = locale;
if (theme === "light" || theme === "dark")
  document.documentElement.dataset.theme = theme;

const pt = locale === "pt-BR";
const memory = createMemoryLedger();
const parser = createWorkerParser(
  () => new Worker("/parse-worker.js", { type: "module" }),
);
const samples = [
  ["cstimer", "cstimer-synthetic.txt"],
  ["cstimer", "cstimer-newer-backup.txt"],
  ["cstimer", "cstimer-mixed.txt"],
  ["cstimer", "cstimer-reused-slot.txt"],
  ["csv", "times-pt.csv"],
  ["cstimer", "broken.txt"],
] as const;

declare global {
  interface Window {
    importFixture: {
      memory: typeof memory;
      controller: ImportController;
      signIn: (owner: string | null) => void;
    };
  }
}

function Preview() {
  const [owner, setOwner] = useState<string | null>("A");
  const [login, setLogin] = useState(0);
  const [, refresh] = useState(0);
  const controller = useMemo(() => {
    void login;
    return owner
      ? createImportController({ parser, ledger: memory.signIn(owner) })
      : null;
  }, [owner, login]);

  const signIn = (next: string | null) => {
    memory.signOut();
    controller?.dispose();
    setOwner(next);
    setLogin((value) => value + 1);
  };
  useEffect(
    () => controller?.subscribe(() => refresh((value) => value + 1)),
    [controller],
  );
  if (controller) window.importFixture = { memory, controller, signIn };

  const link = (patch: Record<string, string>) =>
    "?" + new URLSearchParams({ ...Object.fromEntries(params), ...patch });
  const fault = (name: "failWrite" | "loseReply", label: string) => (
    <label>
      <input
        type="checkbox"
        defaultChecked={memory.faults[name]}
        onChange={({ target }) => (memory.faults[name] = target.checked)}
      />
      {label}
    </label>
  );

  return (
    <>
      <p className="fx-banner">
        {pt
          ? "PRÉVIA · dados fictícios, só na memória desta página"
          : "PREVIEW · synthetic data, held in this page only"}
      </p>
      <main>
        {controller ? (
          <ImportScreen key={login} controller={controller} locale={locale} />
        ) : (
          <p className="fx-out">{pt ? "Sessão encerrada." : "Signed out."}</p>
        )}
      </main>
      <details className="fx-tools">
        <summary>{pt ? "Controles da prévia" : "Preview controls"}</summary>
        <div>
          <strong>{pt ? "Arquivos sintéticos" : "Synthetic files"}</strong>
          {samples.map(([format, name]) => (
            <span key={name}>
              <button
                type="button"
                disabled={!controller}
                onClick={async () => {
                  const blob = await (await fetch(`/fixtures/${name}`)).blob();
                  controller?.cancel();
                  controller?.chooseFormat(format);
                  await controller?.open(new File([blob], name));
                  scrollTo({ top: 0 });
                }}
              >
                {pt ? "Abrir" : "Open"} {name}
              </button>{" "}
              <a href={`/fixtures/${name}`} download={name}>
                {pt ? "baixar" : "download"}
              </a>
            </span>
          ))}
          <strong>
            {pt ? "Conta" : "Account"}: {owner ?? "—"}
          </strong>
          {["A", "B"].map((name) => (
            <button key={name} type="button" onClick={() => signIn(name)}>
              {pt ? "Entrar como" : "Sign in as"} {name} (
              {memory.stored(name).length})
            </button>
          ))}
          <button type="button" onClick={() => signIn(null)}>
            {pt ? "Sair" : "Sign out"}
          </button>
          <strong>{pt ? "Falhas simuladas" : "Simulated failures"}</strong>
          {fault("failWrite", pt ? "Falhar ao salvar" : "Fail to save")}
          {fault(
            "loseReply",
            pt ? "Salvar e perder a resposta" : "Save, then lose the reply",
          )}
          <strong>{pt ? "Aparência" : "Appearance"}</strong>
          <a href={link({ theme: "light" })}>{pt ? "Claro" : "Light"}</a>
          <a href={link({ theme: "dark" })}>{pt ? "Escuro" : "Dark"}</a>
          <a href={link({ lang: pt ? "en" : "pt-BR" })}>
            {pt ? "English" : "Português"}
          </a>
        </div>
      </details>
    </>
  );
}

createRoot(document.getElementById("app")!).render(<Preview />);
