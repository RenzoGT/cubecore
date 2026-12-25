"use client";

import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { Button } from "@repo/ui/button";
import { Icon } from "@repo/ui/icon";
import { CubeDiagram } from "./cube-diagram.tsx";
import type { PlayableCase } from "./case.ts";
import type { LearningCopy } from "./copy.ts";
import type { Player } from "./player.ts";
import { mountStage } from "./renderer/stage.ts";
import type { RendererModule, Stage, StageStatus } from "./renderer/stage.ts";

/** Separate chunk. Only a mounted lesson requests it. */
export const loadCubeRenderer = (): Promise<RendererModule> =>
  import("./renderer/cube-renderer.ts");

const KEY_ORBIT = Math.PI / 12;

export function CubeStage({
  playable,
  player,
  index,
  copy,
  caption,
  enabled,
  loadRenderer,
  onAvailable,
  onStage,
  onTogglePlay,
}: {
  playable: PlayableCase;
  player: Player;
  index: number;
  copy: LearningCopy;
  caption: string;
  /** False keeps the static drawings and never loads the renderer. */
  enabled: boolean;
  loadRenderer: () => Promise<RendererModule>;
  /** Reports whether turns can be animated. */
  onAvailable: (available: boolean) => void;
  onStage?: (stage: Stage | null) => void;
  onTogglePlay: () => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<StageStatus>("loading");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!enabled) {
      onAvailable(false);
      return;
    }
    const stage = mountStage({
      host: host.current!,
      playable,
      player,
      load: loadRenderer,
      onStatus(next) {
        setStatus(next);
        onAvailable(next === "ready" || next === "loading");
      },
    });
    onStage?.(stage);
    return () => {
      onStage?.(null);
      stage.dispose();
    };
  }, [attempt, enabled, loadRenderer, onAvailable, onStage, playable, player]);

  const live = enabled && status === "ready";
  const failed = !enabled || status === "lost" || status === "unavailable";

  function handleKey(event: KeyboardEvent) {
    if (
      event.target !== event.currentTarget ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey
    )
      return;
    const orbit: Record<string, [number, number]> = {
      ArrowLeft: [-KEY_ORBIT, 0],
      ArrowRight: [KEY_ORBIT, 0],
      ArrowUp: [0, -KEY_ORBIT],
      ArrowDown: [0, KEY_ORBIT],
    };
    const turn = event.shiftKey ? orbit[event.key] : undefined;
    if (turn) player.orbit(...turn);
    else if (event.shiftKey) return;
    else if (event.key === "ArrowLeft") player.previous();
    else if (event.key === "ArrowRight") player.next();
    else if (event.key === "Home") player.seek(0);
    else if (event.key === "End") player.seek(playable.turns.length);
    else if (event.key === " ") {
      if (!event.repeat) onTogglePlay();
    } else return;
    event.preventDefault();
  }

  return (
    <div className="learn-stage" data-renderer={enabled ? status : "off"}>
      <div
        className="learn-cube"
        role="group"
        tabIndex={0}
        aria-label={copy.cube}
        aria-description={live ? copy.cubeHelp : undefined}
        onKeyDown={handleKey}
        onDoubleClick={() => player.resetView()}
      >
        <div className="learn-canvas" ref={host} data-live={live} />
        {!live && (
          <CubeDiagram playable={playable} index={index} arrow={failed} />
        )}
      </div>
      <p className="learn-caption">{caption}</p>
      {live && (
        <div className="learn-view-tools">
          <span aria-hidden="true">{copy.dragHint}</span>
          <Button
            variant="quiet"
            aria-label={copy.turnView}
            title={copy.turnView}
            onClick={() => player.turnView(1)}
          >
            <svg
              className="cc-icon"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M16 15.4c3-.6 5-1.9 5-3.4 0-2.2-4-4-9-4s-9 1.8-9 4c0 2 3.2 3.6 7.5 3.95M8 13l3 3-3 3" />
            </svg>
          </Button>
          <Button
            variant="quiet"
            aria-label={copy.resetView}
            title={copy.resetView}
            onClick={() => player.resetView()}
          >
            <Icon name="cube" />
          </Button>
        </div>
      )}
      {failed && (
        <div className="learn-stage-note">
          <p role="status">{status === "lost" ? copy.lost : copy.fallback}</p>
          {enabled && (
            <Button
              variant="quiet"
              onClick={() => setAttempt((value) => value + 1)}
            >
              {copy.retry3d}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
