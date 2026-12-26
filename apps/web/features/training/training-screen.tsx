"use client";

import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Brand } from "../../components/brand";
import { formatTime, formatRawSeconds } from "./format.ts";
import { Choice, Picker } from "@repo/ui/choice";
import { Button } from "@repo/ui/button";
import { Icon } from "@repo/ui/icon";
import { ActivityStatus } from "@repo/ui/cube-loader";
import type { SyncProgress } from "./sync.ts";
import { PersonalBest } from "@repo/ui/personal-best";
import type { BestCelebration } from "@repo/ui/personal-best";
import { TrainingTrend } from "@repo/ui/training-trend";
import { trainingCopy } from "./copy.ts";
import type { TrainingCopy, TrainingLocale } from "./copy.ts";
import type { AccountStore } from "./database.ts";
import {
  hasTrainingControl,
  trainingTextLimits,
  validTrainingText,
} from "./entry-text.ts";
import { manualSetup } from "./model.ts";
import type { Candidate, Correction, Marker, Mode, Setup } from "./model.ts";
import {
  addSession,
  changeAttempt,
  markCapture,
  projection,
  resolveConflict,
  saveAttempt,
} from "./records.ts";
import type { AccountRecords } from "./records.ts";
import {
  average,
  chronological,
  inspectionPenalty,
  newPersonalBest,
  parseManual,
  personalBest,
  single,
} from "./scoring.ts";
import { generate333, ScrambleRequest } from "./scramble.ts";
import type { Generate } from "./scramble.ts";
import { useTimerInput } from "./timer-input.ts";

// Takes the projected values so a render projects the records only once:
// the Timer re-renders on every frame while it runs.
function attemptEntries(values: ReturnType<typeof projection>[string][]) {
  return values
    .flatMap((value) =>
      value.kind === "ATTEMPT" && value.payload
        ? [{ id: value.entityId, attempt: value.payload }]
        : [],
    )
    .sort(chronological);
}

function exportJson(value: unknown) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(value, null, 2)], { type: "application/json" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = "cubecore-training-v1.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function PenaltyEditor({
  copy,
  initial,
  interrupted,
  submit,
  cancel,
}: {
  copy: TrainingCopy;
  initial: Correction;
  interrupted: boolean;
  submit: (value: Correction) => void;
  cancel: () => void;
}) {
  const [value, setValue] = useState<Correction>(() => ({
    incidents: initial.incidents,
    override: initial.override,
  }));
  const { incidents, override } = value;
  return (
    <form
      className="training-form"
      onSubmit={(event) => {
        event.preventDefault();
        submit(value);
      }}
    >
      <Choice
        label={copy.override}
        value={override ?? ""}
        disabled={interrupted}
        onChange={(override) =>
          setValue({ ...value, override: override || null })
        }
        items={
          [
            { value: "", label: copy.automatic },
            { value: "OK", label: copy.ok },
            { value: "PLUS_TWO", label: copy.plus },
            { value: "DNF", label: copy.dnf },
          ] as const
        }
      />
      {incidents.map((incident) => (
        <fieldset key={incident.id} className="training-incident">
          <Choice
            label={copy.edit}
            value={incident.penalty}
            items={
              [
                { value: "PLUS_TWO", label: copy.plus },
                { value: "DNF", label: copy.dnf },
              ] as const
            }
            onChange={(penalty) =>
              setValue({
                ...value,
                incidents: incidents.map((item) =>
                  item.id === incident.id ? { ...item, penalty } : item,
                ),
              })
            }
          />
          <Choice
            label={copy.addIncident}
            value={incident.reason}
            items={
              [
                { value: "FINISH", label: copy.finish },
                { value: "OTHER", label: copy.other },
              ] as const
            }
            onChange={(reason) =>
              setValue({
                ...value,
                incidents: incidents.map((item) =>
                  item.id === incident.id ? { ...item, reason } : item,
                ),
              })
            }
          />
          <Button
            variant="secondary"
            onClick={() => {
              setValue({
                ...value,
                incidents: incidents.filter(({ id }) => id !== incident.id),
              });
            }}
          >
            {copy.removeIncident}
          </Button>
        </fieldset>
      ))}
      <div className="training-actions">
        <Button
          variant="secondary"
          onClick={() => {
            setValue({
              ...value,
              incidents: [
                ...incidents,
                {
                  id: crypto.randomUUID(),
                  reason: "FINISH",
                  penalty: "PLUS_TWO",
                },
              ],
            });
          }}
        >
          {copy.addIncident}
        </Button>
        <Button type="submit">{copy.saveEdit}</Button>
        <Button variant="secondary" onClick={cancel}>
          {copy.cancel}
        </Button>
      </div>
    </form>
  );
}

