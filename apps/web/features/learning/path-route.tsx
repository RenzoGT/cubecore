import { useCallback, useLayoutEffect, useRef } from "react";
import { Button } from "@repo/ui/button";
import { Icon } from "@repo/ui/icon";
import type { Locale } from "../../lib/i18n.ts";
import { displayMoves } from "./case.ts";
import { CaseContent } from "./catalog-case-screen.tsx";
import type { CaseResume } from "./catalog-case-screen.tsx";
import { prepareCatalogLesson, wireLocale } from "./catalog-case.ts";
import { LearnReadError, readLesson } from "./catalog-client.ts";
import type { LearnSession } from "./catalog-client.ts";
import { catalogCopy } from "./catalog-copy.ts";
import {
  CatalogLoading,
  CatalogState,
  useRevalidationLocation,
} from "./catalog-state.tsx";
import type { CatalogLesson } from "./catalog-case.ts";
import {
  isPathId,
  matchingPosition,
  pathAddress,
  readPath,
} from "./path-client.ts";
import type { LearningPath, PathStep, PositionReceipt } from "./path-client.ts";
import { CaseMark } from "./path-controls.tsx";
import { pathCopy } from "./path-copy.ts";
import { PathLink, PathMeter } from "./path-list.tsx";
import type { PathAccess } from "./path-list.tsx";
import type { LearnProgressControls } from "./use-learn-progress.ts";
import { useLearnRead } from "./use-learn-read.ts";

