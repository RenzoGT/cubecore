"use client";

import { useEffect, useId, useRef, useSyncExternalStore } from "react";
import { Button } from "@repo/ui/button";
import { ConfirmationDialog } from "@repo/ui/confirmation-dialog";
import { Notice } from "@repo/ui/feedback";
import { Icon } from "@repo/ui/icon";
import { Choice } from "@repo/ui/choice";
import { formatTime } from "../training/format.ts";
import type { Locale } from "../../lib/i18n.ts";
import type { ImportController } from "./controller.ts";
import { importCopy } from "./copy.ts";
import { importLimits } from "./model.ts";
import { MappingStep } from "./mapping-step.tsx";
import { ReviewStep } from "./review-step.tsx";
import { sessionNames } from "./session-names.ts";
import { FileProblem, counter } from "./shared.tsx";
import type { StepProps } from "./shared.tsx";
import styles from "./import.module.css";

export function ImportScreen({
  controller,
  locale,
  onClose,
}: {
  controller: ImportController;
  locale: Locale;
  /** Leaves the import. Offered only while there is nothing in progress. */
  onClose?: () => void;
}) {
  const state = useSyncExternalStore(
    controller.subscribe,
    controller.getSnapshot,
    controller.getSnapshot,
  );
  const copy = importCopy[locale];
  const heading = useRef<HTMLHeadingElement>(null);
  const shown = useRef(state.step);
  const saving = state.busy === "saving" || state.busy === "cancelling";

  useEffect(() => {
    if (shown.current === state.step) return;
    shown.current = state.step;
    heading.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [state.step]);

  return (
    <section className={styles.screen} aria-busy={state.busy !== null}>
      <header className={styles.header}>
        {state.step === "choose" && !state.busy && onClose && (
          <Button variant="quiet" aria-label={copy.close} onClick={onClose}>
            <Icon name="back" />
          </Button>
        )}
        <h1 ref={heading} tabIndex={-1}>
          {copy.titles[state.step]}
        </h1>
      </header>
      {state.step === "choose" && (
        <ChooseStep
          controller={controller}
          state={state}
          copy={copy}
          locale={locale}
        />
      )}
      {state.step === "columns" && state.csv && (
        <MappingStep
          controller={controller}
          state={state}
          copy={copy}
          locale={locale}
        />
      )}
      {state.step === "review" && state.plan && !saving && (
        <ReviewStep
          controller={controller}
          state={state}
          copy={copy}
          locale={locale}
        />
      )}
      {saving && (
        <Saving
          controller={controller}
          state={state}
          copy={copy}
          locale={locale}
        />
      )}
      {state.step === "done" && (
        <DoneStep
          controller={controller}
          state={state}
          copy={copy}
          locale={locale}
        />
      )}
    </section>
  );
}

function ChooseStep({ controller, state, copy, locale }: StepProps) {
  const id = useId();
  const reading = state.busy === "reading";
  const notice = state.notice && copy.notices[state.notice];
  return (
    <>
      <p className={styles.lead}>{copy.intro}</p>
      {notice && (
        <Notice
          tone={state.notice === "locked" ? "error" : "info"}
          title={notice[0]!}
          detail={notice[1]}
          live
        />
      )}
      <Choice
        label={copy.source}
        value={state.format}
        items={[
          { value: "cstimer", label: copy.cstimer },
          { value: "csv", label: copy.csv },
        ]}
        disabled={reading}
        onChange={controller.chooseFormat}
      />
      <p className={styles.muted} id={`${id}-help`}>
        {copy.sourceHelp[state.format]}{" "}
        {copy.limits(counter(locale)(importLimits.solves))}
      </p>
      <FileProblem state={state} copy={copy} />
      {state.problem?.code === "ENCODING" && state.format === "csv" && (
        <Button
          variant="secondary"
          onClick={() => void controller.readAs("windows-1252")}
        >
          {copy.readWindows}
        </Button>
      )}
      {reading ? (
        <>
          <Notice
            tone="loading"
            title={copy.reading}
            detail={state.fileName ?? undefined}
            live
          />
          <Button variant="secondary" onClick={controller.cancel}>
            {copy.cancel}
          </Button>
        </>
      ) : (
        <label className={`cc-button ${styles.file}`} data-variant="primary">
          <input
            type="file"
            className="cc-sr-only"
            accept={
              state.format === "csv"
                ? ".csv,.tsv,.txt,text/csv,text/plain"
                : ".txt,.json,text/plain,application/json"
            }
            aria-describedby={`${id}-help`}
            onChange={({ currentTarget }) => {
              const file = currentTarget.files?.[0];
              // Choosing the same file again must fire another change.
              currentTarget.value = "";
              if (file) void controller.open(file);
            }}
          />
          {copy.chooseFile}
        </label>
      )}
      <p className={styles.privacy}>
        <Icon name="lock" />
        {copy.local}
      </p>
    </>
  );
}

function Saving({ controller, state, copy, locale }: StepProps) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const count = counter(locale);
  const total = state.plan?.importing.length ?? 0;
  useEffect(() => button.current?.focus(), []);
  return (
    <div className={styles.saving}>
      <strong id={id} role="status">
        {state.busy === "cancelling" ? copy.cancelling : copy.saving}
      </strong>
      <progress aria-labelledby={id} max={total} value={state.saved} />
      <span className={styles.muted}>
        {copy.savingDetail(count(state.saved), count(total))}
      </span>
      <Button
        ref={button}
        variant="secondary"
        disabled={state.busy === "cancelling"}
        onClick={controller.cancel}
      >
        {copy.cancel}
      </Button>
    </div>
  );
}

function DoneStep({ controller, state, copy, locale }: StepProps) {
  const receipt = state.receipt!;
  const count = counter(locale);
  const { groups = [] } = state.plan ?? {};
  const names = sessionNames(groups, copy);
  return (
    <>
      <p className={styles.total} role="status">
        <strong>{count(receipt.imported)}</strong>
        <span>{copy.imported(receipt.imported === 1)}</span>
      </p>
      {receipt.alreadyImported > 0 && (
        <p>
          {copy.alreadyImported(
            count(receipt.alreadyImported),
            receipt.alreadyImported === 1,
          )}
        </p>
      )}
      <ul className={styles.results}>
        {groups.flatMap(({ key, parts }) =>
          parts.map(({ event, importing, bestMs }) => (
            <li key={`${event}/${key}`}>
              <span>
                <strong>{names.get(key)}</strong>
                <span className={styles.muted}>
                  {copy.events[event]} ·{" "}
                  {copy.found(count(importing), importing === 1)}
                </span>
              </span>
              <span className={styles.metric}>
                <span className={styles.muted}>{copy.best}</span>
                <strong>{formatTime(bestMs)}</strong>
              </span>
            </li>
          )),
        )}
      </ul>
      <p className={styles.muted}>{copy.notOfficial}</p>
      <Button onClick={controller.cancel} disabled={state.busy !== null}>
        {copy.another}
      </Button>
      <ConfirmationDialog
        destructive
        title={copy.undoTitle}
        description={copy.undoDetail}
        triggerLabel={copy.undo}
        cancelLabel={copy.undoCancel}
        confirmLabel={copy.undoConfirm}
        failureLabel={copy.undoFailed}
        onConfirm={controller.undo}
      />
    </>
  );
}
