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

type Opened = {
  /** Same case content keeps the same player, so language changes keep the step. */
  key: string;
  lesson: Lesson;
  playable: PlayableCase;
  player: Player;
  originPostId: string | null;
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
  const startStep = useRef(initialStep);
  const heading = useRef<HTMLHeadingElement>(null);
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
        opened.current?.player.release();
        // Nothing from an unconfirmed lesson stays in memory.
        opened.current = null;
        setView({ kind: access.status });
        return;
      }
      const { lesson } = access;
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
        if (!kept) player.seek(Math.trunc(startStep.current));
        startStep.current = 0;
        opened.current = {
          key,
          lesson,
          playable: kept?.playable ?? playable,
          player,
          originPostId: access.originPostId,
        };
        setView({ kind: next, opened: opened.current });
      } catch {
        opened.current?.player.release();
        opened.current = null;
        setView({ kind: "failed" });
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
        <main className="learn-state">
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
