import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { ReactNode, RefObject } from "react";
import { Button } from "@repo/ui/button";
import { Choice } from "@repo/ui/choice";
import { Icon } from "@repo/ui/icon";
import { displayMoves } from "./case.ts";
import {
  isLessonSlug,
  prepareCatalogLesson,
  wireLocale,
} from "./catalog-case.ts";
import type { PreparedCase } from "./catalog-case.ts";
import { LearnReadError, readLesson } from "./catalog-client.ts";
import type { LearnSession } from "./catalog-client.ts";
import { catalogCopy } from "./catalog-copy.ts";
import {
  CatalogLoading,
  CatalogState,
  useRevalidationLocation,
} from "./catalog-state.tsx";
import type { RestoreFocus } from "./catalog-state.tsx";
import type { LessonLocale } from "./contract.ts";
import type { SavedPosition } from "./generated/catalog.ts";
import { sameSavedPosition } from "./path-client.ts";
import type { PositionReceipt } from "./path-client.ts";
import { CaseMark } from "./path-controls.tsx";
import { pathCopy } from "./path-copy.ts";
import type { LearnProgressControls } from "./use-learn-progress.ts";
import { LessonPlayer } from "./lesson-player.tsx";
import { createPlayer } from "./player.ts";
import { RecognitionDiagram } from "./recognition-diagram.tsx";
import { useLearnRead } from "./use-learn-read.ts";
import type { SessionFailure } from "./use-learn-read.ts";

export type CaseResume = {
  id: string;
  revision: number;
  variant: string;
  step: number;
  playerOpen: boolean;
};

export function CatalogCaseScreen({
  slug,
  expectedId,
  progress,
  requestedVariant,
  locale,
  session,
  foreground,
  onReturn,
  onOpenPaths,
  onSessionFailure,
  restore,
}: {
  slug: string;
  expectedId?: string;
  progress: LearnProgressControls;
  requestedVariant: string | null;
  locale: LessonLocale;
  session: LearnSession | null;
  foreground: boolean;
  onReturn: () => void;
  onOpenPaths: () => void;
  onSessionFailure: SessionFailure;
  restore: RestoreFocus;
}) {
  const copy = catalogCopy(locale);
  const resume = useRef<CaseResume | null>(null);
  const read = useCallback(
    async (current: LearnSession, signal: AbortSignal) => {
      if (!isLessonSlug(slug)) throw new LearnReadError("missing");
      const result = await readLesson(
        { slug, locale: wireLocale(locale) },
        current,
        signal,
      );
      if (!result) throw new LearnReadError("missing");
      if (expectedId && expectedId !== result.id)
        throw new LearnReadError("failed");
      return prepareCatalogLesson(result, slug, locale);
    },
    [slug, expectedId, locale],
  );
  const [state, retry] = useLearnRead(
    session,
    foreground,
    read,
    onSessionFailure,
    progress.refresh,
  );
  const back = (
    <Button variant="secondary" onClick={onReturn}>
      {copy.backToCatalog}
    </Button>
  );

  if (!session && !foreground) return null;
  if (state.kind === "checking")
    return <CatalogLoading>{copy.loadingLesson}</CatalogLoading>;
  if (state.kind === "missing")
    return (
      <EndedCase
        resume={resume}
        title={copy.unknown}
        detail={copy.unknownDetail}
        action={back}
        restore={restore}
      />
    );
  if (!("value" in state))
    return (
      <CatalogState
        title={copy.failedTitle}
        detail={copy.failed}
        icon="error"
        primary
        announce
        action={
          <div className="learn-pagination">
            <Button onClick={retry}>{copy.retry}</Button>
            {back}
          </div>
        }
        restore={restore}
      />
    );
  if (state.value.kind === "withdrawn" || state.value.kind === "guide") {
    if (state.kind === "rechecking")
      return <CatalogLoading>{copy.loadingLesson}</CatalogLoading>;
    const withdrawn = state.value.kind === "withdrawn";
    return (
      <EndedCase
        resume={resume}
        title={withdrawn ? copy.withdrawn : copy.guideTitle}
        detail={withdrawn ? copy.withdrawnDetail : copy.guideDetail}
        action={
          withdrawn ? (
            <>
              {back}
              <CaseMark
                lessonId={state.value.result.id}
                viewer={state.value.result.viewer}
                available={false}
                progress={progress}
                locale={locale}
              />
            </>
          ) : (
            <Button onClick={onOpenPaths}>{copy.paths}</Button>
          )
        }
        restore={restore}
      />
    );
  }
  const data = state.value;
  return (
    <CaseContent
      key={`${data.result.id}@${data.result.revision}:${locale}:${requestedVariant ?? ""}`}
      data={data}
      locale={locale}
      requestedVariant={requestedVariant}
      rechecking={state.kind === "rechecking"}
      resume={resume}
      onReturn={onReturn}
      restore={restore}
      extra={() => (
        <CaseMark
          lessonId={data.result.id}
          viewer={data.result.viewer}
          available={true}
          progress={progress}
          locale={locale}
        />
      )}
    />
  );
}

