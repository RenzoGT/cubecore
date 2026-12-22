"use client";

import { Button } from "@repo/ui/button";
import { Notice } from "@repo/ui/feedback";
import { useEffect, useId, useRef, useState } from "react";
import type { ReactNode, RefObject } from "react";

/**
 * Modal sheet on the native <dialog>: the browser traps focus and makes the
 * page inert. Focus moves to the title on open and back to the opener on close.
 */
export function Dialog({
  open,
  title,
  onClose,
  returnFocus,
  busy = false,
  closeLabel,
  children,
  wide = false,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  returnFocus?: RefObject<HTMLElement | null>;
  busy?: boolean;
  closeLabel?: string;
  children: ReactNode;
  wide?: boolean;
}) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const latest = useRef({ onClose, returnFocus });
  useEffect(() => {
    latest.current = { onClose, returnFocus };
  });

  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    if (open && !node.open) {
      node.showModal();
      heading.current?.focus({ preventScroll: true });
    } else if (!open && node.open) {
      node.close();
      latest.current.returnFocus?.current?.focus({ preventScroll: true });
    }
  }, [open]);

  useEffect(() => {
    const node = dialog.current;
    const restore = latest;
    return () => {
      if (!node?.open) return;
      node.close();
      restore.current.returnFocus?.current?.focus({ preventScroll: true });
    };
  }, []);

  return (
    <dialog
      ref={dialog}
      className="cm-dialog"
      data-wide={wide || undefined}
      aria-labelledby={id}
      aria-busy={busy || undefined}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) latest.current.onClose();
      }}
      onClick={(event) => {
        // A press on the backdrop closes, unless a write is pending.
        if (event.target === dialog.current && !busy) latest.current.onClose();
      }}
    >
      <div className="cm-dialog-body">
        <header className="cm-dialog-header">
          <h2 id={id} ref={heading} tabIndex={-1}>
            {title}
          </h2>
          {closeLabel && (
            <button
              type="button"
              className="cm-icon-button"
              aria-label={closeLabel}
              disabled={busy}
              onClick={() => latest.current.onClose()}
            >
              <span aria-hidden="true">×</span>
            </button>
          )}
        </header>
        {children}
      </div>
    </dialog>
  );
}

/** Confirmation for unfollow, remove follower and block. */
export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel,
  cancelLabel,
  destructive = true,
  onConfirm,
  onClose,
  returnFocus,
  error,
}: {
  open: boolean;
  title: string;
  body: string;
  confirmLabel: string;
  cancelLabel: string;
  destructive?: boolean;
  /** Resolve true to close; false keeps the dialog with the error shown. */
  onConfirm: () => Promise<boolean>;
  onClose: () => void;
  returnFocus?: RefObject<HTMLElement | null>;
  error?: string | null;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <Dialog
      open={open}
      title={title}
      onClose={onClose}
      returnFocus={returnFocus}
      busy={busy}
    >
      <p className="cm-dialog-text">{body}</p>
      {error && <Notice tone="error" title={error} live />}
      <div className="cm-dialog-actions" aria-busy={busy || undefined}>
        <Button variant="secondary" disabled={busy} onClick={onClose}>
          {cancelLabel}
        </Button>
        <Button
          variant={destructive ? "destructive" : "primary"}
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            const done = await onConfirm().finally(() => setBusy(false));
            if (done) onClose();
          }}
        >
          {confirmLabel}
        </Button>
      </div>
    </Dialog>
  );
}
