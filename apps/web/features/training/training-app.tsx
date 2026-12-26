"use client";

import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Button } from "@repo/ui/button";
import { Splash } from "@repo/ui/cube-loader";
import { Brand } from "../../components/brand";
import { SettingsPanel } from "../../components/settings-panel";
import {
  rememberPreferences,
  usePreferences,
} from "../../lib/device-preferences";
import type { Preferences } from "../../lib/i18n";
import type { Access } from "./access.ts";
import { watchAccess } from "./browser-access.ts";
import {
  closureConfirmed,
  closureLimitMs,
  deadlineIn,
  currentVisit,
  openView,
} from "../web2/open-views.ts";
import type { OpenView } from "../web2/open-views.ts";
import {
  accountStore,
  checkGate,
  openTrainingDatabase,
  readGate,
  withGateWriteFence,
} from "./database.ts";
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
  logoutAcknowledged,
  logoutTraining,
  trainingSession,
} from "./training-session.ts";
import { SavedTimer } from "./saved-timer.tsx";
import {
  HeldDrafts,
  LocalDrafts,
  useLocalView,
} from "../social/integration/local-drafts.tsx";
import { UnsupportedBrowser } from "../social/integration/unsupported-browser.tsx";
import "./training.css";

type Ready = {
  db: IDBDatabase;
  access: Access;
  /** The server named this member since the connection last changed. */
  confirmed: boolean;
  store: AccountStore;
  initial: AccountRecords;
  onSync?: (
    signal: AbortSignal,
    onProgress?: (progress: SyncProgress) => void,
  ) => Promise<AccountRecords>;
};
type State =
  | {
      kind:
        | "loading"
        | "closing"
        | "locked"
        | "failed"
        | "tabs"
        | "unsupported";
    }
  | { kind: "ready"; data: Ready };