function EndedCase({
  resume,
  ...props
}: Parameters<typeof CatalogState>[0] & {
  resume: RefObject<CaseResume | null>;
}) {
  useLayoutEffect(() => {
    resume.current = null;
  }, [resume]);
  return <CatalogState {...props} primary announce />;
}

type PathPlayer = {
  position: SavedPosition | null;
  savedPosition: SavedPosition | null;
  progressRevision: number;
  clearPositionFeedback: (operationId: string) => void;
  label: string;
  blocked: boolean;
  save: (
    revision: number,
    variant: string,
    index: number,
    onConfirmed: (receipt: PositionReceipt) => void,
  ) => Promise<boolean> | undefined;
};

export function CaseContent({
  data,
  locale,
  requestedVariant,
  rechecking,
  resume,
  onReturn,
  restore,
  path,
  extra,
}: {
  data: PreparedCase;
  locale: LessonLocale;
  requestedVariant: string | null;
  rechecking: boolean;
  path?: PathPlayer;
  extra?: (onLeave?: () => void) => ReactNode;
  resume: RefObject<CaseResume | null>;
  onReturn: () => void;
  restore: RestoreFocus;
}) {
  const { id, revision, title, reviewedAt, credit, summary } = data.result;
  const copy = catalogCopy(locale);
  const [initial] = useState(() => {
    const last = resume.current;
    const sameLesson = last?.id === id;
    const sameRevision = sameLesson && last.revision === revision;
    const saved = path?.position;
    const savedMatch = saved?.lessonRevision === revision;
    const wanted = sameRevision
      ? last.variant
      : path
        ? savedMatch
          ? saved.variantKey
          : null
        : sameLesson
          ? last.variant
          : requestedVariant;
    const match = data.variants.find((item) => item.variant.key === wanted);
    const variant = match ?? data.variants[0]!;
    return {
      variant,
      changed: sameLesson && !sameRevision,
      variantRemoved: sameLesson && !match,
      step:
        sameRevision && last.variant === variant.variant.key
          ? last.step
          : savedMatch && match && saved.moveIndex <= match.variant.moveCount
            ? saved.moveIndex
            : 0,
      open: sameLesson ? last.playerOpen : savedMatch && !!match,
    };
  });
  const [selected, setSelected] = useState(initial.variant);
  const [player, setPlayer] = useState(() => {
    const instance = createPlayer(initial.variant.playable);
    instance.seek(initial.step);
    return instance;
  });
  const [showPlayer, setShowPlayer] = useState(initial.open);
  const region = useRef<HTMLElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const openButton = useRef<HTMLButtonElement>(null);
  const moveFocus = useRef(false);
  const { variant, lesson, playable } = selected;
  const checkpoint = useRef<PositionReceipt | null>(null);
  const clearPositionFeedback = path?.clearPositionFeedback;
  const [positionUpdated, setPositionUpdated] = useState(false);

  useLayoutEffect(() => {
    const baseline = checkpoint.current;
    if (
      !path ||
      rechecking ||
      !baseline ||
      path.progressRevision < baseline.revision ||
      sameSavedPosition(path.savedPosition, baseline.position)
    )
      return;

    checkpoint.current = null;
    path.clearPositionFeedback(baseline.operationId);
    setPositionUpdated(true);
    const saved = path.position;
    const available =
      saved?.lessonRevision === revision
        ? data.variants.find((entry) => entry.variant.key === saved.variantKey)
        : undefined;
    const next = available ?? data.variants[0]!;
    const index = saved && available ? saved.moveIndex : 0;
    if (next.variant.key === variant.key) player.seek(index);
    else {
      const nextPlayer = createPlayer(next.playable);
      nextPlayer.seek(index);
      setSelected(next);
      setPlayer(nextPlayer);
    }
  }, [path, rechecking, data.variants, revision, variant.key, player]);

  const checkpointPosition = useCallback(
    (explicit = false) => {
      if (!path || rechecking || path.blocked) return;
      const index = player.getState().index;
      const baseline = checkpoint.current;
      if (
        !explicit &&
        (!baseline ||
          path.progressRevision < baseline.revision ||
          !sameSavedPosition(path.savedPosition, baseline.position) ||
          (variant.key === baseline.position.variantKey &&
            index === baseline.position.moveIndex))
      )
        return;

      const saving = path.save(revision, variant.key, index, (receipt) => {
        checkpoint.current = receipt;
        setPositionUpdated(false);
      });
      if (saving) checkpoint.current = null;
    },
    [path, player, rechecking, revision, variant.key],
  );
  useEffect(() => {
    if (!path) return;
    const hide = () => {
      if (document.visibilityState === "hidden") checkpointPosition();
    };
    const leave = () => checkpointPosition();
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("popstate", leave);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("popstate", leave);
    };
  }, [path, checkpointPosition]);
  useRevalidationLocation(region, !path && rechecking, !rechecking);
  useLayoutEffect(() => {
    if (rechecking) player.pause();
  }, [player, rechecking]);
  const label = [
    "3×3",
    copy.categories[data.data.category],
    data.data.number === null ? null : copy.caseNumber(data.data.number),
  ]
    .filter(Boolean)
    .join(" / ");
  const date = new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(new Date(reviewedAt));
  const adjustment = variant.adjustment && (
    <div className="learn-adjustment">
      <h2>
        {copy.adjust}{" "}
        <span className="learn-notation">
          {displayMoves(variant.adjustment)}
        </span>
      </h2>
      <p>{copy.adjustHelp}</p>
    </div>
  );
  const preparation = (
    <div className="learn-preparation">
      <div>
        <h2>{copy.grip}</h2>
        <p>{lesson.text.grip}</p>
      </div>
      <div>
        <h2>{copy.setup}</h2>
        <p>{copy.setupHelp}</p>
        <p className="learn-notation">{displayMoves(lesson.setup)}</p>
      </div>
      {!showPlayer && adjustment}
      <p>
        <strong>{copy.goal}</strong> ·{" "}
        {lesson.goal === "exact-solved" ? copy.exact : copy.oriented}
      </p>
    </div>
  );

  useLayoutEffect(() => {
    const remember = () => {
      const index = player.getState().index;
      const baseline = checkpoint.current;
      if (
        baseline &&
        (baseline.position.variantKey !== variant.key ||
          baseline.position.moveIndex !== index)
      )
        clearPositionFeedback?.(baseline.operationId);
      resume.current = {
        id,
        revision,
        variant: variant.key,
        step: index,
        playerOpen: showPlayer,
      };
    };
    remember();
    return player.subscribe(remember);
  }, [
    resume,
    id,
    revision,
    variant.key,
    player,
    showPlayer,
    clearPositionFeedback,
  ]);

  useLayoutEffect(() => () => player.release(), [player]);

  useLayoutEffect(() => {
    if (!heading.current) return;
    if (moveFocus.current) {
      moveFocus.current = false;
      (showPlayer ? heading.current : openButton.current)?.focus();
    } else restore(heading.current);
  }, [showPlayer, restore, variant.key]);

  function togglePlayer(open: boolean) {
    player.pause();
    if (!open) checkpointPosition();
    moveFocus.current = true;
    setShowPlayer(open);
  }

  const pathActions = path && (
    <div className="learn-path-actions">
      <Button
        variant="secondary"
        aria-disabled={path.blocked}
        onClick={() => checkpointPosition(true)}
      >
        {pathCopy(locale).save}
      </Button>
      {extra?.(() => checkpointPosition())}
    </div>
  );

  return (
    <article
      ref={region}
      className={
        showPlayer ? "learn-case-view learn-lesson" : "learn-case-view"
      }
    >
      <Button
        className="learn-back"
        variant="quiet"
        onClick={() => {
          if (showPlayer) togglePlayer(false);
          else {
            checkpointPosition();
            onReturn();
          }
        }}
      >
        <Icon name="back" />
        {showPlayer
          ? copy.returnToCase
          : path
            ? pathCopy(locale).backToPath
            : copy.backToCatalog}
      </Button>
      <div className="learn-intro">
        <p className="learn-category">{label}</p>
        <h1 ref={heading} tabIndex={-1}>
          {title}
        </h1>
        <p>{showPlayer ? copy.player : summary}</p>
        {path && <p className="learn-muted">{path.label}</p>}
      </div>
      {positionUpdated && (
        <p role="status" className="learn-notice">
          {pathCopy(locale).positionUpdated}
        </p>
      )}
      {path?.position &&
        (path.position.contentChanged ||
          path.position.lessonRevision !== revision) &&
        !initial.changed && (
          <p role="status" className="learn-notice">
            {pathCopy(locale).changed}
          </p>
        )}
      {initial.changed && (
        <p className="learn-notice" role="status">
          {copy.changed}
          {initial.variantRemoved && ` ${copy.variantRemoved}`}
        </p>
      )}
      {!showPlayer && (
        <div className="learn-case-pattern">
          <RecognitionDiagram diagram={data.data.diagram} />
          <div>
            <h2>{copy.recognize}</h2>
            <p>{lesson.text.recognition}</p>
          </div>
        </div>
      )}
      {data.variants.length > 1 && (
        <Choice
          label={copy.variant}
          value={variant.key}
          items={data.variants.map(({ variant }) => ({
            value: variant.key,
            label: variant.label,
          }))}
          onChange={(key) => {
            const next = data.variants.find((item) => item.variant.key === key);
            if (!next || next === selected) return;
            player.pause();
            setSelected(next);
            setPlayer(createPlayer(next.playable));
          }}
        />
      )}
      {showPlayer ? (
        <>
          <LessonPlayer
            key={variant.key}
            lesson={lesson}
            playable={playable}
            player={player}
            prelude={adjustment}
            action={pathActions}
            onPause={path ? () => checkpointPosition() : undefined}
          />
          {preparation}
        </>
      ) : (
        <>
          <section className="learn-case-algorithm" aria-label={copy.algorithm}>
            <p className="learn-notation">{displayMoves(variant.algorithm)}</p>
            <p className="learn-muted">{copy.stepCount(variant.moveCount)}</p>
            {variant.fingerTip && (
              <p>
                <strong>{copy.fingerTip}</strong> · {variant.fingerTip}
              </p>
            )}
          </section>
          {preparation}
          <Button ref={openButton} onClick={() => togglePlayer(true)}>
            {copy.openPlayer}
          </Button>
          {pathActions}
        </>
      )}
      <footer className="learn-case-footer">
        {!path && extra?.()}
        <p className="learn-muted">
          {copy.revision(date, revision)} · {credit.author} · {credit.license}
        </p>
        <Button
          variant="secondary"
          disabled
          aria-describedby="learn-practice-boundary"
        >
          <Icon name="timer" />
          {copy.practice}
        </Button>
        <p id="learn-practice-boundary" className="learn-muted">
          {copy.drillPending}
        </p>
      </footer>
    </article>
  );
}
