"use client";

import { useCallback, useState } from "react";
import { Badge } from "./badge";
import { Button } from "./button";
import { Icon } from "./icon";

export type PostResult = {
  time: string;
  event: string;
} & (
  | { source: "timer" | "manual" }
  | { source: "wca"; sourceUrl: string; date: string; dateLabel: string }
);

type Video = {
  src: string;
  poster?: string;
  captions?: { src: string; label: string; language: string };
};

type Action = {
  label: string;
  onClick: () => void;
  count?: string;
  pressed?: boolean;
};

export function Post({
  author,
  published,
  caption,
  video,
  result,
  labels,
  actions,
}: {
  author: { name: string; initials: string };
  published: { dateTime: string; label: string };
  caption: string;
  video?: Video;
  result?: PostResult;
  labels: {
    solve: string;
    timer: string;
    manual: string;
    wca: string;
    video: string;
  };
  actions?: Partial<Record<"heart" | "comment" | "share" | "bookmark", Action>>;
}) {
  const [playing, setPlaying] = useState(false);
  const focusVideo = useCallback((element: HTMLVideoElement | null) => {
    element?.focus();
  }, []);

  return (
    <article className="cc-post" aria-label={author.name}>
      <header className="cc-post-author">
        <span className="cc-avatar" aria-hidden="true">
          {author.initials}
        </span>
        <div>
          <strong>{author.name}</strong>
          <p>
            {result?.event && <>{result.event} · </>}
            <time dateTime={published.dateTime}>{published.label}</time>
          </p>
        </div>
      </header>
      {video && (
        <div className="cc-post-media">
          {playing ? (
            <video
              ref={focusVideo}
              autoPlay
              controls
              playsInline
              src={video.src}
              poster={video.poster}
              aria-label={labels.video}
              tabIndex={0}
            >
              {video.captions && (
                <track
                  kind="captions"
                  src={video.captions.src}
                  srcLang={video.captions.language}
                  label={video.captions.label}
                />
              )}
            </video>
          ) : (
            <button
              className="cc-post-play"
              type="button"
              aria-label={labels.video}
              onClick={() => setPlaying(true)}
            >
              {video.poster && <img src={video.poster} alt="" />}
              <span>
                <Icon name="play" />
              </span>
            </button>
          )}
          {result?.event && result.time && (
            <Badge kind="solve">{labels.solve}</Badge>
          )}
        </div>
      )}
      {result && (
        <div className="cc-post-result">
          <strong>{result.time}</strong>
          <Badge kind={result.source}>{labels[result.source]}</Badge>
          {result.source === "wca" && (
            <a href={result.sourceUrl}>
              <time dateTime={result.date}>{result.dateLabel}</time>
            </a>
          )}
        </div>
      )}
      <p className="cc-post-caption">{caption}</p>
      {actions && (
        <footer className="cc-post-actions">
          {(["heart", "comment", "share", "bookmark"] as const).map((kind) => {
            const action = actions[kind];
            if (!action) return null;

            return (
              <Button
                key={kind}
                variant="quiet"
                aria-label={action.label}
                aria-pressed={action.pressed}
                onClick={action.onClick}
              >
                <Icon name={kind} />
                {action.count && <span aria-hidden="true">{action.count}</span>}
              </Button>
            );
          })}
        </footer>
      )}
    </article>
  );
}
