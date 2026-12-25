"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import type { CSSProperties, ReactNode } from "react";
import { Button } from "@repo/ui/button";
import { Choice } from "@repo/ui/choice";
import { Icon } from "@repo/ui/icon";
import {
  prefersReducedMotion,
  subscribeReducedMotion,
} from "@repo/ui/motion/preference";
import type { PlayableCase } from "./case.ts";
import type { Lesson } from "./contract.ts";
import { describeMove, learningCopy } from "./copy.ts";
import { CubeDiagram } from "./cube-diagram.tsx";
import { CubeStage, loadCubeRenderer } from "./cube-stage.tsx";
import { SPEEDS } from "./player.ts";
import type { Player, Speed } from "./player.ts";
import type { RendererModule, Stage } from "./renderer/stage.ts";

export type PlayerOptions = {
  /** `diagram` keeps the static drawings, for economy or tests. */
  renderer?: "auto" | "diagram";
  loadRenderer?: () => Promise<RendererModule>;
  /** Diagnostics and tests. */
  onStage?: (stage: Stage | null) => void;
};

export function LessonPlayer({
  lesson,
  playable,
  player,
  renderer = "auto",
  loadRenderer = loadCubeRenderer,
  onStage,
  prelude,
  action,
  onPause,
}: PlayerOptions & {
  lesson: Lesson;
  playable: PlayableCase;
  player: Player;
  /** Any preparation done before the numbered moves. */
  prelude?: ReactNode;
  /** Main action, right below the current move. */
  action?: ReactNode;
  onPause?: () => void;
}) {
  const copy = learningCopy[lesson.text.locale];
  const endpoint = lesson.goal === "last-layer-oriented" ? copy.oriented : copy.complete;
  const { turns } = playable;
  const state = useSyncExternalStore(
    player.subscribe,
    player.getState,
    player.getState,
  );
  const reduced = useSyncExternalStore(
    subscribeReducedMotion,
    prefersReducedMotion,
    () => false,
  );
  const [available, setAvailable] = useState(true);
  const discrete = reduced || !available;
  const strip = useRef<HTMLOListElement>(null);
  const progress = useRef<HTMLInputElement>(null);
  const { index } = state;
  const complete = index === turns.length;
  const turn = turns[index];
  const move = turn && describeMove(copy, turn.info);
  const part = lesson.steps.findIndex(([, to]) => index < to);
  const partText = lesson.text.steps[part];
  const caption = complete ? endpoint : copy.step(index + 1, turns.length);

  useEffect(() => player.setReduced(discrete), [discrete, player]);

  // The slider follows every frame without rendering the component again.
  useEffect(() => {
    function follow() {
      const input = progress.current;
      if (!input) return;
      input.value = String(player.getPosition());
      input.style.setProperty(
        "--position",
        String(player.getPosition() / turns.length),
      );
    }
    follow();
    return player.onFrame(follow);
  }, [player, turns.length]);

  // Keep the active move visible without scrolling the page.
  useEffect(() => {
    const row = strip.current;
    const active = row?.querySelector("[aria-current=step]");
    if (!row || !active) return;
    const bounds = row.getBoundingClientRect();
    const { left, right } = active.getBoundingClientRect();
    if (left < bounds.left) row.scrollLeft += left - bounds.left - 8;
    else if (right > bounds.right) row.scrollLeft += right - bounds.right + 8;
  }, [index]);

  const togglePlay = useCallback(() => {
    if (player.getState().playing) {
      player.pause();
      onPause?.();
    } else player.play();
  }, [player, onPause]);

  const playLabel = state.playing
    ? copy.pause
    : complete
      ? copy.replay
      : discrete
        ? copy.advance
        : copy.play;
  const settled = !state.playing && !state.moving;
  const [announcement, setAnnouncement] = useState("");
  const spoken = complete
    ? endpoint
    : `${caption}. ${turn!.label}. ${move!.face}. ${move!.action}`;
  if (settled && announcement !== spoken) setAnnouncement(spoken);

  return (
    <section className="learn-player" aria-label={copy.algorithm}>
      <CubeStage
        playable={playable}
        player={player}
        index={index}
        copy={copy}
        caption={caption}
        enabled={renderer === "auto"}
        loadRenderer={loadRenderer}
        onAvailable={setAvailable}
        onStage={onStage}
        onTogglePlay={togglePlay}
      />
      <div className="learn-controls">
        {prelude}
        <ol className="learn-moves" ref={strip}>
          {turns.map(({ label }, at) => (
            <li key={at}>
              <button
                type="button"
                aria-current={at === index ? "step" : undefined}
                aria-label={`${copy.step(at + 1, turns.length)}, ${label}`}
                data-done={at < index || undefined}
                onClick={() => player.seek(at)}
              >
                {label}
              </button>
            </li>
          ))}
        </ol>
        <input
          ref={progress}
          type="range"
          className="learn-progress"
          aria-label={copy.position}
          aria-valuetext={caption}
          min={0}
          max={turns.length}
          step="any"
          defaultValue={0}
          onChange={(event) => {
            const value = event.currentTarget.valueAsNumber;
            player.seek(discrete ? Math.round(value) : value);
          }}
          onKeyDown={(event) => {
            const keys: Record<string, () => void> = {
              ArrowLeft: player.previous,
              ArrowDown: player.previous,
              ArrowRight: player.next,
              ArrowUp: player.next,
              Home: () => player.seek(0),
              End: () => player.seek(turns.length),
            };
            const run = keys[event.key];
            if (!run || event.altKey || event.ctrlKey || event.metaKey) return;
            event.preventDefault();
            run();
          }}
          style={{ "--position": 0 } as CSSProperties}
        />
        <div className="learn-transport">
          <Button
            variant="quiet"
            aria-label={copy.start}
            title={copy.start}
            disabled={index === 0 && !state.partial}
            onClick={() => player.seek(0)}
          >
            <Icon name="restart" />
          </Button>
          <Button
            variant="quiet"
            aria-label={copy.previous}
            title={copy.previous}
            disabled={index === 0 && !state.partial}
            onClick={player.previous}
          >
            <Icon name="previous" />
          </Button>
          <Button
            className="learn-play"
            aria-label={playLabel}
            title={playLabel}
            onClick={togglePlay}
          >
            <Icon
              name={
                state.playing
                  ? "pause"
                  : complete
                    ? "restart"
                    : discrete
                      ? "right"
                      : "play"
              }
            />
          </Button>
          <Button
            variant="quiet"
            aria-label={copy.next}
            title={copy.next}
            disabled={complete}
            onClick={player.next}
          >
            <Icon name="next" />
          </Button>
          <Choice
            compact
            label={copy.speed}
            value={String(state.speed)}
            disabled={discrete}
            onChange={(value) => player.setSpeed(Number(value) as Speed)}
            items={SPEEDS.map((speed) => ({
              value: String(speed),
              label: `${speed === 0.5 ? "½" : speed}×`,
            }))}
          />
        </div>
        <div className="learn-instruction">
          <strong aria-hidden="true">
            {turn ? turn.label : <Icon name="check" />}
          </strong>
          <div>
            <b>{move ? move.face : endpoint}</b>
            <p>{move ? move.action : copy.completeDetail}</p>
          </div>
        </div>
        {action}
        {partText && (
          <div className="learn-part">
            <small>{copy.part(part + 1, lesson.steps.length)}</small>
            <b>{partText.title}</b>
            <p>{partText.body}</p>
          </div>
        )}
        <p className="cc-sr-only" role="status">
          {announcement}
        </p>
      </div>
      <StepDrawings
        key={String(discrete)}
        lesson={lesson}
        playable={playable}
        open={discrete}
        endpoint={endpoint}
      />
    </section>
  );
}

/** All moves as still drawings. Open by default when nothing is animated. */
function StepDrawings({
  lesson,
  playable,
  open: initial,
  endpoint,
}: {
  lesson: Lesson;
  playable: PlayableCase;
  open: boolean;
  endpoint: string;
}) {
  const copy = learningCopy[lesson.text.locale];
  const [open, setOpen] = useState(initial);
  return (
    <details
      className="learn-drawings"
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>
        {copy.diagrams}
        <Icon name="chevron" />
      </summary>
      {open && (
        <ol>
          {playable.turns.map((turn, index) => {
            const { face, action } = describeMove(copy, turn.info);
            return (
              <li key={index}>
                <CubeDiagram playable={playable} index={index} arrow />
                <div>
                  <small>{copy.step(index + 1, playable.turns.length)}</small>
                  <strong>{turn.label}</strong>
                  <b>{face}</b>
                  <p>{action}</p>
                </div>
              </li>
            );
          })}
          <li>
            <CubeDiagram playable={playable} index={playable.turns.length} />
            <div>
              <strong>
                <Icon name="check" />
              </strong>
              <b>{endpoint}</b>
            </div>
          </li>
        </ol>
      )}
    </details>
  );
}
