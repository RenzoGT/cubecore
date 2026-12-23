"use client";

import { useEffect, useRef, useState } from "react";
import type { ComponentProps } from "react";
import { Button } from "@repo/ui/button";
import { Splash } from "@repo/ui/cube-loader";
import { Brand } from "../../components/brand";
import type { Locale, Theme } from "../../lib/i18n";
import type { Access } from "./access.ts";
import { watchAccess } from "./browser-access.ts";
import { accountStore, openTrainingDatabase } from "./database.ts";
import type { AccountStore } from "./database.ts";
import { verifyOffline } from "./offline.ts";
import {
  graphqlTrainingTransport,
  verifiedTrainingBoundary,
} from "./graphql-transport.ts";
import { syncTraining } from "./sync.ts";
import type { SyncProgress } from "./sync.ts";
import { trainingWritesEnabled } from "./training-release.ts";
import { addSession } from "./records.ts";
import type { AccountRecords } from "./records.ts";
import {
  enrollTraining,
  logoutTraining,
  trainingSession,
} from "./training-session.ts";
import { TrainingScreen } from "./training-screen.tsx";
import {
  LocalDrafts,
  useLocalView,
} from "../social/integration/local-drafts.tsx";
import "./training.css";

export type TrainingPreferences = { locale: Locale; theme: Theme };

type Ready = {
  db: IDBDatabase;
  access: Access;
  store: AccountStore;
  initial: AccountRecords;
  onSync?: (
    signal: AbortSignal,
    onProgress?: (progress: SyncProgress) => void,
  ) => Promise<AccountRecords>;
};
type State =
  | { kind: "loading" | "locked" | "failed" }
  | { kind: "ready"; data: Ready };

/** Mount the Timer on the saved records, not on a copy read earlier. */
function SavedTimer({
  reread,
  ...props
}: ComponentProps<typeof TrainingScreen> & { reread: boolean }) {
  const { store } = props;
  const [initial, setInitial] = useState(reread ? null : props.initial);
  useEffect(() => {
    if (initial) return;
    let mounted = true;
    store.read().then(
      (records) => {
        if (mounted) setInitial(records);
      },
      // Access locked or storage failed; the next verified store retries.
      () => {},
    );
    return () => {
      mounted = false;
    };
  }, [initial, store]);
  return initial && <TrainingScreen {...props} initial={initial} />;
}

