"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Button } from "@repo/ui/button";
import { Icon } from "@repo/ui/icon";
import { prepareLesson } from "./case.ts";
import type { PlayableCase } from "./case.ts";
import type {
  Lesson,
  LessonAccess,
  LessonLocale,
  LessonSource,
  PracticeIntent,
} from "./contract.ts";
import { learningCopy } from "./copy.ts";
import { LessonPlayer } from "./lesson-player.tsx";
import type { PlayerOptions } from "./lesson-player.tsx";
import { createPlayer } from "./player.ts";
import type { Player } from "./player.ts";
import { PracticeBrief } from "./practice-brief.tsx";

/** What a kept move belongs to. Another post or source starts over. */
type Visit = {
  key: string;
  originPostId: string | null;
  source: LessonSource;
};
type Opened = {
  /** Same case content keeps the same player, so language changes keep the step. */
  key: string;
  lesson: Lesson;
  playable: PlayableCase;
  player: Player;
  originPostId: string | null;
  visit: Visit;
};
type View =
  | { kind: "checking" }
  | { kind: "lesson" | "practice"; opened: Opened }
  | { kind: "gone" | "offline" | "failed" };

export type LessonScreenProps = PlayerOptions & {
  lessonId: string;
  revision: number;
  locale: LessonLocale;
  originPostId?: string | null;
  source: LessonSource;
  /** Boundary to reopen after practice. */
  initialStep?: number;
  /** Drills the host keeps on this device. They outlive lesson access. */
  localDrills?: number;
  onBack: () => void;
  onOpenPost: (postId: string) => void;
  onPractice: (intent: PracticeIntent, resume: { step: number }) => void;
};

const sameVisit = (a: Visit, b: Visit) =>
  a.key === b.key && a.originPostId === b.originPostId && a.source === b.source;

