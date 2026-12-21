import { Choice, Picker } from "@repo/ui/choice";
import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Button } from "@repo/ui/button";
import {
  restoreAccess,
  transitionAccess,
  watchAccess,
} from "../../features/training/browser-access.ts";
import type { Access } from "../../features/training/access.ts";
import {
  accountStore,
  openTrainingDatabase,
} from "../../features/training/database.ts";
import type { AccountStore } from "../../features/training/database.ts";
import { verifyOffline } from "../../features/training/offline.ts";
import type { AccountRecords } from "../../features/training/records.ts";
import { generate333 } from "../../features/training/scramble.ts";
import { syncTraining } from "../../features/training/sync.ts";
import type { SyncProgress } from "../../features/training/sync.ts";
import { TrainingScreen } from "../../features/training/training-screen.tsx";
import { trainingCopy } from "../../features/training/copy.ts";
import type { TrainingLocale } from "../../features/training/copy.ts";
import {
  advanceClock,
  enrollFixture,
  fixtureClock,
  fixtureIdentity,
  installation,
  lockFixture,
  memberA,
  memberB,
} from "./identity.ts";
import { createPeer } from "./peer.ts";
import "./harness.css";

const dbPromise = openTrainingDatabase();
const peer = createPeer((member) => (member === memberA ? "a" : "b"));
let failSave = false;
let failScramble = false;
let loseReply = false;
let holdReply = false;
let releaseReply: (() => void) | undefined;

const fixture = {
  failSave() {
    failSave = true;
  },
  failScramble() {
    failScramble = true;
  },
  loseReply() {
    loseReply = true;
  },
  delayReply() {
    holdReply = true;
  },
  replyWaiting() {
    return !!releaseReply;
  },
  releaseReply() {
    releaseReply?.();
  },
  head(member: "A" | "B") {
    return peer.head(member === "A" ? memberA : memberB);
  },
  /** Another device marks the member's latest synced attempt DNF. */
  serverOverride(member: "A" | "B") {
    const id = member === "A" ? memberA : memberB;
    const latest = peer
      .read(id)
      .filter(({ kind }) => kind === "ATTEMPT")
      .at(-1);
    if (!latest) throw new Error("NO_SYNCED_ATTEMPT");
    peer.write(
      id,
      [
        {
          operationId: crypto.randomUUID(),
          kind: "ATTEMPT",
          entityId: latest.entityId,
          action: "UPDATE",
          expectedRevision: latest.revision,
          payload: { incidents: [], override: "DNF" },
        },
      ],
      null,
    );
  },
  advanceClock,
  async records() {
    const db = await dbPromise;
    const access = await restoreAccess(db, fixtureIdentity, fixtureClock);
    return access ? accountStore(db, access, fixtureClock).read() : null;
  },
};

Object.defineProperty(window, "trainingFixture", { value: fixture });

function injectedStore(store: AccountStore): AccountStore {
  return {
    read: store.read,
    update: (write) =>
      store.update((records) => {
        const pending = records.queue.length;
        write(records);
        if (
          failSave &&
          records.queue.length > pending &&
          records.queue.at(-1)?.kind === "ATTEMPT"
        ) {
          failSave = false;
          throw new DOMException(
            "Fixture storage quota reached",
            "QuotaExceededError",
          );
        }
      }),
  };
}

async function synchronize(
  access: Access,
  store: AccountStore,
  signal: AbortSignal,
  onProgress?: (progress: SyncProgress) => void,
) {
  if (!(await fixtureIdentity.verifyOnline(access.member)))
    throw new Error("UNAUTHENTICATED");
  const transport = peer.transport(access.member);
  const write = transport.write;
  transport.write = async (...args) => {
    const committed = await write(...args);
    if (loseReply) {
      loseReply = false;
      throw new Error("UNAVAILABLE");
    }
    if (holdReply) {
      holdReply = false;
      await new Promise<void>((resolve) => {
        releaseReply = resolve;
      });
      releaseReply = undefined;
    }
    return committed;
  };
  return navigator.locks.request(
    "training-sync:" + access.member,
    { signal },
    () => syncTraining(store, transport, signal, true, onProgress),
  );
}

const fixtureGenerate = () => {
  if (!failScramble) return generate333();
  failScramble = false;
  return Promise.reject(new Error("FIXTURE_GENERATOR_FAILURE"));
};

type Open = { access: Access; store: AccountStore; initial: AccountRecords };