export function PathRoute({
  pathId,
  stepId,
  session,
  foreground,
  locale,
  onNavigate,
  onSessionFailure,
  restore,
  refresh,
  progress,
  goTo,
}: PathAccess & {
  pathId: string;
  stepId?: string;
  progress: LearnProgressControls;
  goTo: (href: string) => void;
}) {
  const copy = pathCopy(locale);
  const read = useCallback(
    async (current: LearnSession, signal: AbortSignal) => {
      if (!isPathId(pathId) || (stepId !== undefined && !isPathId(stepId)))
        throw new LearnReadError("missing");
      const path = await readPath(pathId, wireLocale(locale), current, signal);
      if (!path) throw new LearnReadError("missing");
      if (path.id !== pathId || path.locale !== wireLocale(locale))
        throw new LearnReadError("failed");
      if (!stepId) return { path };
      const step = path.steps.find((row) => row.id === stepId);
      if (!step) throw new LearnReadError("missing");
      const result = await readLesson(
        { id: step.lessonId, locale: wireLocale(locale) },
        current,
        signal,
      );
      if (!result || result.id !== step.lessonId)
        throw new LearnReadError("missing");
      if (result.__typename === "LearnWithdrawnLesson")
        return { path, step, lesson: { kind: "withdrawn" as const, result } };
      if (
        result.revision !== result.currentRevision ||
        step.kind !== result.kind ||
        step.availability !== "AVAILABLE"
      )
        throw new LearnReadError("failed");
      return {
        path,
        step,
        lesson: prepareCatalogLesson(result, result.slug, locale),
      };
    },
    [pathId, stepId, locale],
  );
  const [state, retry] = useLearnRead(
    session,
    foreground,
    read,
    onSessionFailure,
    refresh,
  );
  const region = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const resume = useRef<CaseResume | null>(null);
  const ready = state.kind === "ready";
  useRevalidationLocation(region, state.kind === "rechecking", ready);
  useLayoutEffect(() => {
    if (ready && heading.current) restore(heading.current);
  }, [ready, restore]);

  const backAddress =
    stepId && isPathId(pathId) ? pathAddress(pathId) : "/learn";
  const back = (
    <PathLink
      to={backAddress}
      onNavigate={onNavigate}
      className="learn-text-link learn-path-link"
    >
      <Icon name="back" />
      {stepId ? copy.backToPath : copy.back}
    </PathLink>
  );
  if (!session && !foreground) return null;
  if (state.kind === "checking")
    return <CatalogLoading>{copy.loading}</CatalogLoading>;
  if (!("value" in state))
    return (
      <CatalogState
        title={copy.unavailable}
        detail={state.kind === "missing" ? copy.missing : copy.failed}
        action={
          <div className="learn-pagination">
            {back}
            {state.kind !== "missing" && (
              <Button onClick={retry}>{catalogCopy(locale).retry}</Button>
            )}
          </div>
        }
        primary
        announce
        restore={restore}
      />
    );
  const { path, step, lesson } = state.value;
  const blocked = !ready || progress.blocked;
  const stepPosition = step
    ? matchingPosition(path.viewer?.position, step)
    : null;
  const controls = step && (
    <StepCompletion
      path={path}
      step={step}
      progress={progress}
      blocked={blocked}
      available={lesson?.kind !== "withdrawn"}
      locale={locale}
    />
  );
  const suggested = path.steps.find(
    (row) =>
      row.id === path.viewer?.nextStepId && row.availability === "AVAILABLE",
  );
  function suggestion(beforeNavigate?: () => void) {
    if (!suggested || suggested.id === step?.id) return null;
    return (
      <PathLink
        className="learn-text-link learn-path-link"
        to={pathAddress(path.id, suggested.id)}
        onNavigate={onNavigate}
        beforeNavigate={beforeNavigate}
      >
        {copy.next} · {suggested.title}
        <Icon name="right" />
      </PathLink>
    );
  }
  const caseMark = lesson && step?.kind === "CASE" && (
    <CaseMark
      lessonId={step.lessonId}
      viewer={lesson.result.viewer}
      available={lesson.kind !== "withdrawn"}
      progress={progress}
      locale={locale}
    />
  );

  function save(
    revision: number,
    variant: string | null,
    moveIndex: number,
    onConfirmed?: (receipt: PositionReceipt) => void,
  ) {
    if (!step || blocked || lesson?.kind === "withdrawn") return;
    return progress.submit(
      {
        kind: "position",
        input: {
          pathId: path.id,
          stepId: step.id,
          expectedRevision: path.viewer?.revision ?? 0,
          lessonRevision: revision,
          variantKey: variant,
          moveIndex,
        },
      },
      onConfirmed,
    );
  }

  return (
    <div ref={region} className="learn-path-stack">
      {!step || !lesson ? (
        <>
          {back}
          <header className="learn-intro">
            <h1 tabIndex={-1} ref={heading}>
              {path.title}
            </h1>
            <p>{path.summary}</p>
          </header>
          <PathMeter
            label={copy.steps(path.viewer?.doneSteps ?? 0, path.steps.length)}
            value={path.viewer?.doneSteps ?? 0}
            total={path.steps.length}
          />
          <p className="learn-muted">
            {copy.steps(path.viewer?.doneSteps ?? 0, path.steps.length)}
          </p>
          {path.viewer?.completed && (
            <p className="learn-notice">
              <Icon name="check" />
              {copy.completed}
            </p>
          )}
          {path.viewer?.position?.availability === "AVAILABLE" &&
            path.steps.some((row) =>
              matchingPosition(path.viewer?.position, row),
            ) && (
              <PathLink
                to={pathAddress(path.id, path.viewer.position.stepId)}
                onNavigate={onNavigate}
                className="cc-button learn-path-cta"
              >
                {copy.resume}
              </PathLink>
            )}
          <ol className="learn-path-rows">
            {path.steps.map((row, index) => (
              <li key={row.id}>
                <PathLink
                  to={pathAddress(path.id, row.id)}
                  onNavigate={onNavigate}
                  className="learn-path-row"
                >
                  <span
                    className="learn-path-symbol"
                    data-done={row.done}
                    aria-hidden="true"
                  >
                    {row.done ? <Icon name="check" /> : index + 1}
                  </span>
                  <span className="learn-path-label">
                    <strong>{row.title}</strong>
                    {row.availability === "WITHDRAWN" && (
                      <small>{copy.withdrawn}</small>
                    )}
                    {row.done && <small>{copy.done}</small>}
                    {row.minutes !== null && <small>{row.minutes} min</small>}
                  </span>
                  <Icon name="right" />
                </PathLink>
              </li>
            ))}
          </ol>
          {suggestion()}
        </>
      ) : lesson.kind === "withdrawn" ? (
        <CatalogState
          title={copy.withdrawn}
          detail={copy.withdrawnDetail}
          restore={restore}
          primary
          announce
          action={
            <div className="learn-path-stack">
              {back}
              {controls}
              {caseMark}
              {suggestion()}
            </div>
          }
        />
      ) : lesson.kind === "guide" ? (
        <Guide
          data={lesson.result}
          locale={locale}
          label={copy.step(path.steps.indexOf(step) + 1, path.steps.length)}
          changed={
            stepPosition?.contentChanged ||
            (stepPosition !== null &&
              stepPosition.lessonRevision !== lesson.result.revision)
          }
          heading={heading}
          back={back}
          actions={
            <>
              <Button
                variant="secondary"
                aria-disabled={blocked}
                onClick={() => save(lesson.result.revision, null, 0)}
              >
                {copy.save}
              </Button>
              {controls}
              {suggestion()}
            </>
          }
        />
      ) : (
        <CaseContent
          key={`${lesson.result.id}@${lesson.result.revision}:${locale}`}
          data={lesson}
          locale={locale}
          requestedVariant={null}
          rechecking={!ready}
          resume={resume}
          onReturn={() => goTo(backAddress)}
          restore={restore}
          path={{
            position: stepPosition,
            savedPosition: path.viewer?.position ?? null,
            progressRevision: path.viewer?.revision ?? 0,
            clearPositionFeedback: progress.clearPositionFeedback,
            label: copy.step(path.steps.indexOf(step) + 1, path.steps.length),
            blocked,
            save,
          }}
          extra={(onLeave) => (
            <>
              {controls}
              {caseMark}
              {suggestion(onLeave)}
            </>
          )}
        />
      )}
    </div>
  );
}

