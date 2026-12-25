import { useLayoutEffect, useRef } from "react";
import { Button } from "@repo/ui/button";
import type { Locale } from "../../lib/i18n.ts";
import type { LearnMark, LessonViewer } from "./generated/catalog.ts";
import { pathCopy } from "./path-copy.ts";
import type { LearnProgressControls } from "./use-learn-progress.ts";

export function ProgressFeedback({
  progress,
  locale,
  online,
}: {
  progress: LearnProgressControls;
  locale: Locale;
  online: boolean;
}) {
  const copy = pathCopy(locale);
  const { message } = progress;
  const retryable = message === "offline" || message === "uncertain";
  const notice = useRef<HTMLParagraphElement>(null);
  const restoreFocus = useRef(false);
  useLayoutEffect(() => {
    if (restoreFocus.current && document.activeElement === document.body) {
      restoreFocus.current = false;
      notice.current?.focus();
    }
  }, [message]);
  return (
    <div
      className={
        message
          ? "learn-notice learn-progress-feedback"
          : "learn-progress-feedback"
      }
    >
      <p ref={notice} tabIndex={-1} role="status">
        {message &&
          (message === "withdrawn" ? copy.withdrawnDetail : copy[message])}
      </p>
      {retryable && (
        <div className="learn-pagination">
          <Button
            aria-disabled={!online}
            onClick={() => {
              if (!online) return;
              restoreFocus.current = true;
              progress.retry();
            }}
          >
            {copy.retry}
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              restoreFocus.current = true;
              progress.discard();
            }}
          >
            {copy.discard}
          </Button>
        </div>
      )}
    </div>
  );
}

export function CaseMark({
  lessonId,
  viewer,
  available,
  progress,
  locale,
}: {
  lessonId: string;
  viewer: LessonViewer;
  available: boolean;
  progress: LearnProgressControls;
  locale: Locale;
}) {
  const copy = pathCopy(locale);
  const labels = [
    { mark: null, label: copy.unmarked },
    { mark: "LEARNING", label: copy.learning },
    { mark: "LEARNED", label: copy.learned },
  ] satisfies { mark: LearnMark | null; label: string }[];
  if (!available && !viewer.mark) return null;
  return (
    <fieldset className="learn-mark">
      <legend>{copy.caseMark}</legend>
      <div className="learn-pagination">
        {labels.map(({ mark, label }) => {
          const selected = viewer.mark === mark;
          const disabled =
            progress.blocked || selected || (!available && mark !== null);
          return (
            <Button
              key={label}
              variant="secondary"
              aria-pressed={selected}
              aria-disabled={disabled}
              onClick={() => {
                if (!disabled)
                  progress.submit({
                    kind: "mark",
                    input: {
                      lessonId,
                      expectedRevision: viewer.revision,
                      mark,
                    },
                  });
              }}
            >
              {label}
            </Button>
          );
        })}
      </div>
    </fieldset>
  );
}
