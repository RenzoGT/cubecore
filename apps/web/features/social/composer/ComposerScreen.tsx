"use client";

import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import type { ReactNode } from "react";
import { formatTime } from "../../training/format.ts";
import type { ShareField } from "../../post-drafts/model.ts";
import type { ComposerController } from "./controller.ts";
import type { PostResult, ServerPreview } from "./contracts.ts";
import { copy } from "./copy.ts";
import type { ComposerLocale } from "./copy.ts";
import styles from "./composer.module.css";

type Copy = ReturnType<typeof copy>;
type Upload = NonNullable<
  ReturnType<ComposerController["getSnapshot"]>["upload"]
>;

export type ComposerScreenProps = {
  viewerId: string;
  locale: ComposerLocale;
  controller: ComposerController;
  displayName?: string;
  onClose?: () => void;
  renderUpload?: (
    state: Readonly<Omit<Upload, "url">> & { reducedMotion: boolean },
  ) => ReactNode;
  renderTimeCard?: (props: {
    card: ReactNode;
    reducedMotion: boolean;
  }) => ReactNode;
  renderPreview?: (preview: ServerPreview) => ReactNode;
};

const motionPreference = "(prefers-reduced-motion: reduce)";
const subscribeMotion = (listener: () => void) => {
  const query = window.matchMedia(motionPreference);
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
};
const prefersReducedMotion = () => window.matchMedia(motionPreference).matches;

function TimeCard({ result, labels }: { result: PostResult; labels: Copy }) {
  const { t } = labels;
  return (
    <div className={styles.timeCard}>
      <div className={styles.resultMeta}>
        {result.event === "333" ? "3×3" : result.event} ·{" "}
        {t(result.source === "TIMER" ? "timer" : "manual")}
      </div>
      <div className={styles.resultValue}>
        <strong>{formatTime(result.effectiveMs)}</strong>
        {result.effectiveMs !== null && <span> s</span>}
        {result.penalty === "PLUS_TWO" && (
          <span className={styles.chip}>+2</span>
        )}
      </div>
    </div>
  );
}

function UploadPanel({
  controller,
  labels,
  state,
  busy,
  renderUpload,
  reducedMotion,
}: {
  controller: ComposerController;
  labels: Copy;
  state: Upload | null;
  busy: boolean;
  renderUpload: ComposerScreenProps["renderUpload"];
  reducedMotion: boolean;
}) {
  const { t, error } = labels;
  const id = useId();
  const pickingOnly = !state || state.phase === "needs-file";
  const moving =
    state && ["preparing", "uploading", "processing"].includes(state.phase);
  const retryable =
    state && !moving && !["needs-file", "ready"].includes(state.phase);
  const { url, ...visual } = state ?? { phase: "check" as const };
  const status = state?.phase === "check" ? null : state && t(state.phase);
  return (
    <section className={styles.upload} aria-label={t("video")}>
      {url && (
        <video
          className={styles.video}
          controls
          playsInline
          preload="metadata"
          src={url}
          aria-label={t("video")}
        />
      )}
      {state && (
        <div className={styles.uploadState}>
          {renderUpload && (
            <div aria-hidden="true">
              {renderUpload({ ...visual, reducedMotion })}
            </div>
          )}
          <p role="status">
            {status}
            {state.issue ? " " + error(state.issue) : ""}
          </p>
          {state.phase === "uploading" &&
            state.loaded !== undefined &&
            state.total !== undefined && (
              <>
                <progress
                  aria-label={t("uploading")}
                  value={state.loaded}
                  max={state.total}
                />
                <p className={styles.muted}>
                  {state.loaded} / {state.total} B
                </p>
              </>
            )}
        </div>
      )}
      <div className={styles.row}>
        <label className={styles.fileChoice} htmlFor={id}>
          <span>{t(pickingOnly ? "addVideo" : "replace")}</span>
          {pickingOnly && <small>{t("limits")}</small>}
          <input
            id={id}
            type="file"
            accept="video/mp4,video/webm"
            disabled={busy}
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (file) void controller.chooseVideo(file);
            }}
          />
        </label>
        {moving && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void controller.cancelVideo()}
          >
            {t("uploadCancel")}
          </button>
        )}
        {retryable && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void controller.retryVideo()}
          >
            {t(
              state.phase === "check" || state.issue === "PROCESSING_TIMEOUT"
                ? "check"
                : "uploadRetry",
            )}
          </button>
        )}
        {state && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void controller.cancelVideo(true)}
          >
            {t("remove")}
          </button>
        )}
      </div>
    </section>
  );
}

