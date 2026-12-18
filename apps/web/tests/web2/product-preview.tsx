import { useEffect, useRef, useState, type ReactNode } from "react";
import { AppShell } from "@repo/ui/navigation";
import { Avatar } from "@repo/ui/avatar";
import { Button } from "@repo/ui/button";
import { ConfirmationDialog } from "@repo/ui/confirmation-dialog";
import { FeedTabs } from "@repo/ui/feed-tabs";
import { Notice } from "@repo/ui/feedback";
import { Icon } from "@repo/ui/icon";
import { Post, type PostResult } from "@repo/ui/post";
import { Brand } from "../../components/brand";
import { web2Copy } from "../../features/web2/copy";
import type { Summary } from "../../features/web2/profile-model";
import type { Viewer } from "../../features/web2/viewer";
import type { Locale } from "../../lib/i18n";
import {
  draftAttemptId,
  draftPath,
  isProductPath,
  productPaths as paths,
} from "./destinations";
import { productCopy, type ProductCopy } from "./product-copy";
import { SuneLesson } from "./sune-lesson";
import type { ProfileFixture } from "./profile-fixture";
import "./product.css";

const sampleVideo = {
  src: "/art/solve.webm",
  poster: "/art/solve.webp",
  durationLabel: "0:02",
};
const publicationDate = "2026-12-18T12:00:00Z";
// Fixed illustrative series. The chart and its text equivalent read the same samples.
const times = [
  12.1, 11.36, 11.8, 10.77, 11.54, 10.71, 11.09, 10.8, 10.42, 9.9, 10.31, 8.42,
];
const trend = times.map(
  (time, index) => `${index * 20} ${(50 - (time - 8.42) * 11).toFixed(1)}`,
);
const scrambles = [
  ["U2 R′ F2 L D2 B′ U R2 F D′", "L2 B2 D F′ R2 U′ L2 B U2 R"],
  ["R2 U′ F L2 U B2 D′ R F2 U", "B′ U2 R′ B2 U2 L′ F2 D2 R2"],
];
const rafa = { name: "Rafa Lima", initials: "RL", avatar: "/art/rafa.svg" };

