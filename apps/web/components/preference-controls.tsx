import { Choice, Picker } from "@repo/ui/choice";
import { isLocale, messages, themes } from "../lib/i18n";
import type { Locale, Theme } from "../lib/i18n";

export function PreferenceControls({
  locale,
  theme,
  setLocale,
  setTheme,
}: {
  locale: Locale;
  theme: Theme;
  setLocale: (value: Locale) => void;
  setTheme: (value: Theme) => void;
}) {
  const copy = messages[locale];
  return (
    <div className="preferences">
      <Picker
        name="locale"
        aria-label={copy.language}
        value={locale}
        onChange={({ currentTarget }) => {
          if (isLocale(currentTarget.value)) setLocale(currentTarget.value);
        }}
      >
        <option value="pt-BR" lang="pt-BR">
          Português
        </option>
        <option value="en" lang="en">
          English
        </option>
      </Picker>
      <Choice
        compact
        label={copy.appearance}
        name="theme"
        items={themes.map((value) => ({ value, label: copy[value] }))}
        value={theme}
        onChange={setTheme}
      />
    </div>
  );
}