function PreviewCard({
  preview,
  url,
  labels,
  renderPreview,
}: {
  preview: ServerPreview;
  url?: string;
  labels: Copy;
  renderPreview: ComposerScreenProps["renderPreview"];
}) {
  const { t } = labels;
  const result = preview.result;
  const shared = [
    ...(result ? [t("time"), t("event")] : []),
    ...(preview.media ? [t("video")] : []),
    ...preview.shared.map(t),
  ];
  return (
    <>
      {renderPreview ? (
        renderPreview(preview)
      ) : (
        <article className={styles.previewCard}>
          {preview.media &&
            (url ? (
              <video
                className={styles.video}
                controls
                playsInline
                src={url}
                aria-label={t("video")}
              />
            ) : (
              <p className={styles.chip}>{t("ready")}</p>
            ))}
          {preview.solve && <p className={styles.badge}>Solve</p>}
          {result && <TimeCard result={result} labels={labels} />}
          {result && !preview.media && (
            <p className={styles.chip}>{t("noVideo")}</p>
          )}
          {preview.caption && (
            <p className={styles.caption}>{preview.caption}</p>
          )}
          {preview.requestFeedback && (
            <p className={styles.chip}>{t("feedback")}</p>
          )}
        </article>
      )}
      <dl className={styles.summary}>
        <div>
          <dt>{t("visibleTo")}</dt>
          <dd>{t(preview.audience === "MEMBERS" ? "members" : "approved")}</dd>
        </div>
        <div>
          <dt>{t("shares")}</dt>
          <dd>{shared.join(" · ") || t("none")}</dd>
        </div>
        {preview.excluded.length > 0 && (
          <div>
            <dt>{t("excluded")}</dt>
            <dd>{preview.excluded.map(t).join(" · ")}</dd>
          </div>
        )}
        {result?.scramble && (
          <div>
            <dt>{t("SCRAMBLE")}</dt>
            <dd>{result.scramble}</dd>
          </div>
        )}
        {result?.method && (
          <div>
            <dt>{t("METHOD")}</dt>
            <dd>{result.method}</dd>
          </div>
        )}
        {result?.equipment && (
          <div>
            <dt>{t("EQUIPMENT")}</dt>
            <dd>{result.equipment}</dd>
          </div>
        )}
        {result?.ao5 && (
          <div>
            <dt>{t("AO5")}</dt>
            <dd>
              {formatTime(result.ao5.dnf ? "DNF" : result.ao5.effectiveMs)}
            </dd>
          </div>
        )}
        {result?.ao12 && (
          <div>
            <dt>{t("AO12")}</dt>
            <dd>
              {formatTime(result.ao12.dnf ? "DNF" : result.ao12.effectiveMs)}
            </dd>
          </div>
        )}
        <div>
          <dt>{t("private")}</dt>
          <dd>{t("privateDetails")}</dd>
        </div>
      </dl>
    </>
  );
}

