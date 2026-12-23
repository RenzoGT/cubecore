import { useEffect, useRef, useState } from "react";
import { isLocale, isTheme, pendingCookie } from "./i18n";
import type { Preferences } from "./i18n";

type Change = Partial<Preferences>;
const keys = ["locale", "theme"] as const;

// A choice waits in its own cookie until the server has stored it. The next
// page request carries it, so the server renders the first frame with it even
// after an offline change. The offline shell can write it, unlike the stored
// preference, which is HttpOnly.
function writePending(change: Change) {
  for (const key of keys)
    if (change[key])
      document.cookie = `${pendingCookie[key]}=${change[key]}; Path=/; Max-Age=31536000; SameSite=Lax`;
}

function readPending(): Change {
  const stored = new Map(
    document.cookie.split("; ").map((pair) => {
      const split = pair.indexOf("=");
      return [pair.slice(0, split), pair.slice(split + 1)] as const;
    }),
  );
  const locale = stored.get(pendingCookie.locale);
  const theme = stored.get(pendingCookie.theme);
  return {
    ...(isLocale(locale) && { locale }),
    ...(isTheme(theme) && { theme }),
  };
}

/** The offline Timer shell has no server and starts from this copy. */
export function rememberPreferences({ locale, theme }: Preferences) {
  try {
    localStorage.setItem(
      "cubecore-offline-preferences",
      JSON.stringify({ locale, theme }),
    );
  } catch {
    // The offline shell can use defaults when preference storage is unavailable.
  }
}

function show({ locale, theme }: Preferences) {
  const root = document.documentElement;
  root.lang = locale;
  if (theme === "system") delete root.dataset.theme;
  else root.dataset.theme = theme;
}

/**
 * Preferences for a signed-in screen. A choice applies at once and then goes to
 * `save`, which clears its pending cookie. Without `save` (the offline shell),
 * or when it fails, the choice stays pending and is sent again when the
 * connection returns or the online page next opens.
 */
export function usePreferences(
  initial: Preferences,
  save?: (data: FormData) => Promise<void>,
) {
  const [chosen, setChosen] = useState<Change>({});
  const values: Preferences = { ...initial, ...chosen };
  const latest = useRef<Change>({});

  async function send(change: Change) {
    if (!save || !Object.keys(change).length) return;
    const data = new FormData();
    for (const [key, value] of Object.entries(change)) data.set(key, value);
    try {
      await save(data);
    } catch {
      return;
    }
    // The reply also cleared a newer choice made while this one was in flight.
    const newer: Change = { ...latest.current };
    for (const key of keys)
      if (!change[key] || newer[key] === change[key]) delete newer[key];
    writePending(newer);
  }

  // The server already rendered a pending choice, so this only stores it.
  const resume = useRef(() => send(readPending()));
  useEffect(() => {
    const retry = () => void resume.current();
    retry();
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, []);

  function change(next: Change) {
    const all = { ...values, ...next };
    latest.current = { ...latest.current, ...next };
    setChosen((current) => ({ ...current, ...next }));
    show(all);
    rememberPreferences(all);
    writePending(next);
    void send(next);
  }

  return [values, change] as const;
}
