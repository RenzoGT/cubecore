"use client";

import { useOptimistic, useTransition } from "react";
import { Icon } from "@repo/ui/icon";
import { updatePreferences } from "../app/preferences-action";
import {
  isLocale,
  isTheme,
  messages,
  themes,
  type Locale,
  type Theme,
} from "../lib/i18n";

export function Preferences({
  locale,
  theme,
}: {
  locale: Locale;
  theme: Theme;
}) {
  const [selectedLocale, setLocale] = useOptimistic(locale);
  const [selectedTheme, setTheme] = useOptimistic(theme);
  const [, startTransition] = useTransition();
  const copy = messages[locale];
  const themeIcon = { system: "system", light: "sun", dark: "moon" } as const;

  function changePreference(key: "locale" | "theme", value: string) {
    startTransition(async () => {
      if (key === "locale" && isLocale(value)) setLocale(value);
      if (key === "theme" && isTheme(value)) setTheme(value);
      const data = new FormData();
      data.set(key, value);
      await updatePreferences(data);
    });
  }

  return (
    <div className="preferences">
      <div className="preference">
        <select
          name="locale"
          aria-label={copy.language}
          value={selectedLocale}
          onChange={(event) =>
            changePreference("locale", event.currentTarget.value)
          }
        >
          <option value="pt-BR" lang="pt-BR">
            Português (Brasil)
          </option>
          <option value="en" lang="en">
            English
          </option>
        </select>
        <Icon name="chevron" />
      </div>
      <div className="preference theme-preference">
        <Icon name={themeIcon[selectedTheme]} />
        <select
          name="theme"
          aria-label={copy.appearance}
          value={selectedTheme}
          onChange={(event) =>
            changePreference("theme", event.currentTarget.value)
          }
        >
          {themes.map((value) => (
            <option key={value} value={value}>
              {copy[value]}
            </option>
          ))}
        </select>
        <Icon name="chevron" />
      </div>
    </div>
  );
}
