"use server";

import { cookies } from "next/headers";
import { isLocale, isTheme } from "../lib/i18n";

export async function updatePreferences(data: FormData) {
  const store = await cookies();
  const locale = data.get("locale");
  const theme = data.get("theme");
  const options = {
    path: "/",
    sameSite: "lax",
    httpOnly: true,
    maxAge: 365 * 24 * 60 * 60,
  } as const;

  if (isLocale(locale)) store.set("cc-locale", locale, options);
  if (isTheme(theme)) store.set("cc-theme", theme, options);
}