export function ComposerScreen({
  viewerId,
  controller,
  locale,
  displayName,
  onClose,
  renderUpload,
  renderTimeCard,
  renderPreview,
}: ComposerScreenProps) {
  const state = useSyncExternalStore(
    controller.subscribe,
    controller.getSnapshot,
    controller.getSnapshot,
  );
  const reducedMotion = useSyncExternalStore(
    subscribeMotion,
    prefersReducedMotion,
    () => true,
  );
  const labels = copy(locale);
  const { t, error } = labels;
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const titleId = useId();
  const radioName = useId();
  const {
    draft,
    form,
    review,
    local,
    upload,
    busy,
    issue,
    completion,
    conflictedOperation,
  } = state;
  const editing = draft?.editRevision !== undefined;
  const mode = completion
    ? "completed"
    : review
      ? "preview"
      : draft?.pending
        ? "pending"
        : "draft";
  const discardHeading = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    const title = heading.current;
    if (!title) return;
    title.focus({ preventScroll: true });
    const top = title.getBoundingClientRect().top;
    if (top < 0 || top >= window.innerHeight)
      title
        .closest("header")
        ?.scrollIntoView({ block: "start", behavior: "instant" });
  }, [mode]);
  useEffect(() => {
    if (confirmDiscard) discardHeading.current?.focus();
  }, [confirmDiscard]);
  if (!state.active || (draft && draft.ownerId !== viewerId)) return null;

  const result = local?.result;
  const timeCard = result && <TimeCard result={result} labels={labels} />;
  const title = completion
    ? completion.kind === "deleted"
      ? t("deleted")
      : t("published")
    : review
      ? t("preview")
      : editing
        ? t("edit")
        : t("create");
  const fields: ShareField[] = ["SCRAMBLE", "AO5", "AO12"];
  if (form?.share.includes("METHOD")) fields.push("METHOD");
  if (form?.share.includes("EQUIPMENT")) fields.push("EQUIPMENT");

  function discardAction(
    label: "discard" | "discardPrivate",
    discard: () => Promise<void>,
  ) {
    if (!confirmDiscard)
      return (
        <button
          type="button"
          className={styles.danger}
          disabled={busy}
          onClick={() => setConfirmDiscard(true)}
        >
          {t(label)}
        </button>
      );
    function dismiss() {
      setConfirmDiscard(false);
      heading.current?.focus();
    }
    return (
      <div>
        <h2 tabIndex={-1} ref={discardHeading}>
          {t("discardQuestion")}
        </h2>
        <p>{t("discardHint")}</p>
        <button type="button" disabled={busy} onClick={dismiss}>
          {t("keep")}
        </button>
        <button
          type="button"
          className={styles.danger}
          disabled={busy}
          onClick={async () => {
            await discard();
            dismiss();
          }}
        >
          {t(label)}
        </button>
      </div>
    );
  }

  return (
    <section className={styles.screen} aria-labelledby={titleId} lang={locale}>
      <header className={styles.header}>
        {onClose && (
          <button
            type="button"
            className={styles.close}
            aria-label={t("close")}
            disabled={busy}
            onClick={async () => {
              if (state.dirty) await controller.saveChanges();
              if (!controller.getSnapshot().dirty) onClose();
            }}
          >
            ×
          </button>
        )}
        <h1 id={titleId} tabIndex={-1} ref={heading}>
          {title}
        </h1>
        {draft && !completion && (
          <p className={styles.muted}>
            {t(review ? "previewPrivate" : "draft")}
          </p>
        )}
      </header>
      {issue && !draft?.pending && (
        <p role="alert" className={styles.error}>
          {error(issue)}
        </p>
      )}
      {!state.online && !completion && (
        <p role="status" className={styles.notice}>
          {t("offline")}
        </p>
      )}
      {state.removal && (
        <p role="status" className={styles.notice}>
          {t(
            state.removal === "confirmed"
              ? "abandonConfirmed"
              : "abandonUnknown",
          )}
        </p>
      )}
      {completion ? null : review ? (
        <>
          <PreviewCard
            preview={review.card}
            url={upload?.url}
            labels={labels}
            renderPreview={renderPreview}
          />
          <footer className={styles.footer}>
            <button
              type="button"
              className={styles.primary}
              disabled={busy || !state.online}
              onClick={() => void controller.confirm()}
            >
              {t(editing ? "confirmEdit" : "publish")}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={controller.backToEditing}
            >
              {t("back")}
            </button>
          </footer>
        </>
      ) : draft?.pending ? (
        <div className={styles.pending}>
          <p role="status">
            {issue
              ? error(issue)
              : conflictedOperation
                ? error("IDEMPOTENCY_CONFLICT")
                : t("pending")}
          </p>
          {conflictedOperation ? (
            discardAction("discardPrivate", () =>
              controller.discardConflictedPublication(conflictedOperation),
            )
          ) : (
            <button
              type="button"
              className={styles.primary}
              disabled={busy || !state.online}
              onClick={() => void controller.confirm(true)}
            >
              {t("recover")}
            </button>
          )}
        </div>
      ) : draft && form ? (
        <>
          {displayName && (
            <div className={styles.byline}>
              <span aria-hidden="true" className={styles.avatar}>
                {Array.from(displayName)[0]}
              </span>
              <div>
                <strong>{displayName}</strong>
                <br />
                <span className={styles.muted}>
                  {t(form.audience === "MEMBERS" ? "members" : "approved")}
                </span>
              </div>
            </div>
          )}
          {timeCard &&
            (renderTimeCard
              ? renderTimeCard({ card: timeCard, reducedMotion })
              : timeCard)}
          {draft.attempt && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void controller.unlinkTime()}
            >
              {t("unlinkTime")}
            </button>
          )}
          {!editing && (
            <UploadPanel
              controller={controller}
              labels={labels}
              state={upload}
              busy={busy}
              renderUpload={renderUpload}
              reducedMotion={reducedMotion}
            />
          )}
          {draft.attempt && (
            <p className={styles.muted}>{t("videoRequired")}</p>
          )}
          <label className={styles.captionField}>
            <strong>{t("caption")}</strong>
            <textarea
              rows={3}
              disabled={busy}
              value={form.caption}
              placeholder={t("captionPlaceholder")}
              onChange={(event) =>
                controller.change({ caption: event.currentTarget.value })
              }
            />
          </label>
          {draft.attempt && (
            <details className={styles.choices}>
              <summary>{t("share")}</summary>
              <p className={styles.muted}>
                {t("time")} · {t("event")}
              </p>
              {fields.map((field) => (
                <label key={field} className={styles.choice}>
                  <input
                    type="checkbox"
                    disabled={busy}
                    checked={form.share.includes(field)}
                    onChange={(event) =>
                      controller.change({
                        share: event.currentTarget.checked
                          ? [...form.share, field]
                          : form.share.filter((item) => item !== field),
                      })
                    }
                  />
                  {t(field)}
                </label>
              ))}
            </details>
          )}
          <fieldset className={styles.choices} disabled={busy}>
            <legend>{t("audience")}</legend>
            {(["APPROVED_FOLLOWERS", "MEMBERS"] as const).map((audience) => (
              <label className={styles.choice} key={audience}>
                <input
                  type="radio"
                  name={radioName}
                  value={audience}
                  checked={form.audience === audience}
                  onChange={() => controller.change({ audience })}
                />
                {t(audience === "MEMBERS" ? "members" : "approved")}
              </label>
            ))}
          </fieldset>
          {!editing && (
            <label className={styles.choice}>
              <input
                type="checkbox"
                checked={form.requestFeedback}
                disabled={busy}
                onChange={(event) =>
                  controller.change({
                    requestFeedback: event.currentTarget.checked,
                  })
                }
              />
              {t("feedback")}
            </label>
          )}
          {draft.lesson && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void controller.removeLesson()}
            >
              {t("removeLesson")}
            </button>
          )}
          {local?.blockers.includes("SYNC_REQUIRED") && (
            <p className={styles.notice}>{error("SYNC_REQUIRED")}</p>
          )}
          {(issue === "STALE_PREVIEW" ||
            local?.blockers.includes("STALE_PREVIEW")) &&
            (draft.attempt || editing) && (
              <button
                type="button"
                disabled={busy || (editing && !state.online)}
                onClick={() => void controller.refreshSource()}
              >
                {t(editing ? "refreshEdit" : "refreshTime")}
              </button>
            )}
          {issue === "DRAFT_CONFLICT" && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void controller.reloadDraft()}
            >
              {t("reloadDraft")}
            </button>
          )}
          {state.dirty && issue && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void controller.saveChanges()}
            >
              {t("saveDraft")}
            </button>
          )}
          <footer className={styles.footer}>
            <button
              type="button"
              className={styles.primary}
              disabled={
                busy ||
                !state.online ||
                (draft.video !== null &&
                  upload?.phase !== "ready" &&
                  upload?.phase !== "check")
              }
              onClick={() => void controller.prepareReview()}
            >
              {t(
                busy
                  ? "working"
                  : !state.online
                    ? "offline"
                    : draft.video &&
                        upload?.phase !== "ready" &&
                        upload?.phase !== "check"
                      ? "waitingVideo"
                      : "review",
              )}
            </button>
            <p className={styles.muted}>
              {t(state.dirty ? "saving" : "stored")}
            </p>
            {discardAction("discard", controller.discard)}
          </footer>
        </>
      ) : (
        <p role="status">
          {t(busy ? "load" : issue ? "nothing" : "discarded")}
        </p>
      )}
    </section>
  );
}