function Harness() {
  const [open, setOpen] = useState<Open | null>(null);
  const [offline, setOffline] = useState<"ready" | "failed">();
  const [locale, setLocale] = useState<TrainingLocale>(() =>
    localStorage.getItem("web3-locale") === "en" ? "en" : "pt-BR",
  );
  const [theme, setTheme] = useState(
    () => localStorage.getItem("web3-theme") ?? "system",
  );
  const [error, setError] = useState(false);
  const [ready, setReady] = useState(false);

  async function restore() {
    const db = await dbPromise;
    const access = await restoreAccess(db, fixtureIdentity, fixtureClock);
    if (!access) return;
    const store = injectedStore(accountStore(db, access, fixtureClock));
    setOpen({ access, store, initial: await store.read() });
  }

  useEffect(() => {
    void restore()
      .catch(() => setError(true))
      .finally(() => setReady(true));
  }, []);
  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("web3-locale", locale);
    localStorage.setItem("web3-theme", theme);
  }, [locale, theme]);
  useEffect(() => {
    if (!open) return;
    const signal = AbortSignal.timeout(15_000);
    let dispose: (() => void) | undefined;
    let current = true;
    void dbPromise.then((db) => {
      if (current)
        dispose = watchAccess(db, open.access, fixtureClock, () =>
          setOpen(null),
        );
    });
    setOffline(undefined);
    void verifyOffline(
      "/training-worker.js",
      () => open.store.update(() => {}),
      signal,
    ).then(
      () => {
        if (current) setOffline("ready");
      },
      () => {
        if (current) setOffline("failed");
      },
    );
    return () => {
      current = false;
      dispose?.();
    };
  }, [open]);

  async function choose(member: string | null) {
    setOpen(null);
    setError(false);
    try {
      const db = await dbPromise;
      if (!member) {
        lockFixture();
        await transitionAccess(db, null, installation, fixtureClock());
      } else {
        // End the previous generation before publishing the next fixture grant.
        if (!navigator.onLine) throw new Error("ONLINE_REQUIRED");
        await transitionAccess(db, null, installation, fixtureClock());
        enrollFixture(member);
        await transitionAccess(db, member, installation, fixtureClock());
        await restore();
      }
    } catch {
      setError(true);
    }
  }

  return (
    <>
      {open && (
        <TrainingScreen
          key={open.access.generation}
          initial={open.initial}
          store={open.store}
          offline={offline}
          locale={locale}
          generate={fixtureGenerate}
          clock={fixtureClock}
          onSync={(signal, onProgress) =>
            synchronize(open.access, open.store, signal, onProgress)
          }
        />
      )}
      <aside className="training-harness" data-training-toolbar="">
        <div className="brand-lockup">
          <span className="brand-mark" aria-hidden="true" />
          CubeCore
        </div>
        <p>WEB3 · {locale === "en" ? "Test harness" : "Ambiente de teste"}</p>
        <div className="training-actions">
          <label>
            {locale === "en" ? "Language" : "Idioma"}{" "}
            <Picker
              value={locale}
              onChange={(event) =>
                setLocale(event.target.value as TrainingLocale)
              }
            >
              <option value="pt-BR">Português</option>
              <option value="en">English</option>
            </Picker>
          </label>
          <Choice compact name="theme" label={locale === "en" ? "Theme" : "Tema"}
            value={theme} onChange={setTheme}
            items={[
              { value: "system", label: locale === "en" ? "System" : "Sistema" },
              { value: "light", label: locale === "en" ? "Light" : "Claro" },
              { value: "dark", label: locale === "en" ? "Dark" : "Escuro" },
            ]} />
        </div>
        <div className="training-actions">
          <Button
            disabled={!ready}
            onClick={() => {
              void choose(memberA);
            }}
          >
            {locale === "en" ? "Enroll A" : "Ativar A"}
          </Button>
          <Button
            disabled={!ready}
            onClick={() => {
              void choose(memberB);
            }}
          >
            {locale === "en" ? "Enroll B" : "Ativar B"}
          </Button>
          {open && (
            <Button
              variant="secondary"
              onClick={() => {
                void choose(null);
              }}
            >
              {locale === "en" ? "Lock" : "Bloquear"}
            </Button>
          )}
        </div>
        {error && (
          <p role="alert">
            {locale === "en"
              ? "Online enrollment required."
              : "A ativação exige conexão."}
          </p>
        )}
        {!open && ready && <p role="status">{trainingCopy[locale].locked}</p>}
      </aside>
    </>
  );
}

const root = document.getElementById("root");
if (root) createRoot(root).render(<Harness />);
