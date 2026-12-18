"use client";

import { useId, useRef, useState, type ReactNode } from "react";
import { Button } from "./button";
import { Notice } from "./feedback";

export function ConfirmationDialog({
  title,
  description,
  triggerLabel,
  cancelLabel,
  confirmLabel,
  failureLabel,
  destructive = false,
  onConfirm,
  children,
}: {
  title: string;
  description: string;
  triggerLabel: string;
  cancelLabel: string;
  confirmLabel: string;
  failureLabel: string;
  destructive?: boolean;
  onConfirm: () => void | Promise<void>;
  children?: ReactNode;
}) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [state, setState] = useState<"idle" | "pending" | "error">("idle");
  const pending = state === "pending";

  async function confirm() {
    setState("pending");
    try {
      await onConfirm();
      dialog.current?.close();
      setState("idle");
    } catch {
      setState("error");
    }
  }

  return (
    <>
      <Button
        variant={destructive ? "destructive" : "primary"}
        onClick={() => {
          setState("idle");
          dialog.current?.showModal();
          heading.current?.focus({ preventScroll: true });
          if (dialog.current) dialog.current.scrollTop = 0;
        }}
      >
        {triggerLabel}
      </Button>
      <dialog
        ref={dialog}
        className="cc-dialog"
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-description`}
        onCancel={(event) => {
          if (pending) event.preventDefault();
        }}
      >
        <h2 ref={heading} id={`${id}-title`} tabIndex={-1}>
          {title}
        </h2>
        <p id={`${id}-description`}>{description}</p>
        {children}
        {state === "error" && <Notice tone="error" title={failureLabel} live />}
        <div className="cc-dialog-actions" aria-busy={pending}>
          <Button
            variant="secondary"
            disabled={pending}
            onClick={() => dialog.current?.close()}
          >
            {cancelLabel}
          </Button>
          <Button
            variant={destructive ? "destructive" : "primary"}
            disabled={pending}
            onClick={confirm}
          >
            {confirmLabel}
          </Button>
        </div>
      </dialog>
    </>
  );
}
