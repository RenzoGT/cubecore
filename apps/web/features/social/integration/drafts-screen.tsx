"use client";

import { Icon } from "@repo/ui/icon";
import type { ComponentProps } from "react";
import { DraftList } from "../composer/index.ts";
import { shellCopy } from "./copy.ts";
import "./integration.css";

/**
 * The accepted draft list with the way back that its header does not draw.
 * Also rendered by the offline Timer shell: nothing here may import Next.
 */
export function Drafts({
  onBack,
  ...list
}: ComponentProps<typeof DraftList> & { onBack: () => void }) {
  return (
    <div className="si-drafts">
      <button
        type="button"
        className="si-back"
        aria-label={shellCopy[list.locale].back}
        onClick={onBack}
      >
        <Icon name="back" />
      </button>
      <DraftList {...list} />
    </div>
  );
}