export function TrainingScreen({
  locale,
  store,
  initial,
  offline,
  onSync,
  syncReadOnly = false,
  generate = generate333,
  clock = Date.now,
  share,
}: {
  locale: TrainingLocale;
  store: AccountStore;
  initial: AccountRecords;
  offline?: "ready" | "failed";
  onSync?: (
    signal: AbortSignal,
    onProgress?: (progress: SyncProgress) => void,
  ) => Promise<AccountRecords>;
  syncReadOnly?: boolean;
  generate?: Generate;
  clock?: () => number;
  /**
   * WEB4-INT: after a regular attempt is saved on this device, offer to
   * share it. Opens a private draft; nothing is published from the Timer.
   */
  share?: { label: string; open: (attemptId: string) => void };
}) {
  const copy = trainingCopy[locale];
  const [records, setRecords] = useState(initial);
  const [sessionId, setSessionId] = useState(
    () =>
      initial.marker?.sessionId ??
      Object.values(projection(initial)).find(
        (value) => value.kind === "SESSION" && value.payload.mode === "REGULAR",
      )?.entityId ??
      "",
  );
  const [setup, setSetup] = useState<Setup | null>(null);
  const [scrambleError, setScrambleError] = useState(false);
  const [inspection, setInspection] = useState(true);
  const [candidate, setCandidate] = useState<Candidate | null>(null);
  const [interrupted, setInterrupted] = useState<Marker | null>(initial.marker);
  const [status, setStatus] = useState<
    "saving" | "saved" | "saveError" | "reportError" | null
  >(null);
  const [syncStatus, setSyncStatus] = useState<
    | "syncing"
    | "syncFailed"
    | "syncComplete"
    | "syncReadComplete"
    | "syncBlocked"
    | "syncPartial"
    | "syncConflicted"
    | null
  >(null);
  const [syncProgress, setSyncProgress] = useState<SyncProgress>();
  const [celebration, setCelebration] = useState<BestCelebration | null>(null);
  const celebrated = useRef(new Set<string>());
  const [last, setLast] = useState<number | null | undefined>();
  const [lastSaved, setLastSaved] = useState<string | null>(null);
  const [edit, setEdit] = useState<string | null>(null);
  const [deletion, setDeletion] = useState<string | null>(null);
  const [invalidTime, setInvalidTime] = useState(false);
  const [invalidName, setInvalidName] = useState(false);
  const [invalidNotation, setInvalidNotation] = useState(false);
  const [busy, setBusy] = useState(false);
  const marker = useRef<Marker | null>(initial.marker);
  const submitInProgress = useRef(false);
  const syncRequest = useRef<AbortController | null>(null);
  const generator = useRef(new ScrambleRequest());
  const historyDisclosure = useRef<HTMLDetailsElement>(null);
  const historySummary = useRef<HTMLElement>(null);
  const all = Object.values(projection(records));
  const sessions = all.filter((value) => value.kind === "SESSION");
  const session = sessions.find((value) => value.entityId === sessionId);
  const attempts = attemptEntries(all);
  const history = attempts.filter(
    ({ attempt }) => attempt.sessionId === sessionId,
  );
  const results = history.map(({ attempt }) => single(attempt));
  const best = personalBest(attempts);
  const sessionBest = results.reduce<number | null>(
    (min, value) =>
      value !== null && (min === null || value < min) ? value : min,
    null,
  );

  function nextScramble(previous?: Setup) {
    generator.current.cancel();
    setScrambleError(false);
    if (previous) {
      setSetup({ ...previous, presentationId: crypto.randomUUID() });
      return;
    }
    setSetup(null);
    void generator.current.next(generate, setSetup, () =>
      setScrambleError(true),
    );
  }

  useEffect(() => {
    const request = generator.current;
    if (sessionId && !initial.marker)
      void request.next(generate, setSetup, () => setScrambleError(true));
    return () => {
      request.cancel();
      syncRequest.current?.abort();
    };
    // Initial presentation. Subsequent transitions explicitly choose between generation and repetition.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!candidate) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [candidate]);

  async function update(write: Parameters<AccountStore["update"]>[0]) {
    setBusy(true);
    try {
      setRecords(await store.update(write));
      setStatus(null);
      return true;
    } catch {
      setStatus("reportError");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function commit(next: Candidate) {
    if (submitInProgress.current) return;
    submitInProgress.current = true;
    setCandidate(next);
    setStatus("saving");
    setCelebration(null);
    try {
      // Only the transaction that inserts the attempt may celebrate it: a
      // replayed or already-saved candidate leaves the store unchanged.
      let inserted = false;
      const committed = await store.update((data) => {
        inserted = !projection(data)[`ATTEMPT/${next.entityId}`];
        saveAttempt(data, next);
      });
      setRecords(committed);
      // Celebrate after the local commit, once, from the committed records.
      const record = inserted
        ? newPersonalBest(
            attemptEntries(Object.values(projection(committed))),
            next.entityId,
          )
        : null;
      if (record && !celebrated.current.has(next.entityId)) {
        celebrated.current.add(next.entityId);
        const difference = formatTime(record.previous - record.value);
        setCelebration({
          id: next.entityId,
          chip: copy.newBest + " · −" + difference + " s",
          detail: copy.previousBest + " " + formatTime(record.previous),
          announcement: copy.bestAnnouncement
            .replace("%time", formatTime(record.value))
            .replace("%diff", difference),
        });
      }
      marker.current = null;
      setCandidate(null);
      setInterrupted(null);
      setLast(single(next.measurement));
      setLastSaved(next.entityId);
      setStatus("saved");
      if (next.measurement.setup || !setup) {
        const parent = sessions.find(
          ({ entityId }) => entityId === next.sessionId,
        );
        nextScramble(
          parent?.payload.mode === "REPEAT"
            ? (next.measurement.setup ?? undefined)
            : undefined,
        );
      }
      input.reset();
    } catch {
      setStatus("saveError");
    } finally {
      submitInProgress.current = false;
    }
  }

  function makeCandidate(
    targetSession: string,
    rawMs: number | null,
    start: Marker | null,
    wasInterrupted = false,
  ): Candidate {
    return {
      entityId: crypto.randomUUID(),
      operationId: crypto.randomUUID(),
      sessionId: targetSession,
      measurement: {
        occurredAt: start?.occurredAt ?? new Date(clock()).toISOString(),
        rawMs,
        source: start ? "TIMER" : "MANUAL",
        inspectionMs: start?.inspectionMs ?? null,
        incidents: [],
        override: wasInterrupted ? "DNF" : null,
        interrupted: wasInterrupted,
        setup:
          start?.setup ?? (session?.payload.mode === "REPEAT" ? setup : null),
      },
    };
  }

  const input = useTimerInput(
    !!setup &&
      !!session &&
      !candidate &&
      !interrupted &&
      !busy &&
      syncStatus !== "syncing",
    inspection,
    (effect) => {
      if (effect.type === "interrupted") {
        setInterrupted(marker.current);
        return;
      }
      if (!setup || !session) return;
      const progress = {
        sessionId,
        setup,
        occurredAt: new Date(effect.wall).toISOString(),
        inspectionMs: effect.type === "inspect" ? null : effect.inspectionMs,
      };
      if (effect.type === "stop") {
        void commit(makeCandidate(sessionId, effect.rawMs, progress));
        return;
      }
      marker.current = progress;
      setStatus(null);
      setLastSaved(null);
      void store
        .update((data) => markCapture(data, progress))
        .catch(() => {
          if (
            marker.current?.setup.presentationId ===
            progress.setup.presentationId
          ) {
            input.interrupt();
            setStatus("reportError");
          }
        });
    },
    clock,
  );

  async function discardCapture() {
    const current = marker.current;
    if (input.state.phase === "inspection") input.interrupt();
    if (
      await update((data) => {
        if (data.marker?.setup.presentationId === current?.setup.presentationId)
          data.marker = null;
      })
    ) {
      marker.current = null;
      setInterrupted(null);
      input.reset();
      if (!setup || sessionId !== current?.sessionId) nextScramble();
    }
  }

  function selectSession(id: string, previous?: Setup) {
    setSessionId(id);
    setLast(undefined);
    setLastSaved(null);
    setStatus(null);
    setEdit(null);
    setDeletion(null);
    input.reset();
    const recorded = attempts
      .filter(({ attempt }) => attempt.sessionId === id)
      .at(-1)?.attempt.setup;
    const repeat =
      sessions.find(({ entityId }) => id === entityId)?.payload.mode ===
      "REPEAT";
    nextScramble(
      previous ??
        (repeat
          ? (records.repeatSetups?.[id] ?? recorded ?? undefined)
          : undefined),
    );
  }

  async function createSession(name: string, mode: Mode, previous?: Setup) {
    const id = crypto.randomUUID();
    if (
      await update((data) => {
        addSession(data, id, crypto.randomUUID(), {
          event: "333",
          name,
          mode,
          createdAt: new Date(clock()).toISOString(),
        });
        if (previous) (data.repeatSetups ??= {})[id] = previous;
      })
    )
      selectSession(id, previous);
  }

  const onlineSync = !!onSync;
  useEffect(() => {
    if (!onlineSync) syncRequest.current?.abort();
  }, [onlineSync]);

  async function synchronize() {
    if (!onSync || syncRequest.current) return;
    const controller = new AbortController();
    syncRequest.current = controller;
    setSyncStatus("syncing");
    setSyncProgress(undefined);
    let final: SyncProgress | undefined;
    try {
      const next = await onSync(controller.signal, (progress) => {
        final = progress;
        if (!controller.signal.aborted) setSyncProgress(progress);
      });
      if (controller.signal.aborted) return;
      setRecords(next);
      // Complete only when every operation queued at the start has a
      // committed receipt; otherwise say what is still pending or conflicted.
      setSyncStatus(
        syncReadOnly
          ? "syncReadComplete"
          : final && final.conflicted > 0
            ? "syncConflicted"
            : final && final.done < final.total
              ? "syncPartial"
              : "syncComplete",
      );
    } catch (error) {
      const blocked =
        error instanceof Error &&
        ["OPERATION_TOO_LARGE", "PAYLOAD_TOO_LARGE"].includes(error.message);
      if (!controller.signal.aborted)
        setSyncStatus(blocked ? "syncBlocked" : "syncFailed");
    } finally {
      syncRequest.current = null;
      if (controller.signal.aborted)
        setSyncStatus((status) => (status === "syncing" ? null : status));
    }
  }

  const unavailable =
    input.active ||
    !!candidate ||
    !!interrupted ||
    busy ||
    syncStatus === "syncing";
  const focused =
    input.state.phase === "inspection" || input.state.phase === "running";
  const pad = useRef<HTMLButtonElement>(null);
  const cancelInspection = useRef(discardCapture);
  useEffect(() => {
    cancelInspection.current = discardCapture;
  });
  useEffect(() => {
    if (!focused) return;
    pad.current?.focus({ preventScroll: true });
    function key(event: KeyboardEvent) {
      if (event.key === "Tab") {
        event.preventDefault();
        pad.current?.focus({ preventScroll: true });
      }
      if (
        event.key === "Escape" &&
        !event.repeat &&
        pad.current?.dataset.phase === "inspection"
      ) {
        event.preventDefault();
        void cancelInspection.current();
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [focused]);
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const worker = navigator.serviceWorker;
    const respond = (event: MessageEvent) => {
      if (
        event.data === "training-cache-idle" &&
        event.source === worker.controller
      ) {
        event.ports[0]?.postMessage(!unavailable);
      }
    };
    worker.addEventListener("message", respond);
    if (offline === "ready" && !unavailable)
      worker.controller?.postMessage("prune-training-cache");
    return () => worker.removeEventListener("message", respond);
  }, [offline, unavailable]);
  // Any timer input ends the celebration at once. It follows the timer's own
  // state: a separate window listener that re-rendered mid-event removed the
  // timer's freshly attached Space handler before it ran, so the first hold
  // after a personal best was dropped.
  const timerInput = input.active;
  useEffect(() => {
    if (timerInput) setCelebration(null);
  }, [timerInput]);
  const inspectionMark = inspectionPenalty(input.inspectionElapsed);
  const hint =
    input.state.phase === "running"
      ? copy.running
      : input.held
        ? copy.armed
        : (input.state.phase === "ready" ||
              input.state.phase === "inspection") &&
            input.state.hold
          ? copy.early
          : input.state.phase === "ready" && inspection
            ? copy.inspect
            : copy.hold;
  const visibleTime =
    input.state.phase === "running"
      ? formatTime(input.elapsed)
      : input.state.phase === "inspection"
        ? inspectionMark === "OK"
          ? String(Math.ceil((15_000 - input.inspectionElapsed) / 1000))
          : inspectionMark === "PLUS_TWO"
            ? "+2"
            : "DNF"
        : formatTime(
            candidate
              ? single(candidate.measurement)
              : last === undefined
                ? 0
                : last,
          );
  const visibleResults = results.slice(-12);

  function showHistory() {
    if (historyDisclosure.current) historyDisclosure.current.open = true;
    historySummary.current?.focus();
  }

  return (
    <main className="training" data-focus={focused || undefined}>
      {focused && (
        <div className="training-focus-brand" aria-hidden="true">
          <Brand />
        </div>
      )}
      <header className="training-heading">
        <h1>{copy.timer}</h1>
        <Button
          className="training-icon training-history-trigger"
          variant="quiet"
          aria-label={copy.history}
          onClick={showHistory}
        >
          <Icon name="history" />
        </Button>
      </header>
      <section className="training-stage" aria-label={copy.training}>
        <div className="training-session">
          <Icon name="cube" />
          <span aria-hidden="true">3×3</span>
          <div className="training-session-select">
            <Picker
              aria-label={copy.session}
              value={sessionId}
              disabled={unavailable}
              onChange={(event) => selectSession(event.target.value)}
            >
              <option value="" disabled>
                {copy.session}
              </option>
              {sessions.map(({ entityId, payload }) => (
                <option key={entityId} value={entityId}>
                  {payload.name}
                  {payload.mode === "REPEAT" ? " · " + copy.repeat : ""}
                </option>
              ))}
            </Picker>
          </div>
        </div>
        {session && (
          <>
            <div
              className="training-scramble"
              role="group"
              aria-label={copy.scramble}
            >
              <p role={scrambleError ? "alert" : undefined}>
                {setup?.notation ??
                  (scrambleError ? copy.generateFailed : copy.preparing)}
              </p>
              <Button
                variant="quiet"
                className="training-icon"
                aria-label={
                  scrambleError ? copy.retryScramble : copy.newScramble
                }
                disabled={
                  unavailable || (session.payload.mode === "REPEAT" && !!setup)
                }
                onClick={() => nextScramble()}
              >
                <Icon name="shuffle" />
              </Button>
            </div>
            <div className="training-reading">
              <PersonalBest
                celebration={input.active ? null : celebration}
                className="training-best-moment"
              >
                <button
                  type="button"
                  className="training-pad"
                  ref={pad}
                  data-timer-pad=""
                  data-phase={input.state.phase}
                  data-armed={input.held || undefined}
                  aria-label={copy.time}
                  aria-describedby="training-hint"
                  aria-disabled={
                    !setup ||
                    !!candidate ||
                    !!interrupted ||
                    busy ||
                    syncStatus === "syncing"
                  }
                  {...input.pointer}
                >
                  <b aria-hidden="true">{visibleTime}</b>
                  <span
                    id="training-hint"
                    className={focused ? "training-visually-hidden" : undefined}
                    role="status"
                  >
                    {hint}
                    {input.state.phase === "inspection" &&
                      " · " + copy.cancel + " (Escape)"}
                  </span>
                </button>
              </PersonalBest>

              <p className="training-best">
                <Icon name="competitions" />
                {copy.best} <b>{best === null ? "—" : formatTime(best)}</b>
              </p>
            </div>
          </>
        )}
      </section>
      <section className="training-card" aria-labelledby="training-trend-title">
        <header className="training-card-heading">
          <h2 id="training-trend-title">{copy.last}</h2>
          <Button
            variant="quiet"
            className="training-text-action"
            onClick={showHistory}
          >
            {copy.viewHistory}
          </Button>
        </header>
        <TrainingTrend
          values={visibleResults}
          label={
            copy.last +
            " · " +
            visibleResults.map((ms) => formatTime(ms)).join(", ")
          }
        />
        <dl className="training-stats">
          <div>
            <dt>Ao5</dt>
            <dd>{formatTime(average(results, 5))}</dd>
          </div>
          <div>
            <dt>Ao12</dt>
            <dd>{formatTime(average(results, 12))}</dd>
          </div>
          <div>
            <dt>{copy.sessionBest}</dt>
            <dd>{sessionBest === null ? "—" : formatTime(sessionBest)}</dd>
          </div>
        </dl>
      </section>
      <section className="training-status" aria-label={copy.deviceStatus}>
        {interrupted && !candidate && (
          <div>
            <p role="alert">{copy.interrupted}</p>
            <div className="training-actions">
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => {
                  void discardCapture();
                }}
              >
                {copy.discard}
              </Button>
              <Button
                disabled={busy}
                onClick={() => {
                  void commit(
                    makeCandidate(
                      interrupted.sessionId,
                      null,
                      interrupted,
                      true,
                    ),
                  );
                }}
              >
                {copy.recordDnf}
              </Button>
            </div>
          </div>
        )}

        {status && (
          <ActivityStatus
            state={
              status === "saving"
                ? "working"
                : status === "saved"
                  ? "done"
                  : "failed"
            }
            label={copy[status]}
            detail={
              status === "saved" &&
              last !== undefined && (
                <span className="training-visually-hidden">
                  {" · " + formatTime(last)}
                </span>
              )
            }
          />
        )}
        {share &&
          // Stays after a penalty edit, which clears the save status.
          (status === "saved" || status === null) &&
          lastSaved &&
          history.some(({ id }) => id === lastSaved) && (
            <div className="training-actions">
              <Button variant="secondary" onClick={() => share.open(lastSaved)}>
                {share.label}
              </Button>
            </div>
          )}
        {syncStatus && (
          <ActivityStatus
            state={
              syncStatus === "syncing"
                ? "working"
                : syncStatus === "syncComplete" ||
                    syncStatus === "syncReadComplete"
                  ? "done"
                  : "failed"
            }
            tempo="calm"
            progress={
              syncStatus === "syncing" && syncProgress
                ? { done: syncProgress.done, total: syncProgress.total }
                : undefined
            }
            label={
              (syncStatus === "syncPartial" ||
                syncStatus === "syncConflicted") &&
              syncProgress
                ? copy[syncStatus]
                    .replace("%done", String(syncProgress.done))
                    .replace("%total", String(syncProgress.total))
                    .replace("%conflicted", String(syncProgress.conflicted))
                : copy[syncStatus]
            }
            detail={
              syncStatus === "syncing" &&
              syncProgress && (
                <span>
                  {" · " +
                    copy.syncProgress
                      .replace("%done", String(syncProgress.done))
                      .replace("%total", String(syncProgress.total))}
                </span>
              )
            }
          />
        )}
        {offline && (
          <p role={offline === "ready" ? "status" : "alert"}>
            {offline === "ready" ? copy.offlineReady : copy.offlineFailed}
          </p>
        )}
        {candidate && status === "saveError" && (
          <div className="training-actions">
            <Button
              onClick={() => {
                void commit(candidate);
              }}
            >
              {copy.retrySave}
            </Button>
            <Button variant="secondary" onClick={() => exportJson(candidate)}>
              {copy.export}
            </Button>
          </div>
        )}
      </section>
      <details className="training-disclosure training-tools" open={!session}>
        <summary>
          <Icon name="settings" />
          {copy.tools}
          <Icon name="chevron" />
        </summary>
        <div className="training-disclosure-body">
          <label className="training-check">
            <input
              type="checkbox"
              checked={inspection}
              disabled={unavailable}
              onChange={(event) => setInspection(event.target.checked)}
            />
            {copy.inspection}
          </label>

          <details>
            <summary>{copy.newSession}</summary>
            <form
              className="training-form"
              onSubmit={(event) => {
                event.preventDefault();
                const fields = new FormData(event.currentTarget);
                const name = String(fields.get("name") ?? "");
                const valid = validTrainingText(
                  name,
                  trainingTextLimits.session,
                );
                setInvalidName(!valid);
                if (valid) void createSession(name, "REGULAR");
              }}
            >
              <label>
                {copy.sessionName}
                <input
                  required
                  name="name"
                  aria-invalid={invalidName}
                  onChange={() => setInvalidName(false)}
                  onPaste={(event) => {
                    if (
                      !hasTrainingControl(event.clipboardData.getData("text"))
                    )
                      return;
                    event.preventDefault();
                    setInvalidName(true);
                  }}
                />
              </label>
              {invalidName && <p role="alert">{copy.invalidName}</p>}
              <Button type="submit" disabled={unavailable}>
                {copy.newSession}
              </Button>
            </form>
          </details>

          {session && (
            <>
              <details>
                <summary>{copy.manualScramble}</summary>
                <form
                  className="training-form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const notation = String(
                      new FormData(event.currentTarget).get("notation") ?? "",
                    );
                    const valid = validTrainingText(
                      notation,
                      trainingTextLimits.notation,
                    );
                    setInvalidNotation(!valid);
                    if (!valid) return;
                    generator.current.cancel();
                    setScrambleError(false);
                    setSetup(manualSetup(notation));
                  }}
                >
                  <label>
                    {copy.manualScramble}
                    <input
                      name="notation"
                      required
                      aria-invalid={invalidNotation}
                      onChange={() => setInvalidNotation(false)}
                      onPaste={(event) => {
                        if (
                          !hasTrainingControl(
                            event.clipboardData.getData("text"),
                          )
                        )
                          return;
                        event.preventDefault();
                        setInvalidNotation(true);
                      }}
                    />
                  </label>
                  {invalidNotation && (
                    <p role="alert">{copy.invalidNotation}</p>
                  )}
                  <Button type="submit" disabled={unavailable}>
                    {copy.useScramble}
                  </Button>
                </form>
              </details>

              {setup && session.payload.mode === "REGULAR" && (
                <Button
                  variant="secondary"
                  disabled={unavailable}
                  onClick={() => {
                    void createSession(copy.repeat, "REPEAT", setup);
                  }}
                >
                  {copy.repeatSetup}
                </Button>
              )}
              <details>
                <summary>{copy.manualTime}</summary>
                <form
                  className="training-form"
                  onSubmit={(event: FormEvent<HTMLFormElement>) => {
                    event.preventDefault();
                    const form = event.currentTarget;
                    const time = parseManual(
                      String(new FormData(form).get("seconds") ?? ""),
                    );
                    setInvalidTime(time === null);
                    if (time !== null && !unavailable) {
                      void commit(makeCandidate(sessionId, time, null));
                      form.reset();
                    }
                  }}
                >
                  <label>
                    {copy.seconds}
                    <input
                      name="seconds"
                      inputMode="decimal"
                      required
                      aria-invalid={invalidTime}
                    />
                  </label>
                  {invalidTime && <p role="alert">{copy.invalidTime}</p>}
                  <Button type="submit" disabled={unavailable}>
                    {copy.saveManual}
                  </Button>
                </form>
              </details>
            </>
          )}
          <section className="training-panel" aria-label={copy.pending}>
            <p>
              {copy.pending} <b>{records.queue.length}</b>
            </p>
            <div className="training-actions">
              {onSync && (
                <Button
                  disabled={unavailable}
                  onClick={() => {
                    void synchronize();
                  }}
                >
                  {syncReadOnly ? copy.syncRead : copy.sync}
                </Button>
              )}
              {!!records.queue.length && (
                <Button
                  variant="secondary"
                  onClick={() => exportJson(records.queue)}
                >
                  {copy.exportPending}
                </Button>
              )}
            </div>
            {Object.values(records.conflicts).map(
              ({ operationId, reason, current, local }) => (
                <div key={operationId}>
                  <p role="alert">
                    {copy.conflict} · {reason}
                  </p>
                  {local?.kind === "ATTEMPT" && (
                    <p>
                      {copy.local} ·{" "}
                      {local.payload
                        ? formatTime(single(local.payload))
                        : copy.remove}
                    </p>
                  )}
                  {current?.kind === "ATTEMPT" && (
                    <p>
                      {copy.remote} ·{" "}
                      {current.payload
                        ? formatTime(single(current.payload))
                        : copy.remove}
                    </p>
                  )}
                  <div className="training-actions">
                    <Button
                      variant="secondary"
                      disabled={unavailable}
                      onClick={() => {
                        void update((data) =>
                          resolveConflict(data, operationId, null),
                        );
                      }}
                    >
                      {copy.discardEdit}
                    </Button>
                    {reason === "STALE_REVISION" && (
                      <Button
                        disabled={unavailable}
                        onClick={() => {
                          void update((data) =>
                            resolveConflict(
                              data,
                              operationId,
                              crypto.randomUUID(),
                            ),
                          );
                        }}
                      >
                        {copy.rebase}
                      </Button>
                    )}
                  </div>
                </div>
              ),
            )}
          </section>
        </div>
      </details>
      <details className="training-disclosure" ref={historyDisclosure}>
        <summary ref={historySummary}>
          <Icon name="history" />
          {copy.history}
          <Icon name="chevron" />
        </summary>
        <div className="training-disclosure-body">
          {!history.length && <p>{copy.empty}</p>}
          <ol className="training-history">
            {[...history].reverse().map(({ id, attempt }) => {
              const raw =
                attempt.rawMs === null
                  ? "—"
                  : formatRawSeconds(attempt.rawMs) + " s";
              return (
                <li key={id}>
                  <div className="training-history-row">
                    <div className="training-history-times">
                      <strong title={formatTime(single(attempt))}>
                        {formatTime(single(attempt))}
                      </strong>
                      <span title={copy.raw + " " + raw}>
                        {copy.raw} {raw}
                      </span>
                    </div>
                    <Button
                      variant="quiet"
                      className="training-icon"
                      aria-label={copy.edit}
                      disabled={unavailable}
                      onClick={() => setEdit(id)}
                    >
                      <Icon name="edit" />
                    </Button>
                    <Button
                      variant="quiet"
                      className="training-icon"
                      aria-label={copy.remove}
                      disabled={unavailable}
                      onClick={() => setDeletion(id)}
                    >
                      <Icon name="trash" />
                    </Button>
                  </div>
                  {edit === id && (
                    <p>
                      {copy.raw} {raw}
                      {attempt.setup ? " · " + attempt.setup.notation : ""}
                    </p>
                  )}
                  {edit === id && !unavailable && (
                    <PenaltyEditor
                      copy={copy}
                      initial={attempt}
                      interrupted={attempt.interrupted}
                      cancel={() => setEdit(null)}
                      submit={(value) => {
                        void update((data) =>
                          changeAttempt(data, id, crypto.randomUUID(), value),
                        ).then((ok) => {
                          if (ok) setEdit(null);
                        });
                      }}
                    />
                  )}
                  {deletion === id && (
                    <div className="training-actions">
                      <span>{copy.deleteConfirm}</span>
                      <Button
                        disabled={unavailable}
                        onClick={() => {
                          void update((data) =>
                            changeAttempt(data, id, crypto.randomUUID(), null),
                          ).then((ok) => {
                            if (ok) setDeletion(null);
                          });
                        }}
                      >
                        {copy.remove}
                      </Button>
                      <Button
                        variant="secondary"
                        onClick={() => setDeletion(null)}
                      >
                        {copy.cancel}
                      </Button>
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
      </details>
    </main>
  );
}
