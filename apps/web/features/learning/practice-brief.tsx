"use client";

import { useState } from "react";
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
      <div className="learn-hint" role="status">
        {assisted && (
          <>
            <p className="learn-notation" translate="no">
              {displayMoves(lesson.solution)}
            </p>
            <p>{copy.assisted}</p>
          </>
        )}
      </div>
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
