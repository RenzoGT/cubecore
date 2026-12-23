"use server";

import { cookies } from "next/headers";
import {
  isPreference,
  isVersion,
  pendingCookie,
  preferenceKeys,
  readChoices,
  storedCookie,
} from "../lib/preference-cookies";

/** Takes `theme` or `locale`, each with the version of that choice. */
export async function updatePreferences(data: FormData) {
  const store = await cookies();
  for (const key of preferenceKeys) {
    const value = data.get(key);
    if (!isPreference[key](value)) continue;
    const known = readChoices(key, store.getAll());
    const sent = Number(data.get(key + "-version"));
    const version = isVersion(sent) ? sent : (known[0]?.version ?? 0) + 1;

    store.set(storedCookie(key, version), value, {
      path: "/",
      sameSite: "lax",
      httpOnly: true,
      maxAge: 365 * 24 * 60 * 60,
    });
    store.delete(pendingCookie(key, version));
    // Only choices this one replaced. A newer one is never touched, because
    // this reply may arrive after the newer choice was made.
    for (const older of known)
      if (older.version < version) store.delete(older.name);
  }
}