export function TrainingApp({ locale, theme }: TrainingPreferences) {
  const [state, setState] = useState<State>({ kind: "loading" });
  const [offline, setOffline] = useState<"ready" | "failed">();
  const [working, setWorking] = useState(false);
  const [logoutFailed, setLogoutFailed] = useState(false);
  const db = useRef<IDBDatabase | null>(null);
  const refresh = useRef<() => Promise<void>>(async () => {});
  const ready = state.kind === "ready" ? state.data : null;
  const local = useLocalView();
  // After a draft view the Timer remounts and starts from what is saved now.
  const [reread, setReread] = useState(false);
  if (local.view && !reread) setReread(true);
  const message =
    locale === "pt-BR"
      ? {
          loading: "Verificando acesso…",
          locked: "Treino bloqueado",
          signIn: "Entrar",
          failed: "Não foi possível verificar o acesso",
          retry: "Tentar novamente",
          enroll: "Ativar treino offline",
          logout: "Sair",
          logoutFailed:
            "A saída do treino foi registrada neste dispositivo. A sessão será encerrada quando a conexão voltar.",
          home: "Início",
          share: "Compartilhar",
          drafts: "Rascunhos",
        }
      : {
          loading: "Checking access…",
          locked: "Training locked",
          signIn: "Sign in",
          failed: "Could not verify access",
          retry: "Try again",
          enroll: "Enable offline training",
          logout: "Sign out",
          logoutFailed:
            "Training is locked on this device. Sign-out will finish when the connection returns.",
          home: "Home",
          share: "Share",
          drafts: "Drafts",
        };

  useEffect(() => {
    const lifetime = new AbortController();
    const { signal } = lifetime;
    const database = openTrainingDatabase();
    let watching = () => {};
    let inFlight: Promise<void> | undefined;
    let epoch = 0;
    const run = () => {
      if (inFlight) return inFlight;
      const started = epoch;
      const isCurrent = () => !signal.aborted && started === epoch;
      inFlight = (async () => {
        try {
          const current = await database;
          signal.throwIfAborted();
          db.current = current;
          const access = await trainingSession(current, signal);
          if (!isCurrent()) return;
          watching();
          if (!access) {
            setState({ kind: "locked" });
            return;
          }
          const store = accountStore(current, access);
          let initial = await store.read();
          if (!Object.keys(initial.base).length && !initial.queue.length) {
            initial = await store.update((records) => {
              if (Object.keys(records.base).length || records.queue.length)
                return;
              addSession(records, crypto.randomUUID(), crypto.randomUUID(), {
                createdAt: new Date().toISOString(),
                event: "333",
                mode: "REGULAR",
                name: locale === "pt-BR" ? "Padrão" : "Default",
              });
            });
          }
          if (!isCurrent()) return;
          watching = watchAccess(current, access, Date.now, () => {
            epoch++;
            setOffline(undefined);
            setState({ kind: "locked" });
          });
          const transport =
            access.mode === "ONLINE"
              ? graphqlTrainingTransport(
                  verifiedTrainingBoundary(current, access),
                  trainingWritesEnabled,
                )
              : undefined;
          const onSync = transport
            ? (
                signal: AbortSignal,
                onProgress?: (progress: SyncProgress) => void,
              ) =>
                syncTraining(
                  store,
                  transport,
                  signal,
                  trainingWritesEnabled,
                  onProgress,
                )
            : undefined;
          setState({
            kind: "ready",
            data: { db: current, access, store, initial, onSync },
          });
        } catch {
          if (isCurrent()) {
            watching();
            setState({ kind: "failed" });
          }
        }
      })().finally(() => {
        inFlight = undefined;
      });
      return inFlight;
    };
    refresh.current = run;
    void run();
    const clock = setInterval(run, 60_000);
    window.addEventListener("online", run, { signal });
    window.addEventListener("offline", run, { signal });
    window.addEventListener("pageshow", run, { signal });
    document.addEventListener(
      "visibilitychange",
      () => {
        if (!document.hidden) void run();
      },
      { signal },
    );
    return () => {
      lifetime.abort();
      watching();
      clearInterval(clock);
      db.current = null;
      void database.then(
        (current) => current.close(),
        () => {},
      );
    };
  }, [locale]);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(
        "cubecore-offline-preferences",
        JSON.stringify({ locale, theme }),
      );
    } catch {
      // The offline shell can use defaults when preference storage is unavailable.
    }
  }, [locale, theme, ready]);

  const grantReady =
    ready?.access.mode === "LOCAL_ONLY" || !!ready?.access.grantUntil;
  const grantStore = ready?.store;
  useEffect(() => {
    if (!grantReady || !grantStore) return;
    const controller = new AbortController();
    const timeout = setTimeout(
      () => controller.abort("OFFLINE_TIMEOUT"),
      12_000,
    );
    void verifyOffline(
      "/training-worker.js",
      () => grantStore.update(() => {}),
      controller.signal,
    )
      .then(
        () => {
          if (!controller.signal.aborted) setOffline("ready");
        },
        () => {
          if (
            controller.signal.reason === undefined ||
            controller.signal.reason === "OFFLINE_TIMEOUT"
          )
            setOffline("failed");
        },
      )
      .finally(() => clearTimeout(timeout));
    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [grantReady, grantStore]);

  async function enroll() {
    if (!db.current || !ready || working) return;
    setWorking(true);
    try {
      await enrollTraining(db.current, ready.access);
      await refresh.current();
    } catch {
      setOffline("failed");
    } finally {
      setWorking(false);
    }
  }

  async function logout() {
    if (!db.current || working) return;
    setWorking(true);
    setOffline(undefined);
    setState({ kind: "locked" });
    try {
      await logoutTraining(db.current);
      window.location.replace("/login");
    } catch {
      setLogoutFailed(true);
    } finally {
      setWorking(false);
    }
  }

  return (
    <>
      {/* Splash for a slow start: nothing before 400 ms; the cube lands in the header mark. */}
      <Splash
        ready={state.kind !== "loading"}
        target={() =>
          document.querySelector("[data-training-toolbar] .brand-mark")
        }
      />
      {!(ready && local.view) && (
        <header className="entry-header" data-training-toolbar="">
          <Brand />
          {ready && (
            <div className="training-actions">
              {/* Offline, the social Home cannot open; private drafts can. */}
              {ready.access.mode === "ONLINE" ? (
                // A plain link: this component also runs in the offline shell.
                <a className="training-home-link" href={"/feed"}>
                  {message.home}
                </a>
              ) : (
                <Button
                  variant="quiet"
                  onClick={() => local.open({ kind: "drafts" })}
                >
                  {message.drafts}
                </Button>
              )}
              {ready.access.mode === "ONLINE" && offline !== "ready" && (
                <Button variant="secondary" disabled={working} onClick={enroll}>
                  {message.enroll}
                </Button>
              )}
              <Button variant="quiet" disabled={working} onClick={logout}>
                {message.logout}
              </Button>
            </div>
          )}
        </header>
      )}
      {ready && local.view ? (
        <LocalDrafts
          key={ready.access.member + ":" + ready.access.generation}
          view={local.view}
          db={ready.db}
          access={ready.access}
          locale={locale}
          onOpen={local.open}
          onBack={local.back}
        />
      ) : ready ? (
        <SavedTimer
          key={ready.access.generation}
          reread={reread}
          locale={locale}
          store={ready.store}
          initial={ready.initial}
          offline={offline}
          onSync={ready.onSync}
          syncReadOnly={!trainingWritesEnabled}
          share={{
            label: message.share,
            // WEB4-INT: a private draft bound to the saved attempt. The
            // composer requires sync and an explicit preview before
            // publishing. Offline it opens here, inside the cached Timer.
            open: (attemptId) => {
              if (ready.access.mode === "ONLINE" && navigator.onLine)
                window.location.assign(
                  "/compose/attempt/" + encodeURIComponent(attemptId),
                );
              else local.open({ kind: "attempt", id: attemptId });
            },
          }}
        />
      ) : (
        <main className="entry-main">
          <p role="status">
            {logoutFailed
              ? message.logoutFailed
              : message[state.kind === "ready" ? "loading" : state.kind]}
          </p>
          {state.kind !== "loading" && (
            <div className="training-actions">
              <Button onClick={() => void refresh.current()}>
                {message.retry}
              </Button>
              {!logoutFailed && (
                <a href={"/login?returnTo=/training"}>{message.signIn}</a>
              )}
            </div>
          )}
        </main>
      )}
    </>
  );
}
