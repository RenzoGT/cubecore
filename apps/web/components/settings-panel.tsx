"use client";

import { useEffect, useId, useRef } from "react";
import { Button } from "@repo/ui/button";
import { Choice } from "@repo/ui/choice";
import { Icon } from "@repo/ui/icon";
import { messages, themes } from "../lib/i18n";
import type { Preferences } from "../lib/i18n";

const languages = [
  { value: "pt-BR", label: <span lang="pt-BR">Português</span> },
  { value: "en", label: <span lang="en">English</span> },
] as const;

/** The only place that offers System, Light and Dark. Signed-in screens only. */
export function SettingsPanel({
  locale,
  theme,
  onChange,
}: Preferences & { onChange: (change: Partial<Preferences>) => void }) {
  const copy = messages[locale];
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  // Timer focus removes the toolbar from layout. A modal left open inside it
  // would be invisible and still make the timer inert.
  useEffect(() => {
    if (!trigger.current || typeof ResizeObserver !== "function") return;
    const observer = new ResizeObserver(() => {
      if (!trigger.current?.getClientRects().length) dialog.current?.close();
    });
    observer.observe(trigger.current);
    return () => observer.disconnect();
  }, []);

  return (
    <>
      <Button
        ref={trigger}
        variant="quiet"
        className="settings-trigger"
        aria-label={copy.settings}
        aria-haspopup="dialog"
        onClick={() => {
          dialog.current?.showModal();
          heading.current?.focus({ preventScroll: true });
        }}
      >
        <Icon name="settings" />
      </Button>
      <dialog
        ref={dialog}
        className="cc-dialog settings-panel"
        aria-labelledby={id}
        onKeyDown={(event) => {
          // Space on the heading must not reach the Timer's window shortcut.
          if (event.code === "Space") event.stopPropagation();
        }}
      >
        <h2 id={id} ref={heading} tabIndex={-1}>
          {copy.settings}
        </h2>
        <div>
          <Choice
            label={copy.appearance}
            items={themes.map((value) => ({ value, label: copy[value] }))}
            value={theme}
            onChange={(value) => onChange({ theme: value })}
          />
          <p className="settings-hint">{copy.systemHint}</p>
        </div>
        <Choice
          label={copy.language}
          items={languages}
          value={locale}
          onChange={(value) => onChange({ locale: value })}
        />
        <Button variant="secondary" onClick={() => dialog.current?.close()}>
          {copy.close}
        </Button>
      </dialog>
    </>
  );
}
