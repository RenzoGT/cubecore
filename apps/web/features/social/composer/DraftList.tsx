"use client";

import { useEffect, useId, useState } from "react";
import type { PrivateDraft } from "../../post-drafts/model.ts";
import { issueCode } from "./contracts.ts";
import type { ComposerDestination, ControllerOptions } from "./contracts.ts";
import { copy } from "./copy.ts";
import type { ComposerLocale } from "./copy.ts";
import styles from "./composer.module.css";

type Props = Pick<ControllerOptions, "store" | "session" | "getSession"> & {
  viewerId: string;
  locale: ComposerLocale;
  onNavigate: (destination: ComposerDestination) => void;
};

export function DraftList({
  viewerId,
  locale,
  store,
  session,
  getSession,
  onNavigate,
}: Props) {
  const [result, setResult] = useState<{
    session: typeof session;
    drafts?: PrivateDraft[];
    issue?: string;
  }>();
  const [reload, setReload] = useState(0);
  const [locked, setLocked] = useState(false);
  const titleId = useId();
  const { t, error } = copy(locale);

  useEffect(() => {
    let mounted = true;
    const abort = () => {
      if (mounted) {
        setLocked(true);
        setResult(undefined);
      }
    };
    const active = () => {
      const current = getSession();
      return (
        mounted &&
        store.ownerId === viewerId &&
        !session.signal.aborted &&
        current?.viewerId === viewerId &&
        current.generation === session.generation &&
        current.signal === session.signal
      );
    };
    if (active()) {
      store.list().then(
        (drafts) => {
          if (active())
            setResult({
              session,
              drafts: drafts.filter((draft) => draft.ownerId === viewerId),
            });
        },
        (failure: unknown) => {
          if (active()) setResult({ session, issue: issueCode(failure) });
        },
      );
      session.signal.addEventListener("abort", abort, { once: true });
    }
    return () => {
      mounted = false;
      session.signal.removeEventListener("abort", abort);
    };
  }, [getSession, reload, session, store, viewerId]);

  if (locked || session.signal.aborted || session.viewerId !== viewerId)
    return null;
  const data = result?.session === session ? result : undefined;
  return (
    <section className={styles.screen} aria-labelledby={titleId} lang={locale}>
      <header className={styles.header}>
        <h1 id={titleId}>{t("list")}</h1>
      </header>
      <p className={styles.notice}>{t("draftPrivacy")}</p>
      {!data ? (
        <p role="status">{t("load")}</p>
      ) : data.issue ? (
        <div>
          <p role="alert">{error(data.issue)}</p>
          <button
            type="button"
            onClick={() => {
              setResult(undefined);
              setReload(reload + 1);
            }}
          >
            {t("openAgain")}
          </button>
        </div>
      ) : data.drafts?.length ? (
        <ul className={styles.drafts}>
          {data.drafts.map((draft) => (
            <li key={draft.draftId}>
              <button
                type="button"
                onClick={() => {
                  if (
                    session.signal.aborted ||
                    getSession()?.signal !== session.signal
                  )
                    return;
                  onNavigate(
                    draft.editRevision === undefined
                      ? { kind: "composer", draftId: draft.draftId }
                      : { kind: "edit", postId: draft.draftId },
                  );
                }}
              >
                <span aria-hidden="true" className={styles.draftIcon}>
                  {draft.attempt ? "◷" : "✎"}
                </span>
                <span>
                  <strong>
                    {draft.caption ||
                      t(
                        draft.attempt
                          ? "timeDraft"
                          : draft.editRevision === undefined
                            ? "draft"
                            : "edit",
                      )}
                  </strong>
                  <small>
                    <time dateTime={draft.updatedAt}>
                      {new Intl.DateTimeFormat(locale, {
                        dateStyle: "medium",
                        timeStyle: "short",
                      }).format(new Date(draft.updatedAt))}
                    </time>
                    {draft.video && <> · {t("video")}</>}
                  </small>
                  {draft.pending && <small>{t("pending")}</small>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p>{t("noDrafts")}</p>
      )}
    </section>
  );
}
