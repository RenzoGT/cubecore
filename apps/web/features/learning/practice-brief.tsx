"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@repo/ui/button";
import { Icon } from "@repo/ui/icon";
import { displayMoves } from "./case.ts";
import type { PlayableCase } from "./case.ts";
import type { Lesson, PracticeIntent } from "./contract.ts";
import { learningCopy } from "./copy.ts";
import { CubeDiagram } from "./cube-diagram.tsx";

/** Shows the exact setup, then hands a drill to the host. It records nothing. */
export function PracticeBrief({
  lesson,
  playable,
  originPostId,
  onPractice,
  onReturn,
}: {
  lesson: Lesson;
  playable: PlayableCase;
  originPostId: string | null;
  onPractice: (intent: PracticeIntent) => void;
  onReturn: () => void;
}) {
  const copy = learningCopy[lesson.text.locale];
  const [assisted, setAssisted] = useState(false);
  const solution = useRef<HTMLDivElement>(null);
  const id = useId();
  // The button that reveals the solution leaves, so focus goes to what it
  // revealed. The next stop is the main action.
  useEffect(() => {
    if (assisted) solution.current?.focus();
  }, [assisted]);
  return (
    <section className="learn-practice">
      <p>{copy.practiceIntro}</p>
      <figure className="learn-pattern">
        <CubeDiagram
          playable={playable}
          index={0}
          label={`${copy.startPattern}. ${lesson.text.recognition}`}
        />
        <figcaption>{copy.startPattern}</figcaption>
      </figure>
      <h2>{copy.setup}</h2>
      <p>
        {lesson.text.grip} {copy.setupHelp}
      </p>
      <p className="learn-notation" translate="no">
        {displayMoves(lesson.setup)}
      </p>
      {assisted && (
        <div
          ref={solution}
          className="learn-hint"
          role="group"
          aria-label={copy.solution}
          aria-describedby={`${id}-moves ${id}-assisted`}
          tabIndex={-1}
        >
          <p id={`${id}-moves`} className="learn-notation" translate="no">
            {displayMoves(lesson.solution)}
          </p>
          <p id={`${id}-assisted`}>{copy.assisted}</p>
        </div>
      )}
      <div className="learn-actions">
        {!assisted && (
          <Button variant="secondary" onClick={() => setAssisted(true)}>
            <Icon name="eye" />
            {copy.hint}
          </Button>
        )}
        <Button
          onClick={() =>
            onPractice({
              kind: "drill",
              lessonId: lesson.id,
              revision: lesson.revision,
              variant: lesson.variant,
              event: lesson.event,
              setup: lesson.setup,
              orientation: lesson.orientation,
              assisted,
              originPostId,
            })
          }
        >
          <Icon name="timer" />
          {copy.begin}
        </Button>
        <Button variant="quiet" onClick={onReturn}>
          {copy.backToLesson}
        </Button>
      </div>
      <div className="learn-regular">
        <Button
          variant="quiet"
          onClick={() => onPractice({ kind: "regular", event: "333" })}
        >
          {copy.regular}
        </Button>
        <p>{copy.regularHelp}</p>
      </div>
    </section>
  );
}