export function LessonScreen({
  lessonId,
  revision,
  locale,
  originPostId = null,
  source,
  initialStep = 0,
  localDrills = 0,
  onBack,
  onOpenPost,
  onPractice,
  ...options
}: LessonScreenProps) {
  const copy = learningCopy[locale];
  const key = `${lessonId}@${revision}`;
  const [shown, setView] = useState<View>({ kind: "checking" });
  // Never show one lesson under another lesson's address.
  const view: View =
    "opened" in shown && shown.opened.key !== key
      ? { kind: "checking" }
      : shown;
  const opened = useRef<Opened | null>(null);
  const pending = useRef<AbortController | null>(null);
  // Only a move number. It waits here, apart from the lesson, until a fresh
  // answer for the same visit.
  const resume = useRef<{ visit: Visit; step: number } | null>({
    visit: { key, originPostId, source },
    step: initialStep,
  });
  const heading = useRef<HTMLHeadingElement>(null);
  const refusal = useRef<HTMLElement>(null);
  const moveFocus = useRef(false);

  const open = useCallback(
    async (next: "lesson" | "practice") => {
      pending.current?.abort();
      const { signal } = (pending.current = new AbortController());
      let access: LessonAccess;
      try {
        access = await source.load(
          { id: lessonId, revision, locale, originPostId },
          signal,
        );
      } catch {
        access = { status: "failed" };
      }
      // A late answer never replaces a newer request.
      if (signal.aborted) return;
      if (access.status !== "available") {
        close(access.status === "gone");
        setView({ kind: access.status });
        return;
      }
      const { lesson } = access;
      const visit = { key, originPostId, source };
      try {
        if (
          lesson.id !== lessonId ||
          lesson.revision !== revision ||
          lesson.text.locale !== locale
        )
          throw new Error("The answer is for another lesson");
        const playable = prepareLesson(lesson);
        const kept = opened.current?.key === key ? opened.current : null;
        const player = kept?.player ?? createPlayer(playable);
        if (!kept && resume.current && sameVisit(resume.current.visit, visit))
          player.seek(Math.trunc(resume.current.step));
        resume.current = null;
        opened.current = {
          key,
          lesson,
          playable: kept?.playable ?? playable,
          player,
          originPostId: access.originPostId,
          visit,
        };
        // Focus inside the refused screen would leave with it. Elsewhere, such
        // as on Back or in the host, it stays where the learner put it.
        if (refusal.current?.contains(document.activeElement))
          moveFocus.current = true;
        setView({ kind: next, opened: opened.current });
      } catch {
        close(false);
        setView({ kind: "failed" });
      }

      /** Drops all lesson content. A retry may still need the move number. */
      function close(ended: boolean) {
        const last = opened.current;
        last?.player.release();
        opened.current = null;
        if (ended) resume.current = null;
        else if (last)
          resume.current = {
            visit: last.visit,
            step: last.player.getState().index,
          };
      }
    },
    [key, lessonId, locale, originPostId, revision, source],
  );

  // Opens on mount and again for another language, keeping the current view.
  const current = useRef<"lesson" | "practice">("lesson");
  useEffect(() => {
    void open(current.current);
    return () => pending.current?.abort();
  }, [open]);

  useEffect(() => {
    if (view.kind === "lesson" || view.kind === "practice")
      current.current = view.kind;
    if (!moveFocus.current || view.kind === "checking") return;
    moveFocus.current = false;
    heading.current?.focus();
  }, [view.kind]);

  useEffect(() => () => opened.current?.player.release(), []);

  useEffect(() => {
    if (view.kind !== "offline") return;
    const retry = () => void open("lesson");
    addEventListener("online", retry);
    return () => removeEventListener("online", retry);
  }, [open, view.kind]);

  /** Always asks the source again before showing the lesson. */
  function recheck() {
    moveFocus.current = true;
    current.current = "lesson";
    setView({ kind: "checking" });
    void open("lesson");
  }

  const header = (title: ReactNode) => (
    <header className="learn-header">
      <Button variant="quiet" aria-label={copy.back} onClick={onBack}>
        <Icon name="back" />
      </Button>
      <span>{title}</span>
    </header>
  );
  const isOpen = view.kind === "lesson" || view.kind === "practice";
  const postId = isOpen ? view.opened.originPostId : null;
  const origin = useMemo(() => {
    if (!originPostId) return null;
    return postId ? (
      <Button
        className="learn-origin"
        variant="quiet"
        onClick={() => onOpenPost(postId)}
      >
        <Icon name="back" />
        {copy.origin}
      </Button>
    ) : (
      <p className="learn-origin-gone">
        <Icon name="info" />
        {copy.originGone}
      </p>
    );
  }, [copy, onOpenPost, originPostId, postId]);

  if (view.kind === "checking")
    return (
      <div className="learn-screen" lang={locale}>
        {header(copy.learn)}
        <main className="learn-state">
          <p role="status">{copy.loading}</p>
        </main>
      </div>
    );

  if (view.kind !== "lesson" && view.kind !== "practice") {
    const text = {
      gone: [copy.goneTitle, copy.gone],
      offline: [copy.offlineTitle, copy.offline],
      failed: [copy.failedTitle, copy.failed],
    }[view.kind];
    return (
      <div className="learn-screen" lang={locale}>
        {header(copy.learn)}
        <main ref={refusal} className="learn-state">
          <Icon
            name={
              view.kind === "gone"
                ? "lock"
                : view.kind === "offline"
                  ? "offline"
                  : "error"
            }
          />
          <h1 ref={heading} tabIndex={-1}>
            {text[0]}
          </h1>
          <p>{text[1]}</p>
          {localDrills > 0 && <p>{copy.history(localDrills)}</p>}
          {view.kind === "gone" ? (
            <Button onClick={onBack}>{copy.back}</Button>
          ) : (
            <Button onClick={recheck}>{copy.retry}</Button>
          )}
        </main>
      </div>
    );
  }

  const { lesson, playable, player } = view.opened;
  const { text } = lesson;
  if (view.kind === "practice")
    return (
      <div className="learn-screen" lang={locale}>
        {header(copy.learn)}
        <main className="learn-main">
          <p className="learn-category">{text.category}</p>
          <h1 ref={heading} tabIndex={-1}>
            {copy.practiceTitle(text.title)}
          </h1>
          <PracticeBrief
            lesson={lesson}
            playable={playable}
            originPostId={view.opened.originPostId}
            onReturn={recheck}
            onPractice={(intent) =>
              onPractice(intent, { step: player.getState().index })
            }
          />
        </main>
      </div>
    );

  return (
    <div className="learn-screen" lang={locale}>
      {header(copy.learn)}
      <main className="learn-main learn-lesson">
        <div className="learn-intro">
          <p className="learn-category">{text.category}</p>
          <h1 ref={heading} tabIndex={-1}>
            {text.title}
          </h1>
          <p>{text.summary}</p>
        </div>
        <LessonPlayer
          lesson={lesson}
          playable={playable}
          player={player}
          action={
            <Button
              className="learn-cta"
              onClick={() => {
                player.pause();
                moveFocus.current = true;
                setView({ kind: "practice", opened: view.opened });
              }}
            >
              <Icon name="timer" />
              {copy.practice}
            </Button>
          }
          {...options}
        />
        <div className="learn-notes">
          <h2>{copy.recognize}</h2>
          <p>{text.recognition}</p>
          <h2>{copy.grip}</h2>
          <p>{text.grip}</p>
          {origin}
        </div>
      </main>
    </div>
  );
}
