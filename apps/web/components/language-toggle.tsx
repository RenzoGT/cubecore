import type { ComponentProps } from "react";
import { messages } from "../lib/i18n";
import type { Locale } from "../lib/i18n";
import { Flag } from "./flag";

/** Shows the current language as a flag. Its name states what a press does. */
export function LanguageToggle({
  locale,
  type = "button",
  ...props
}: { locale: Locale } & Omit<
  ComponentProps<"button">,
  "children" | "className" | "aria-label" | "title"
>) {
  const label = messages[locale].switchLanguage;
  return (
    <button
      {...props}
      type={type}
      className="language-toggle"
      aria-label={label}
      title={label}
    >
      <Flag locale={locale} />
    </button>
  );
}
