import { useEffect, useRef, useState } from "react";
import { isLocale, isTheme } from "./i18n";
import type { Preferences } from "./i18n";

// The offline Timer shell starts from this record. `pending` holds choices the
// server has not stored in the preference cookies yet, for example offline.
const storageKey = "cubecore-offline-preferences";
type Change = Partial<Preferences>;
type Stored = Change & { pending?: Change };

function valid(value: unknown): Change {
  const { locale, theme } = (value ?? {}) as Record<string, unknown>;
  return {
    ...(isLocale(locale) && { locale }),
    ...(isTheme(theme) && { theme }),
  };
}

function read(): Stored {
  try {
    const value = JSON.parse(localStorage.getItem(storageKey) ?? "{}");
    return { ...valid(value), pending: valid(value?.pending) };
  } catch {
    return {};
  }
}

function write(values: Change, pending: Change = {}) {
  try {
    localStorage.setItem(
      storageKey,
      JSON.stringify({
        ...values,
        ...(Object.keys(pending).length && { pending }),
      }),
    );
  } catch {
    // The offline shell can use defaults when preference storage is unavailable.
  }
}

/** Keep the offline copy current without dropping a choice still to be saved. */
export function rememberPreferences(values: Preferences) {
  write(values, read().pending);
}

function show({ locale, theme }: Preferences) {
  const root = document.documentElement;
  root.lang = locale;
  if (theme === "system") delete root.dataset.theme;
  else root.dataset.theme = theme;
}

/**
 * Preferences for a signed-in screen. A choice applies at once and then goes to
 * `save`. Without `save` (the offline shell), or when it fails, the choice
 * stays on the device and is sent the next time the online page opens.
 */
export function usePreferences(
  initial: Preferences,
  save?: (data: FormData) => Promise<void>,
) {
  const [chosen, setChosen] = useState<Change>({});
  const values: Preferences = { ...initial, ...chosen };

  async function send(change: Change) {
    if (!save) return;
    const data = new FormData();
    for (const [key, value] of Object.entries(change)) data.set(key, value);
    try {
      await save(data);
    } catch {
      return;
    }
    const { pending = {}, ...stored } = read();
    // A newer choice made while this one was in flight is still pending.
    if (pending.locale === change.locale) delete pending.locale;
    if (pending.theme === change.theme) delete pending.theme;
    write(stored, pending);
  }

  function adopt(change: Change) {
    setChosen((current) => ({ ...current, ...change }));
    show({ ...values, ...change });
  }

  const resume = useRef(() => {
    const { pending = {} } = read();
    if (!save || !Object.keys(pending).length) return;
    adopt(pending);
    void send(pending);
  });
  useEffect(() => resume.current(), []);

  function change(next: Change) {
    adopt(next);
    write({ ...values, ...next }, { ...read().pending, ...next });
    void send(next);
  }

  return [values, change] as const;
}