function timeValue(locale: Locale, value: number) {
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

type EligibleFeedPost = ReturnType<ProfileFixture["feedPost"]>;

function postAuthor(name: string, avatar?: string) {
  const initials = name
    .trim()
    .split(/\s+/u)
    .slice(0, 2)
    .map((word) => Array.from(word)[0])
    .join("");
  return { name, initials, avatar };
}

function Feed({
  copy,
  eligiblePost,
  result,
  onLearn,
}: {
  copy: ProductCopy;
  eligiblePost: EligibleFeedPost;
  result: PostResult;
  onLearn: () => void;
}) {
  const [liked, setLiked] = useState(false);
  const [saved, setSaved] = useState(false);
  const [comments, setComments] = useState(false);
  const solve = eligiblePost && (
    <Post
      author={postAuthor(
        eligiblePost.author.displayName,
        eligiblePost.author.avatar,
      )}
      published={{ dateTime: publicationDate, label: copy.elapsed }}
      caption={copy.firstPost}
      result={result}
      video={sampleVideo}
      labels={copy}
      actions={{
        heart: {
          label: copy.like,
          count: liked ? "125" : "124",
          pressed: liked,
          onClick: () => setLiked(!liked),
        },
        comment: {
          label: copy.comment,
          count: "1",
          pressed: comments,
          onClick: () => setComments(!comments),
        },
        bookmark: {
          label: copy.save,
          pressed: saved,
          onClick: () => setSaved(!saved),
        },
      }}
    >
      {comments && <p className="product-comment">{copy.sampleComment}</p>}
    </Post>
  );
  const lesson = (
    <Post
      author={rafa}
      published={{ dateTime: publicationDate, label: copy.elapsed }}
      caption={copy.secondPost}
      labels={copy}
    >
      <Button variant="secondary" onClick={onLearn}>
        <Icon name="learn" />
        Sune
      </Button>
    </Post>
  );
  return (
    <FeedTabs
      label={copy.feeds}
      tabs={{
        following: {
          label: copy.following,
          content: (
            <>
              {eligiblePost?.following && solve}
              {lesson}
            </>
          ),
        },
        forYou: {
          label: copy.forYou,
          content: (
            <>
              {lesson}
              {solve}
            </>
          ),
        },
      }}
    />
  );
}

type Attempt = { id: number; time: number };
type AttemptDraft = { attempt: Attempt; caption: string; video: boolean };

function emptyDraft(attempt: Attempt): AttemptDraft {
  return { attempt, caption: "", video: false };
}

function Timer({
  locale,
  copy,
  attempt,
  earlierDrafts,
  running,
  toggle,
  onDraft,
}: {
  locale: Locale;
  copy: ProductCopy;
  attempt: Attempt;
  earlierDrafts: AttemptDraft[];
  running: boolean;
  toggle: () => void;
  onDraft: (attempt: Attempt) => void;
}) {
  const { time } = attempt;
  const [scramble, setScramble] = useState(0);
  const readings = times.map((value) => timeValue(locale, value));
  return (
    <section className="product-pad product-timer" aria-label={copy.timer}>
      <span className="product-session">
        3×3 <span>{copy.session}</span>
      </span>
      <div className="product-scramble">
        <p aria-label={copy.scramble}>
          {scrambles[scramble]?.map((line) => (
            <span key={line}>{line}</span>
          ))}
        </p>
        <Button
          variant="quiet"
          aria-label={copy.nextScramble}
          disabled={running}
          onClick={() => setScramble(1 - scramble)}
        >
          <Icon name="shuffle" />
        </Button>
      </div>
      <div className="product-time">
        <button
          type="button"
          aria-label={running ? copy.stop : copy.start}
          onClick={toggle}
        >
          {timeValue(locale, running ? 0 : time)}
        </button>
        <span
          role="status"
          className={running ? "product-clock-status" : "product-medal"}
        >
          {!running && <Icon name="competitions" />}
          {running ? (
            copy.measuring
          ) : (
            <>
              <span className="product-visually-hidden">
                {copy.stopped} · {timeValue(locale, time)} s ·{" "}
              </span>
              {copy.best}
            </>
          )}
        </span>
      </div>
      <section className="product-training" aria-label={copy.training}>
        <div className="product-row">
          <h2>{copy.training}</h2>
          <details className="product-readings">
            <summary>{copy.history}</summary>
            <p>{copy.trend}</p>
            <ol>
              {readings.map((reading, index) => (
                <li key={times[index]}>{reading} s</li>
              ))}
            </ol>
          </details>
        </div>
        <svg
          className="product-trend"
          viewBox="0 0 220 55"
          preserveAspectRatio="none"
          role="img"
          aria-label={`${copy.trend}. ${readings.join("; ")}`}
        >
          <defs>
            <linearGradient id="trend-fill" x2="0" y2="1">
              <stop stopColor="currentColor" stopOpacity=".27" />
              <stop offset="1" stopColor="currentColor" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={`M${trend.join("L")}V55H0Z`} fill="url(#trend-fill)" />
          <path
            d={`M${trend.join("L")}`}
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <dl className="product-metrics">
          <div>
            <dt>Ao5</dt>
            <dd>{timeValue(locale, 10.21)}</dd>
          </div>
          <div>
            <dt>Ao12</dt>
            <dd>{timeValue(locale, 10.87)}</dd>
          </div>
          <div>
            <dt>{copy.best}</dt>
            <dd>{readings.at(-1)}</dd>
          </div>
        </dl>
      </section>
      <Button disabled={running} onClick={() => onDraft(attempt)}>
        <Icon name="share" />
        {copy.share}
      </Button>
      <p className="product-sample">{copy.sampleTime}</p>
      {earlierDrafts.length > 0 && (
        <details className="product-earlier-drafts">
          <summary>{copy.earlierDrafts}</summary>
          <div className="web2-stack">
            {earlierDrafts.map(({ attempt }) => (
              <Button
                key={attempt.id}
                variant="secondary"
                onClick={() => onDraft(attempt)}
              >
                {copy.resumeAttempt(
                  attempt.id,
                  `${timeValue(locale, attempt.time)} s`,
                )}
              </Button>
            ))}
          </div>
        </details>
      )}
    </section>
  );
}

function Draft({
  copy,
  locale,
  draft,
  viewer,
  member,
  onEdit,
}: {
  copy: ProductCopy;
  locale: Locale;
  draft: AttemptDraft;
  viewer: Viewer;
  member: Summary | null;
  onEdit: (draft: AttemptDraft) => void;
}) {
  const { attempt, caption, video } = draft;
  const result: PostResult = {
    time: `${timeValue(locale, attempt.time)} s`,
    event: "3×3",
    source: "timer",
  };
  const [preview, setPreview] = useState(false);
  const [published, setPublished] = useState(false);
  const author = postAuthor(viewer.displayName, member?.avatar);
  return (
    <section className="product-pad product-draft" aria-label={copy.draft}>
      <div className="cc-post-author">
        <Avatar initials={author.initials} src={author.avatar} />
        <div>
          <strong>{author.name}</strong>
          <p>@{viewer.handle}</p>
        </div>
      </div>
      <div className="cube-art product-result-card">
        <span>
          {result.event} / {copy.timer}
        </span>
        <strong>{result.time}</strong>
      </div>
      <label className="product-caption">
        {copy.caption}
        <textarea
          maxLength={280}
          value={caption}
          placeholder={copy.captionHint}
          onChange={(event) => {
            onEdit({ ...draft, caption: event.currentTarget.value });
            setPreview(false);
            setPublished(false);
          }}
        />
      </label>
      <Button
        variant="secondary"
        onClick={() => {
          onEdit({ ...draft, video: !video });
          setPreview(false);
          setPublished(false);
        }}
      >
        <Icon name={video ? "close" : "create"} />
        {video ? copy.detach : copy.attach}
      </Button>
      <p className="product-note">{copy.videoRule}</p>
      <p className="product-audience">
        <Icon name={member?.visibility === "members" ? "globe" : "people"} />
        {member?.visibility === "members"
          ? web2Copy[locale].publicOption
          : copy.audience}
      </p>
      <Button
        aria-expanded={preview}
        aria-controls="draft-preview"
        onClick={() => setPreview(!preview)}
      >
        <Icon name="eye" />
        {copy.preview}
      </Button>
      <div id="draft-preview" hidden={!preview}>
        {preview && (
          <>
            <Post
              author={author}
              published={{ dateTime: publicationDate, label: copy.now }}
              result={result}
              caption={caption}
              video={video ? sampleVideo : undefined}
              labels={copy}
            />
            <ConfirmationDialog
              title={copy.publishTitle}
              description={copy.publishDetail}
              triggerLabel={copy.publish}
              confirmLabel={copy.publish}
              cancelLabel={copy.cancel}
              failureLabel={copy.publishFailed}
              onConfirm={() => setPublished(true)}
            >
              <p>
                {result.time} · {video ? copy.video : copy.timer}
              </p>
              {caption && <p>{caption}</p>}
            </ConfirmationDialog>
          </>
        )}
      </div>
      {published && <Notice tone="success" title={copy.published} live />}
    </section>
  );
}

export function ProductPreview({
  viewer,
  member,
  feedPost,
  locale,
  destination,
  navigate,
  logout,
  fallback,
  children,
}: {
  viewer: Viewer;
  member: Summary | null;
  feedPost: EligibleFeedPost;
  locale: Locale;
  destination: string;
  navigate: (path: string) => void;
  logout: (switchAccount: boolean) => void;
  fallback: boolean;
  children: ReactNode;
}) {
  const copy = productCopy[locale];
  const account = web2Copy[locale];
  const title = useRef<HTMLHeadingElement>(null);
  const [running, setRunning] = useState(false);
  const [attempt, setAttempt] = useState<Attempt>({ id: 1, time: 8.42 });
  const [drafts, setDrafts] = useState<AttemptDraft[]>([]);
  const [step, setStep] = useState(0);
  const ownPath = `/profile/${viewer.handle}`;
  const privacyPath = "/settings/privacy";
  const product = isProductPath(destination);
  const draftId = draftAttemptId(destination);
  const draftRoute = destination === paths.draft || draftId !== null;
  const draft =
    draftId === null || draftId === attempt.id
      ? (drafts.find((item) => item.attempt.id === attempt.id) ??
        emptyDraft(attempt))
      : drafts.find((item) => item.attempt.id === draftId);
  const active =
    destination === paths.feed
      ? "home"
      : destination === paths.timer || draftRoute
        ? "timer"
        : destination === paths.learn || destination === paths.practice
          ? "learn"
          : destination === "/members" ||
              (destination.startsWith("/profile/") && destination !== ownPath)
            ? "explore"
            : "profile";
  const heading = draftRoute
    ? copy.draft
    : ({
        [paths.timer]: copy.timer,
        [paths.learn]: copy.learn,
        [paths.practice]: copy.practiceTitle,
        "/members": account.members,
        "/requests": account.requests,
        "/settings/privacy": account.privacy,
      }[destination] ??
      (destination.startsWith("/profile/")
        ? `@${destination.split("/")[2]}`
        : ""));
  const feed = destination === paths.feed;
  const canDraft = !running;
  const destinations = {
    home: { label: copy.home, href: paths.feed },
    explore: { label: account.members, href: "/members" },
    timer: { label: copy.timer, href: paths.timer },
    learn: { label: copy.learn, href: paths.learn },
    profile: { label: account.own, href: ownPath },
  };

  useEffect(() => {
    if (product) title.current?.focus({ preventScroll: true });
  }, [destination, product]);

  function toggleTimer() {
    if (running) {
      setAttempt((previous) => ({
        id: previous.id + 1,
        time: previous.time === 8.42 ? 8.17 : 8.42,
      }));
    }
    setRunning(!running);
  }

  function openDraft(selected: Attempt) {
    setDrafts((current) =>
      current.some((item) => item.attempt.id === selected.id)
        ? current
        : [...current, emptyDraft(selected)],
    );
    navigate(draftPath(selected.id));
  }

  function updateDraft(edited: AttemptDraft) {
    setDrafts((current) =>
      current.some((item) => item.attempt.id === edited.attempt.id)
        ? current.map((item) =>
            item.attempt.id === edited.attempt.id ? edited : item,
          )
        : [...current, edited],
    );
  }

  return (
    <AppShell
      brand={<Brand />}
      navigationLabel={copy.navigation}
      active={active}
      destinations={destinations}
      skipLabel={account.skip}
      onNavigate={navigate}
      toolbar={
        <header className="web2-account-bar product-toolbar">
          {feed ? (
            <Brand />
          ) : product || destination !== ownPath ? (
            <Button
              variant="quiet"
              aria-label={copy.back}
              onClick={() =>
                navigate(
                  draftRoute
                    ? paths.timer
                    : destination === paths.practice
                      ? paths.learn
                      : active === "explore" && destination !== "/members"
                        ? "/members"
                        : ownPath,
                )
              }
            >
              <Icon name="back" />
            </Button>
          ) : (
            <span />
          )}
          {feed ? (
            <h1 className="product-visually-hidden" tabIndex={-1} ref={title}>
              {copy.home}
            </h1>
          ) : product ? (
            <h1 tabIndex={-1} ref={title}>
              {heading}
            </h1>
          ) : (
            <strong>{heading}</strong>
          )}
          <div className="product-tools">
            {feed && (
              <Button
                variant="quiet"
                aria-label={copy.create}
                disabled={!canDraft}
                onClick={() => openDraft(attempt)}
              >
                <Icon name="create" />
              </Button>
            )}
            {(feed || destination === "/members") && (
              <Button
                variant="quiet"
                aria-label={copy.notifications}
                onClick={() => navigate("/requests")}
              >
                <Icon name={feed ? "notifications" : "people"} />
              </Button>
            )}
            {destination === ownPath && (
              <nav aria-label={account.privacy}>
                <a
                  href={privacyPath}
                  aria-label={account.privacy}
                  onClick={(event) => {
                    if (
                      event.metaKey ||
                      event.ctrlKey ||
                      event.shiftKey ||
                      event.altKey
                    )
                      return;
                    event.preventDefault();
                    navigate(privacyPath);
                  }}
                >
                  <Icon name="settings" />
                </a>
              </nav>
            )}
            <details className="web2-account-menu" key={destination}>
              <summary aria-label={`${account.signedInAs} @${viewer.handle}`}>
                <Icon name="profile" />
              </summary>
              <div className="web2-stack">
                <p>
                  {account.signedInAs} @{viewer.handle}
                </p>
                <Button variant="secondary" onClick={() => logout(true)}>
                  {account.switchAccount}
                </Button>
                <Button variant="quiet" onClick={() => logout(false)}>
                  {account.signOut}
                </Button>
              </div>
            </details>
          </div>
        </header>
      }
    >
      {feed && (
        <Feed
          copy={copy}
          eligiblePost={feedPost}
          result={{
            time: `${timeValue(locale, 8.42)} s`,
            event: "3×3",
            source: "timer",
          }}
          onLearn={() => navigate(paths.learn)}
        />
      )}
      {destination === paths.timer && (
        <Timer
          locale={locale}
          copy={copy}
          attempt={attempt}
          earlierDrafts={drafts.filter(
            (item) => item.attempt.id !== attempt.id,
          )}
          running={running}
          toggle={toggleTimer}
          onDraft={openDraft}
        />
      )}
      {draftRoute &&
        (draft ? (
          <Draft
            key={draft.attempt.id}
            copy={copy}
            locale={locale}
            draft={draft}
            viewer={viewer}
            member={member}
            onEdit={updateDraft}
          />
        ) : (
          <div className="product-pad">
            <Notice tone="info" title={copy.draftUnavailable} />
          </div>
        ))}
      {(destination === paths.learn || destination === paths.practice) && (
        <SuneLesson
          copy={copy}
          step={step}
          onStep={setStep}
          fallback={fallback}
          practicing={destination === paths.practice}
          onNavigate={navigate}
        />
      )}
      {!product && children}
      {destination === "/members" && (
        <div className="product-pad product-community-learn">
          <h2>{copy.learn}</h2>
          <Button variant="secondary" onClick={() => navigate(paths.learn)}>
            <Icon name="learn" />
            Sune
          </Button>
        </div>
      )}
    </AppShell>
  );
}
