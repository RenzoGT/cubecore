import { useEffect, useState } from "react";
import type { ComponentProps } from "react";
import { TrainingScreen } from "./training-screen.tsx";

/** Mount the Timer on the saved records, not on a copy read earlier. */
export function SavedTimer({
  reread,
  ...props
}: ComponentProps<typeof TrainingScreen> & { reread: boolean }) {
  const { store } = props;
  const [initial, setInitial] = useState(reread ? null : props.initial);
  useEffect(() => {
    if (initial) return;
    let mounted = true;
    store.read().then(
      (records) => {
        if (mounted) setInitial(records);
      },
      // Access locked or storage failed; the next verified store retries.
      () => {},
    );
    return () => {
      mounted = false;
    };
  }, [initial, store]);
  return initial && <TrainingScreen {...props} initial={initial} />;
}
