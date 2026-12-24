import { Notice } from "@repo/ui/feedback";
import type { Locale } from "../../lib/i18n.ts";
import { formatTime } from "../training/format.ts";
import type { ImportController, ImportState } from "./controller.ts";
import type { ImportCopy } from "./copy.ts";
import type { Occurrence, SourceSolve } from "./model.ts";
import { resultOf } from "./plan.ts";

export type StepProps = {
  controller: ImportController;
  state: ImportState;
  copy: ImportCopy;
  locale: Locale;
};

export function FileProblem({
  state,
  copy,
}: Pick<StepProps, "state" | "copy">) {
  const { problem } = state;
  if (!problem) return null;
  const line = problem.line === null ? "" : " " + copy.atLine(problem.line);
  return (
    <Notice
      tone="error"
      title={copy.fileProblem}
      detail={copy.fileErrors[problem.code] + line}
      live
    />
  );
}

/** Counts follow the language. Times always keep a decimal point. */
export const counter = (locale: Locale) => {
  const format = new Intl.NumberFormat(locale);
  return (value: number) => format.format(value);
};

export function sessionName(
  { number, name }: { number: number | null; name: string | null },
  copy: ImportCopy,
) {
  // csTimer names a new session after its own number.
  if (name && name !== String(number)) return name;
  return number === null ? copy.unnamed : copy.session(number);
}

export function writtenDate({ precision, at }: Occurrence, locale: Locale) {
  return precision === "day"
    ? new Intl.DateTimeFormat(locale, {
        dateStyle: "medium",
        timeZone: "UTC",
      }).format(new Date(at))
    : new Intl.DateTimeFormat(locale, {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(at));
}

/** 8.42, 11.50 (+2) or DNF (11.00), always with a decimal point. */
export function writtenTime(solve: Pick<SourceSolve, "rawMs" | "penalty">) {
  if (solve.penalty === "DNF")
    return solve.rawMs === null ? "DNF" : `DNF (${formatTime(solve.rawMs)})`;
  return (
    formatTime(resultOf(solve)) + (solve.penalty === "PLUS_TWO" ? " (+2)" : "")
  );
}
