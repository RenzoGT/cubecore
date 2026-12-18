import { useEffect, useRef, useState } from "react";
import { Button } from "@repo/ui/button";
import { Icon } from "@repo/ui/icon";
import sune from "../../../../docs/architecture/fixtures/sune-facelets.json";
import { productPaths } from "./destinations";
import type { ProductCopy } from "./product-copy";

const moves = sune.solution.split(" ").map((move) => move.replace("'", "′"));
const faces = ["U", "L", "F", "R", "B", "D"] as const;
const lessonKeys = ["ArrowLeft", "ArrowRight", "Home", "End", "Space"] as const;
type LessonKey = (typeof lessonKeys)[number];

function CubeStage({
  step,
  copy,
  fallback,
  onKey,
}: {
  step: number;
  copy: ProductCopy;
  fallback: boolean;
  onKey?: (key: LessonKey) => void;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [renderer, setRenderer] = useState<"loading" | "ready" | "unavailable">(
    "loading",
  );
  const staticView = fallback || renderer === "unavailable";
  const pose = sune.states[step] ?? sune.states[0]!;
  const count = step === moves.length ? copy.complete : copy.step(step + 1);

  useEffect(() => {
    function receive(event: MessageEvent) {
      if (
        event.origin !== location.origin ||
        event.source !== frame.current?.contentWindow
      )
        return;
      if (event.data === "cubecore-cube-ready") setRenderer("ready");
      if (event.data === "cubecore-cube-unavailable")
        setRenderer("unavailable");
      if (renderer === "ready" && lessonKeys.includes(event.data?.lessonKey))
        onKey?.(event.data.lessonKey);
    }
    addEventListener("message", receive);
    return () => removeEventListener("message", receive);
  }, [onKey, renderer]);

  useEffect(() => {
    if (renderer === "ready") {
      frame.current?.contentWindow?.postMessage({ step }, location.origin);
    }
  }, [renderer, step]);

  return (
    <div className="product-cube-stage">
      <p className="product-step-count" role="status">
        {count}
      </p>
      {staticView ? (
        <>
          <div className="product-cube-net" aria-hidden="true">
            {faces.map((face) => (
              <div key={face} className="product-cube-face" data-face={face}>
                {Array.from(pose[face], (color, index) => (
                  <i key={index} data-sticker={color} />
                ))}
              </div>
            ))}
          </div>
          <p className="product-static-note">{copy.fallback}</p>
        </>
      ) : (
        <iframe
          ref={frame}
          src="/cube-stage?inspect"
          title={copy.cube}
          data-renderer={renderer}
        />
      )}
    </div>
  );
}

export function SuneLesson({
  copy,
  step,
  onStep,
  fallback,
  practicing,
  onNavigate,
}: {
  copy: ProductCopy;
  step: number;
  onStep: (step: number) => void;
  fallback: boolean;
  practicing: boolean;
  onNavigate: (path: string) => void;
}) {
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [reduced, setReduced] = useState(
    () => matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const strip = useRef<HTMLDivElement>(null);
  const current = moves[step];

  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    function change() {
      setReduced(media.matches);
      if (media.matches) setPlaying(false);
    }
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, []);

  useEffect(() => {
    if (!playing || practicing || reduced) return;
    const advance = setTimeout(() => {
      onStep(Math.min(step + 1, moves.length));
      if (step >= moves.length - 1) setPlaying(false);
    }, 700 / speed);
    return () => clearTimeout(advance);
  }, [onStep, playing, practicing, reduced, speed, step]);

  useEffect(() => {
    if (practicing) return;
    const active = strip.current?.querySelector<HTMLElement>(
      "[aria-current=step]",
    );
    if (!active || !strip.current) return;
    const row = strip.current;
    const rowBounds = row.getBoundingClientRect();
    const activeBounds = active.getBoundingClientRect();
    if (
      activeBounds.right > rowBounds.right ||
      activeBounds.left < rowBounds.left
    ) {
      row.scrollLeft += activeBounds.left - rowBounds.left;
    }
  }, [step, practicing]);

  function select(index: number) {
    setPlaying(false);
    onStep(index);
  }

  function togglePlayback() {
    if (reduced) {
      select(step === moves.length ? 0 : step + 1);
      return;
    }
    if (step === moves.length) onStep(0);
    setPlaying(!playing);
  }

  function handleCubeKey(key: LessonKey) {
    switch (key) {
      case "ArrowLeft":
        select(Math.max(0, step - 1));
        break;
      case "ArrowRight":
        select(Math.min(moves.length, step + 1));
        break;
      case "Home":
        select(0);
        break;
      case "End":
        select(moves.length);
        break;
      case "Space":
        togglePlayback();
        break;
    }
  }

  return (
    <section
      className="product-pad product-lesson"
      aria-label={practicing ? copy.practiceTitle : "Sune"}
    >
      <div>
        <small>3×3 / OLL / Sune</small>
        <h2>{practicing ? copy.practiceTitle : "Sune"}</h2>
        <p>{practicing ? copy.practiceIntro : copy.suneIntro}</p>
      </div>
      <CubeStage
        step={practicing ? 0 : step}
        copy={copy}
        fallback={fallback}
        onKey={practicing ? undefined : handleCubeKey}
      />
      {practicing ? (
        <>
          <p className="product-notation">{sune.setup.replaceAll("'", "′")}</p>
          <Button onClick={() => onNavigate(productPaths.learn)}>
            {copy.resume}
          </Button>
        </>
      ) : (
        <>
          <div className="product-moves" ref={strip}>
            {moves.map((move, index) => (
              <Button
                key={index}
                variant={step === index ? "primary" : "secondary"}
                aria-current={step === index ? "step" : undefined}
                aria-label={`${copy.step(index + 1)}, ${move}`}
                onClick={() => select(index)}
              >
                {move}
              </Button>
            ))}
          </div>
          <input
            type="range"
            className="product-progress"
            aria-label="Sune"
            aria-valuetext={current ? copy.step(step + 1) : copy.complete}
            min={0}
            max={moves.length}
            value={step}
            onChange={(event) => select(event.currentTarget.valueAsNumber)}
          />
          <div className="product-transport">
            <Button
              variant="quiet"
              aria-label={copy.rewind}
              onClick={() => select(0)}
            >
              <Icon name="restart" />
            </Button>
            <Button
              variant="quiet"
              aria-label={copy.previous}
              disabled={step === 0}
              onClick={() => select(step - 1)}
            >
              <Icon name="previous" />
            </Button>
            <Button
              aria-label={
                reduced ? copy.next : playing ? copy.pause : copy.play
              }
              onClick={togglePlayback}
            >
              <Icon name={playing && !reduced ? "pause" : "play"} />
            </Button>
            <Button
              variant="quiet"
              aria-label={copy.next}
              disabled={step === moves.length}
              onClick={() => select(step + 1)}
            >
              <Icon name="next" />
            </Button>
            <select
              aria-label={copy.speed}
              value={speed}
              disabled={reduced}
              onChange={(event) => setSpeed(Number(event.currentTarget.value))}
            >
              <option value="0.5">½×</option>
              <option value="1">1×</option>
              <option value="2">2×</option>
            </select>
          </div>
          <div className="product-instruction">
            <strong>{current ?? <Icon name="check" />}</strong>
            <div>
              <b>
                {current
                  ? current.startsWith("R")
                    ? copy.rightFace
                    : copy.upperFace
                  : copy.complete}
              </b>
              {current && (
                <p>
                  {current.endsWith("2")
                    ? copy.halfTurn
                    : current.endsWith("′")
                      ? copy.counterclockwise
                      : copy.clockwise}
                </p>
              )}
            </div>
          </div>
          <Button
            onClick={() => {
              setPlaying(false);
              onNavigate(productPaths.practice);
            }}
          >
            <Icon name="timer" />
            {copy.practice}
          </Button>
        </>
      )}
    </section>
  );
}
