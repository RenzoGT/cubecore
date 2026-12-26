import { Notice } from "@repo/ui/feedback";
import { shellCopy } from "./copy.ts";
import type { ShellLocale } from "./copy.ts";
import "./integration.css";

/**
 * Private content does not open in this browser (cover-support.ts). There is no
 * retry and no sign-in here: neither can help until the browser is updated.
 */
export function UnsupportedBrowser({ locale }: { locale: ShellLocale }) {
  const copy = shellCopy[locale];
  return (
    <div className="si-unsupported" role="status">
      <Notice
        tone="info"
        title={copy.unsupportedTitle}
        detail={copy.unsupportedDetail}
      />
      <Notice
        tone="info"
        title={copy.unsupportedWorkTitle}
        detail={copy.unsupportedWorkDetail}
      />
    </div>
  );
}