export function TrainingApp({
  savePreferences,
  ...initial
}: Preferences & {
  /** Stores a choice in the preference cookies. The offline shell has none. */
  savePreferences?: (data: FormData) => Promise<void>;
}) {
  const [preferences, changePreferences] = usePreferences(
    initial,
    savePreferences,
  );
  const { locale, theme } = preferences;
  const [state, setState] = useState<State>({ kind: "loading" });
  const [offline, setOffline] = useState<"ready" | "failed">();
  const [working, setWorking] = useState(false);
  // "pending": locked here, the server is told later. "unsaved": still open.
  const [logoutIssue, setLogoutIssue] = useState<"pending" | "unsaved">();
  // After a sign-out, whether the other tabs confirmed that they closed.
  const [otherTabs, setOtherTabs] = useState<"asking" | "open">();
  const asking = useRef<symbol>(undefined);
  const leaving = useRef(false);
  const recordsOpen = useRef(false);
  const db = useRef<IDBDatabase | null>(null);
  // Only names the first session. Changing language must not reopen the store.
  const sessionLocale = useRef(locale);
  useEffect(() => {
    sessionLocale.current = locale;
  }, [locale]);
  const refresh = useRef<() => Promise<void>>(async () => {});
  const lock = useRef(() => {});
  const ready = state.kind === "ready" ? state.data : null;
  const local = useLocalView();
  // After a draft view the Timer remounts and starts from what is saved now.
  const [reread, setReread] = useState(false);
  if (local.view && !reread) setReread(true);
  const message =
    locale === "pt-BR"
      ? {
          loading: "Verificando acesso…",
          closing: "Saindo…",
          locked: "Treino bloqueado",
          signIn: "Entrar",
          failed: "Não foi possível verificar o acesso",
          tabs: "Outra aba do CubeCore não confirmou que fechou a conta anterior. Feche ou recarregue as outras abas do CubeCore. Depois disso, o treino abre sozinho.",
          askingTabs: "Fechando suas outras abas do CubeCore…",
          openTabs:
            "Outra aba do CubeCore não confirmou que fechou e ainda pode mostrar seus dados. Feche essa aba antes de deixar este dispositivo.",
          retry: "Tentar novamente",
          enroll: "Ativar treino offline",
          logout: "Sair",
          logoutFailed:
            "A saída do treino foi registrada neste dispositivo. A sessão será encerrada quando a conexão voltar.",
          logoutUnsaved:
            "Não foi possível sair neste dispositivo. Seu treino continua disponível aqui. Tente de novo.",
          home: "Início",
          share: "Compartilhar",
          drafts: "Rascunhos",
        }
      : {
          loading: "Checking access…",
          closing: "Signing out…",
          locked: "Training locked",
          signIn: "Sign in",
          failed: "Could not verify access",
          tabs: "Another CubeCore tab has not confirmed that it closed the previous account. Close or reload your other CubeCore tabs. Training opens by itself after that.",
          askingTabs: "Closing your other CubeCore tabs…",
          openTabs:
            "Another CubeCore tab has not confirmed that it closed and may still show your data. Close that tab before you leave this device.",
          retry: "Try again",
          enroll: "Enable offline training",
          logout: "Sign out",
          logoutFailed:
            "Training is locked on this device. Sign-out will finish when the connection returns.",
          logoutUnsaved:
            "Could not sign out on this device. Your training is still available here. Try again.",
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
    let view: OpenView | null = null;
    // The access that the records in the document belong to.
    let shown: Access;
    // The visit in which the access to those records was last checked.
    let confirmed = -1;
    let connection = 0;
    // The records leave the document before this tab gives up its claim.
    const close = (
      kind: "loading" | "locked" | "failed" | "tabs" | "unsupported",
      ended = kind === "locked",
    ) => {
      watching();
      watching = () => {};
      flushSync(() => setState({ kind }));
      recordsOpen.current = false;
      view?.release(ended);
      view = null;
    };
    // Also ends a check in progress. Its answer is about the earlier account.
    lock.current = () => {
      epoch++;
      setOffline(undefined);
      close("locked");
    };
    const run = () => {
      if (inFlight) return inFlight;
      // A sign-out has hidden the records. Its result decides what opens next.
      if (leaving.current) return Promise.resolve();
      const started = epoch;
      const connected = connection;
      const visit = currentVisit();
      const isCurrent = () => !signal.aborted && started === epoch;
      inFlight = (async () => {
        try {
          const current = await database;
          signal.throwIfAborted();
          db.current = current;
          const access = await trainingSession(current, signal).finally(
            async () => {
              // It finishes a stored sign-out first, and may fail after that.
              if (await logoutAcknowledged(current).catch(() => false))
                setLogoutIssue((issue) =>
                  issue === "pending" ? undefined : issue,
                );
            },
          );
          if (!isCurrent()) return;
          if (!access) {
            close("locked");
            return;
          }
          watching();
          if (view && view.member !== access.member) close("loading", true);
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
                name: sessionLocale.current === "pt-BR" ? "Padrão" : "Default",
              });
            });
          }
          if (!isCurrent()) return;
          watching = watchAccess(current, access, Date.now, lock.current);
          shown = access;
          if (!view) {
            const opened = await openView(access.member, signal, async () => {
              if (recordsOpen.current && confirmed !== currentVisit())
                throw new Error("UNCONFIRMED");
              await checkGate(current, shown, Date.now);
            });
            if (!isCurrent()) {
              opened.release();
              return;
            }
            view = opened;
          }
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
          // The gate is checked and cannot close until the records are in the
          // document, where a sign-in elsewhere waits for the claim above.
          await withGateWriteFence(current, access, Date.now, async () => {
            // Asked before the tab left or returned. The next check decides.
            if (!isCurrent() || leaving.current || visit !== currentVisit())
              return;
            recordsOpen.current = true;
            confirmed = visit;
            flushSync(() => {
              setLogoutIssue(undefined);
              asking.current = undefined;
              setOtherTabs(undefined);
              setState({
                kind: "ready",
                data: {
                  db: current,
                  access,
                  confirmed:
                    access.mode === "ONLINE" && connected === connection,
                  store,
                  initial,
                  onSync,
                },
              });
            });
          });
        } catch (error) {
          if (!isCurrent() || leaving.current) return;
          const code = error instanceof Error ? error.message : "";
          const tabs = code === "VIEWS_OPEN";
          close(
            tabs
              ? "tabs"
              : code === "COVER_UNSUPPORTED"
                ? "unsupported"
                : "failed",
          );
          // Another tab usually closes soon after it was asked.
          if (tabs) setTimeout(() => !signal.aborted && void run(), 4000);
        }
      })().finally(() => {
        inFlight = undefined;
        // The answer belongs to an earlier connection or visit. Ask again.
        const returned = visit !== currentVisit() && !document.hidden;
        if ((connected !== connection || returned) && !signal.aborted)
          void run();
      });
      return inFlight;
    };
    refresh.current = run;
    void run();
    const clock = setInterval(run, 60_000);
    window.addEventListener(
      "online",
      () => {
        connection++;
        void run();
      },
      { signal },
    );
    window.addEventListener(
      "offline",
      () => {
        connection++;
        // Drafts are hidden at once. Training stays open.
        flushSync(() =>
          setState((shown) =>
            shown.kind === "ready"
              ? { kind: "ready", data: { ...shown.data, confirmed: false } }
              : shown,
          ),
        );
        void run();
      },
      { signal },
    );
    // A page kept for Back holds no records, and verifies again on its return.
    window.addEventListener(
      "pagehide",
      ({ persisted }) => {
        if (!persisted) return;
        epoch++;
        close("loading");
      },
      { signal },
    );
    window.addEventListener(
      "pageshow",
      ({ persisted }) =>
        void (persisted ? Promise.resolve(inFlight).then(run) : run()),
      { signal },
    );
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
      view?.release();
      clearInterval(clock);
      db.current = null;
      void database.then(
        (current) => current.close(),
        () => {},
      );
    };
  }, []);

  useEffect(() => {
    if (ready) rememberPreferences({ locale, theme });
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

  // This device is signed out already. Its other tabs may still have a frame on
  // the screen, so the sign-out is complete only when all of them confirmed.
  async function otherTabsClosed() {
    const own = (asking.current = Symbol());
    setOtherTabs("asking");
    // Until they confirm, or until someone's training opens here again.
    while (db.current && asking.current === own) {
      const closed = await closureConfirmed(deadlineIn(closureLimitMs));
      if (asking.current !== own) break;
      setOtherTabs(closed ? undefined : "open");
      if (closed) return true;
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
    return false;
  }

  async function logout() {
    if (!db.current || working) return;
    const current = db.current;
    leaving.current = true;
    setWorking(true);
    setOffline(undefined);
    setLogoutIssue(undefined);
    // Hidden at once. "Locked" appears when the closed gate is stored.
    setState({ kind: "closing" });
    recordsOpen.current = false;
    let closed: Promise<boolean> | undefined;
    try {
      await logoutTraining(current, () => {
        lock.current();
        closed = otherTabsClosed();
      });
      if (await closed) window.location.replace("/login");
    } catch {
      const gate = await readGate(current).catch(() => undefined);
      const stored = gate === null || gate?.member === null;
      setLogoutIssue(stored ? "pending" : "unsaved");
      setState({ kind: stored ? "locked" : "failed" });
      leaving.current = false;
    } finally {
      setWorking(false);
    }
  }

  if (ready && local.view && !ready.confirmed)
    return (
      <HeldDrafts
        key={ready.access.member + ":" + ready.access.generation}
        view={local.view}
        db={ready.db}
        access={ready.access}
        locale={locale}
        onSaved={local.replace}
        onBack={local.back}
      />
    );
  if (ready && local.view)
    return (
      <LocalDrafts
        key={ready.access.member + ":" + ready.access.generation}
        view={local.view}
        db={ready.db}
        access={ready.access}
        locale={locale}
        onOpen={local.open}
        onBack={local.back}
      />
    );

  return (
    <>
      {/* Splash for a slow start: nothing before 400 ms; the cube lands in the header mark. */}
      <Splash
        ready={state.kind !== "loading"}
        target={() =>
          document.querySelector("[data-training-toolbar] .brand-mark")
        }
      />
      <header className="entry-header" data-training-toolbar="">
        <Brand />
        {ready && (
          <div className="training-actions">
            {/* Offline, the social Home cannot open. Drafts say they are kept. */}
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
            <SettingsPanel {...preferences} onChange={changePreferences} />
          </div>
        )}
      </header>
      {ready ? (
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
      ) : state.kind === "unsupported" ? (
        <main className="entry-main">
          <UnsupportedBrowser locale={locale} />
        </main>
      ) : (
        <main className="entry-main">
          <p role="status">
            {state.kind === "failed" && logoutIssue === "unsaved"
              ? message.logoutUnsaved
              : state.kind !== "closing" && logoutIssue === "pending"
                ? message.logoutFailed
                : message[state.kind === "ready" ? "loading" : state.kind]}
          </p>
          {otherTabs && (
            <p role={otherTabs === "open" ? "alert" : "status"}>
              {otherTabs === "open" ? message.openTabs : message.askingTabs}
            </p>
          )}
          {state.kind !== "loading" && state.kind !== "closing" && (
            <div className="training-actions">
              <Button
                disabled={working}
                onClick={() =>
                  void (logoutIssue === "unsaved"
                    ? logout()
                    : refresh.current())
                }
              >
                {message.retry}
              </Button>
              {!logoutIssue && (
                <a href={"/login?returnTo=/training"}>{message.signIn}</a>
              )}
            </div>
          )}
        </main>
      )}
    </>
  );
}
