import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Preferences } from "./i18n";
import {
  isPreference,
  isVersion,
  pendingCookie,
  preferenceKeys,
  readChoices,
} from "./preference-cookies";
import type { PreferenceKey } from "./preference-cookies";

type Change = Partial<Preferences>;
type Versions = Partial<Record<PreferenceKey, number>>;
type DeviceRecord = Change & {
  /** The choice each value came from, in any tab of this device. */
  versions: Versions;
  /** The highest version given out, also to a choice not confirmed yet. */
  reserved: number;
};
const recordKey = "cubecore-offline-preferences";

function visibleCookies() {
  return document.cookie.split("; ").map((pair) => {
    const split = pair.indexOf("=");
    return { name: pair.slice(0, split), value: pair.slice(split + 1) };
  });
}

// The offline Timer shell has no server and starts from this record.
function readRecord(): DeviceRecord {
  const versions: Versions = {};
  try {
    const { locale, theme, ...stored } = JSON.parse(
      localStorage.getItem(recordKey) ?? "{}",
    );
    for (const key of preferenceKeys)
      if (isVersion(stored.versions?.[key]))
        versions[key] = stored.versions[key];
    return {
      ...(isPreference.locale(locale) && { locale }),
      ...(isPreference.theme(theme) && { theme }),
      versions,
      reserved: Math.max(
        isVersion(stored.reserved) ? stored.reserved : 0,
        ...Object.values(versions),
      ),
    };
  } catch {
    return { versions, reserved: 0 };
  }
}

function writeRecord(record: DeviceRecord) {
  try {
    localStorage.setItem(recordKey, JSON.stringify(record));
  } catch {
    // The offline shell can use defaults when preference storage is unavailable.
  }
}

/** Fills in what the server rendered, unless a choice was recorded here. */
export function rememberPreferences(rendered: Preferences) {
  const record = readRecord();
  if (!record.versions.locale) record.locale = rendered.locale;
  if (!record.versions.theme) record.theme = rendered.theme;
  writeRecord(record);
}

/** Records choices for the offline shell, except over a newer one. */
export function rememberChoice(change: Change, versions: Versions) {
  const record = readRecord();
  const fresh = { ...change };
  for (const key of preferenceKeys) {
    const version = versions[key] ?? 0;
    if (version > (record.versions[key] ?? 0)) record.versions[key] = version;
    else delete fresh[key];
  }
  writeRecord({ ...record, ...fresh });
}

/**
 * Gives a choice a version above every earlier one. Call it when the choice is
 * made, before anything waits: the reservation is what tells the other tabs
 * about it, even when their clock reads the same instant or was set back.
 */
export function reserveVersions(change: Change) {
  const record = readRecord();
  const now = Date.now() * 1000 + Math.floor(Math.random() * 1000);
  const reserved = Math.max(now, record.reserved + 1);
  writeRecord({ ...record, reserved });
  const next: Versions = {};
  for (const key of preferenceKeys) if (change[key]) next[key] = reserved;
  return next;
}

/** The form `updatePreferences` takes. */
export function preferenceForm(change: Change, versions: Versions) {
  const data = new FormData();
  for (const key of preferenceKeys) {
    const value = change[key];
    if (!value) continue;
    data.set(key, value);
    data.set(key + "-version", String(versions[key]));
  }
  return data;
}

// The next page request carries a pending choice, so the server renders its
// first frame with it, even after an offline change.
function writePending(change: Change, versions: Versions) {
  for (const key of preferenceKeys) {
    const version = versions[key];
    if (!change[key] || !version) continue;
    document.cookie = `${pendingCookie(key, version)}=${change[key]}; Path=/; Max-Age=31536000; SameSite=Lax`;
    for (const older of readChoices(key, visibleCookies()))
      if (older.pending && older.version < version)
        document.cookie = `${older.name}=; Path=/; Max-Age=0`;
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
 * `save`, which replaces its pending cookie. Without `save` (the offline shell),
 * or when it fails, the choice stays pending and is sent again when the
 * connection returns or the online page next opens.
 */
export function usePreferences(
  initial: Preferences,
  save?: (data: FormData) => Promise<void>,
) {
  const [chosen, setChosen] = useState<Change>({});
  const values: Preferences = { ...initial, ...chosen };

  async function send(change: Change, versions: Versions) {
    try {
      await save?.(preferenceForm(change, versions));
    } catch {
      // Still pending. A later visit or the returning connection retries it.
    }
  }

  // The server already rendered a pending choice, so this only stores it.
  const resume = useRef(() => {
    const cookies = visibleCookies();
    const [locale] = readChoices("locale", cookies).filter((c) => c.pending);
    const [theme] = readChoices("theme", cookies).filter((c) => c.pending);
    if (locale || theme)
      void send(
        { locale: locale?.value, theme: theme?.value },
        { locale: locale?.version, theme: theme?.version },
      );
  });
  useEffect(() => {
    const retry = () => resume.current();
    retry();
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, []);

  // The reply to an older save renders the page again with that older choice.
  useLayoutEffect(() => show(values));

  function change(next: Change) {
    const versions = reserveVersions(next);
    rememberChoice(next, versions);
    writePending(next, versions);
    setChosen((current) => ({ ...current, ...next }));
    show({ ...values, ...next });
    void send(next, versions);
  }

  return [values, change] as const;
}
