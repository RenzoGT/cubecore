"use client";

import { useId } from "react";
import { LoadingMark } from "./cube-loader";
import { Button } from "./button";
import { Icon } from "./icon";

type NoticeTone = "info" | "offline" | "success" | "error" | "loading";
const noticeIcons = {
  info: "info",
  offline: "offline",
  success: "success",
  error: "error",
} as const;

export function Notice({
  tone,
  title,
  detail,
  live = false,
}: {
  tone: NoticeTone;
  title: string;
  detail?: string;
  live?: boolean;
}) {
  return (
    <div
      className="cc-notice"
      data-tone={tone}
      role={live ? (tone === "error" ? "alert" : "status") : undefined}
    >
      {/* One persistent mark: the 400 ms threshold and solved exit carry
          across a change of tone, while the text updates at once. */}
      <LoadingMark
        active={tone === "loading"}
        icon={tone === "loading" ? null : <Icon name={noticeIcons[tone]} />}
      />
      <div>
        <strong>{title}</strong>
        {detail && <p>{detail}</p>}
      </div>
    </div>
  );
}

type UploadState =
  | { status: "uploading"; percent?: number; percentLabel?: string }
  | { status: "processing" | "ready" }
  | { status: "error"; retry?: { label: string; onClick: () => void } };

export function UploadProgress({
  state,
  title,
  detail,
}: {
  state: UploadState;
  title: string;
  detail?: string;
}) {
  const id = useId();
  const percent =
    state.status === "uploading" && Number.isFinite(state.percent)
      ? Math.max(0, Math.min(100, state.percent!))
      : undefined;

  return (
    <div className="cc-upload">
      {state.status === "uploading" ? (
        <>
          <div className="cc-upload-label">
            <label htmlFor={id}>{title}</label>
            {percent !== undefined && (
              <span aria-hidden="true">
                {state.percentLabel ?? `${percent}%`}
              </span>
            )}
          </div>
          <progress
            id={id}
            max={100}
            value={percent}
            aria-describedby={detail ? `${id}-detail` : undefined}
          />
          {detail && <p id={`${id}-detail`}>{detail}</p>}
        </>
      ) : (
        <Notice
          tone={
            state.status === "processing"
              ? "loading"
              : state.status === "ready"
                ? "success"
                : "error"
          }
          title={title}
          detail={detail}
          live
        />
      )}
      {state.status === "error" && state.retry && (
        <Button variant="secondary" onClick={state.retry.onClick}>
          {state.retry.label}
        </Button>
      )}
    </div>
  );
}