function StepCompletion({
  path,
  step,
  progress,
  blocked,
  available,
  locale,
}: {
  path: LearningPath;
  step: PathStep;
  progress: LearnProgressControls;
  blocked: boolean;
  available: boolean;
  locale: Locale;
}) {
  const copy = pathCopy(locale);
  if (!available && !step.done) return null;
  return (
    <Button
      variant="secondary"
      aria-disabled={blocked}
      onClick={() => {
        if (!blocked)
          progress.submit({
            kind: "done",
            input: {
              pathId: path.id,
              stepId: step.id,
              expectedRevision: path.viewer?.revision ?? 0,
              done: !step.done,
            },
          });
      }}
    >
      {step.done ? copy.undo : copy.markDone}
    </Button>
  );
}

function Guide({
  data,
  locale,
  label,
  changed,
  heading,
  back,
  actions,
}: {
  data: CatalogLesson;
  locale: Locale;
  label: string;
  changed: boolean;
  heading: React.RefObject<HTMLHeadingElement | null>;
  back: React.ReactNode;
  actions: React.ReactNode;
}) {
  const copy = pathCopy(locale);
  const date = new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(new Date(data.reviewedAt));
  return (
    <article className="learn-path-stack">
      {back}
      <header className="learn-intro">
        <p className="learn-category">{label}</p>
        <h1 ref={heading} tabIndex={-1}>
          {data.title}
        </h1>
        <p>{data.summary}</p>
      </header>
      {changed && (
        <p role="status" className="learn-notice">
          {copy.changed}
        </p>
      )}
      {data.sections.map((section, index) => (
        <section className="learn-path-guide" key={index}>
          <h2>{section.title}</h2>
          <p>{section.body}</p>
          {section.algorithm && (
            <p className="learn-notation">{displayMoves(section.algorithm)}</p>
          )}
        </section>
      ))}
      <p className="learn-muted">
        {catalogCopy(locale).revision(date, data.revision)} ·{" "}
        {data.credit.author} · {data.credit.license}
      </p>
      <footer className="learn-pagination">{actions}</footer>
    </article>
  );
}
