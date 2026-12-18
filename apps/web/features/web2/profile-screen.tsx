import {
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
  type ReactElement,
} from "react";
import { Avatar } from "@repo/ui/avatar";
import { Button } from "@repo/ui/button";
import { ConfirmationDialog } from "@repo/ui/confirmation-dialog";
import { Icon } from "@repo/ui/icon";
import { Notice } from "@repo/ui/feedback";
import type { Locale } from "../../lib/i18n";
import { web2Copy, type Web2Copy } from "./copy";
import type { Privacy, ProfileActions, Summary } from "./profile-model";
import type { Viewer } from "./viewer";

type Navigate = (path: string) => void;

function Link({
  to,
  navigate,
  children,
  current,
  className,
  label,
}: {
  to: string;
  navigate: Navigate;
  children: ReactNode;
  current?: boolean;
  className?: string;
  label?: string;
}) {
  function open(event: MouseEvent<HTMLAnchorElement>) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
      return;
    event.preventDefault();
    navigate(to);
  }
  return (
    <a
      className={className}
      href={to}
      onClick={open}
      aria-label={label}
      aria-current={current ? "page" : undefined}
    >
      {children}
    </a>
  );
}

function MemberAvatar({ member, large }: { member: Summary; large?: boolean }) {
  const letters = member.displayName
    .trim()
    .split(/\s+/u)
    .slice(0, 2)
    .map((word) => Array.from(word)[0])
    .join("");
  return (
    <Avatar
      className={large ? "web2-avatar web2-avatar-large" : "web2-avatar"}
      src={member.avatar}
      initials={letters}
    />
  );
}

function MemberRow({
  member,
  navigate,
  children,
}: {
  member: Summary;
  navigate: Navigate;
  children?: ReactNode;
}) {
  return (
    <li className="web2-member">
      <Link
        to={`/profile/${member.handle}`}
        navigate={navigate}
        className="web2-member-link"
        label={member.displayName}
      >
        <MemberAvatar member={member} />
        <span>
          <strong>{member.displayName}</strong>
          <small>@{member.handle}</small>
        </span>
        {!children && <Icon name="right" />}
      </Link>
      {children && <div className="web2-actions">{children}</div>}
    </li>
  );
}

function PrivacyForm({
  value,
  copy,
  save,
  onEdit,
  feedback,
}: {
  value: Privacy;
  copy: Web2Copy;
  save: (value: Privacy) => void;
  onEdit: () => void;
  feedback?: ReactElement;
}) {
  const [draft, setDraft] = useState(value);
  const dirty =
    draft.visibility !== value.visibility || draft.stats !== value.stats;
  return (
    <form
      className="web2-panel web2-stack"
      aria-labelledby="profile-title"
      onChange={onEdit}
      onSubmit={(event) => {
        event.preventDefault();
        save(draft);
      }}
    >
      <fieldset
        className="web2-setting"
        aria-describedby="profile-audience-help"
      >
        <legend>{copy.profileAudience}</legend>
        {(["members", "followers"] as const).map((visibility) => (
          <label key={visibility}>
            <Icon name={visibility === "members" ? "globe" : "people"} />
            {visibility === "members"
              ? copy.publicOption
              : copy.profilePrivateOption}
            <input
              type="radio"
              name="visibility"
              value={visibility}
              checked={draft.visibility === visibility}
              onChange={() => setDraft({ ...draft, visibility })}
            />
          </label>
        ))}
        <span id="profile-audience-help">{copy.profileAudienceHelp}</span>
      </fieldset>
      <fieldset
        className="web2-setting"
        aria-describedby="training-audience-help"
      >
        <legend>{copy.statsAudience}</legend>
        {(["members", "followers", "owner"] as const).map((stats) => (
          <label key={stats}>
            <Icon
              name={
                { members: "globe", followers: "people", owner: "lock" }[
                  stats
                ] as "globe" | "people" | "lock"
              }
            />
            {
              {
                members: copy.publicOption,
                followers: copy.followersOption,
                owner: copy.onlyMe,
              }[stats]
            }
            <input
              type="radio"
              name="stats"
              value={stats}
              checked={draft.stats === stats}
              onChange={() => setDraft({ ...draft, stats })}
            />
          </label>
        ))}
        <span id="training-audience-help">{copy.statsAudienceHelp}</span>
      </fieldset>
      {feedback || (
        <p className="web2-save-status" role="status">
          {dirty ? copy.unsaved : copy.preferencesSaved}
        </p>
      )}
      <Button type="submit" disabled={!dirty}>
        {copy.save}
      </Button>
    </form>
  );
}

export function ProfileScreen({
  viewer,
  locale,
  destination,
  navigate,
  actions,
  logout,
}: {
  viewer: Viewer;
  locale: Locale;
  destination: string;
  navigate: Navigate;
  actions: ProfileActions;
  logout: (switchAccount: boolean) => void;
}) {
  const copy = web2Copy[locale];
  const title = useRef<HTMLHeadingElement>(null);
  const [feedback, setFeedback] = useState<
    | "saved"
    | "approved"
    | "declined"
    | "removed"
    | "requestSent"
    | "unavailable"
  >();
  const [, refresh] = useState(0);
  const [query, setQuery] = useState("");
  const ownPath = `/profile/${viewer.handle}`;
  const [, section, identifier] = destination.split("/");
  const own = destination === ownPath;
  const profile =
    section === "profile" && identifier ? actions.profile(identifier) : null;
  const details = profile?.details;
  const post =
    section === "post" && identifier ? actions.post(identifier) : null;
  const privacy = section === "settings" ? actions.privacy() : null;
  const incoming =
    own || section === "requests" ? actions.relationships() : null;
  const feedbackNotice = feedback && (
    <Notice
      tone={feedback === "unavailable" ? "error" : "success"}
      title={copy[feedback]}
      live
    />
  );
  const number = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  let content: ReactNode;
  let headingText = copy.deniedTitle;

  useEffect(() => {
    title.current?.focus();
  }, []);

  function update(ok: boolean, success: typeof feedback) {
    setFeedback(ok ? success : "unavailable");
    refresh((change) => change + 1);
  }

  if (profile) {
    headingText = profile.displayName;
    const followLabel =
      profile.relationship === "following"
        ? copy.unfollow
        : profile.relationship === "pending"
          ? copy.cancelRequest
          : profile.visibility === "followers"
            ? copy.privateFollow
            : copy.publicFollow;
    content = (
      <>
        <section className="web2-profile" aria-labelledby="profile-title">
          <div className="cube-art web2-cover" aria-hidden="true" />
          <div className="web2-profile-body">
            <div className="web2-profile-heading">
              <MemberAvatar member={profile} large />
              {own ? (
                <Link
                  className="web2-link-button"
                  to="/settings/privacy"
                  navigate={navigate}
                >
                  {copy.privacy}
                </Link>
              ) : (
                <div className="web2-follow web2-stack">
                  <Button
                    variant={
                      profile.relationship === "none" ? "primary" : "secondary"
                    }
                    onClick={() => {
                      const status = actions.toggleFollow(profile.handle);
                      update(
                        true,
                        status === "pending" ? "requestSent" : undefined,
                      );
                    }}
                  >
                    {followLabel}
                  </Button>
                  {profile.relationship === "pending" && (
                    <span>{copy.requestPending}</span>
                  )}
                </div>
              )}
            </div>
            <div className="web2-identity">
              <h1 ref={title} id="profile-title" tabIndex={-1}>
                {headingText}
              </h1>
              <p className="web2-handle-line">
                <span>@{profile.handle}</span>
                <span className="web2-visibility">
                  <Icon
                    name={profile.visibility === "followers" ? "lock" : "globe"}
                  />
                  {profile.visibility === "followers"
                    ? copy.privateProfile
                    : copy.publicProfile}
                </span>
              </p>
            </div>
            {details && (
              <>
                {details.bio && <p>{copy[details.bio]}</p>}
                <p className="web2-member-since">
                  {copy.memberSince}{" "}
                  {new Intl.DateTimeFormat(locale, {
                    month: "long",
                    year: "numeric",
                    timeZone: "UTC",
                  }).format(new Date(details.createdAt))}
                </p>
                <dl className="web2-counts">
                  <div>
                    <dt>{copy.followers}</dt>
                    <dd>{details.followers}</dd>
                  </div>
                  <div>
                    <dt>{copy.following}</dt>
                    <dd>{details.following}</dd>
                  </div>
                </dl>
              </>
            )}
          </div>
        </section>
        {incoming && (
          <Link
            className="web2-request-link"
            to="/requests"
            navigate={navigate}
          >
            <Icon name="people" />
            {copy.requests}
            {incoming.pending.length > 0 && (
              <span className="web2-chip">{incoming.pending.length}</span>
            )}
            <Icon name="right" />
          </Link>
        )}
        {!details ? (
          <section
            className="web2-panel web2-stack web2-restricted"
            aria-labelledby="restricted-title"
          >
            <span className="web2-auth-stamp">
              <Icon name="lock" />
            </span>
            <h2 id="restricted-title">{copy.privateTitle}</h2>
            <p>{copy.privateDetail}</p>
          </section>
        ) : (
          <div className="web2-profile-columns">
            <section
              className="web2-panel web2-stack"
              aria-labelledby="stats-heading"
            >
              <h2 id="stats-heading">
                <Icon name="performance" />
                {copy.stats}
              </h2>
              {details.stats && details.stats !== "hidden" ? (
                <dl className="web2-stats">
                  <div>
                    <dt>{copy.personalBest}</dt>
                    <dd>{number.format(details.stats.best)} s</dd>
                  </div>
                  <div>
                    <dt>{copy.average}</dt>
                    <dd>{number.format(details.stats.average)} s</dd>
                  </div>
                  <div>
                    <dt>{copy.solves}</dt>
                    <dd>{details.stats.solves}</dd>
                  </div>
                </dl>
              ) : (
                <p>
                  {details.stats === "hidden" ? copy.hiddenStats : copy.noStats}
                </p>
              )}
            </section>
            <section
              className="web2-panel web2-stack"
              aria-labelledby="posts-heading"
            >
              <h2 id="posts-heading">
                <Icon name="comment" />
                {copy.posts}
              </h2>
              {details.post ? (
                <>
                  <strong>{copy.postTitle}</strong>
                  <p>{copy.postNote}</p>
                  <Link to="/post/quiet-cross" navigate={navigate}>
                    {copy.readPost}
                  </Link>
                </>
              ) : (
                <p>{copy.noPosts}</p>
              )}
            </section>
          </div>
        )}
      </>
    );
  } else {
    if (section === "members") {
      headingText = copy.memberDirectory;
      const search = query
        .trim()
        .replace(/^@/, "")
        .toLocaleLowerCase(locale)
        .normalize("NFD")
        .replace(/\p{M}/gu, "");
      const members = actions
        .directory()
        .filter((member) =>
          `${member.handle} ${member.displayName}`
            .toLocaleLowerCase(locale)
            .normalize("NFD")
            .replace(/\p{M}/gu, "")
            .includes(search),
        );
      content = (
        <>
          <label className="web2-search">
            <Icon name="search" />
            <input
              type="search"
              aria-label={copy.searchMembers}
              placeholder={copy.searchMembers}
              value={query}
              onChange={(event) => setQuery(event.currentTarget.value)}
            />
          </label>
          {members.length ? (
            <ul className="web2-list">
              {members.map((member) => (
                <MemberRow
                  key={member.handle}
                  member={member}
                  navigate={navigate}
                />
              ))}
            </ul>
          ) : (
            <p role="status">{copy.noMembers}</p>
          )}
        </>
      );
    } else if (section === "requests" && incoming) {
      headingText = copy.followers;
      content = (
        <>
          <p>{copy.requestsIntro}</p>
          <div className="web2-profile-columns">
            <section
              className="web2-panel web2-stack"
              aria-labelledby="requests-heading"
            >
              <h2 id="requests-heading">{copy.requester}</h2>
              {incoming.pending.length ? (
                <ul className="web2-list">
                  {incoming.pending.map((member) => (
                    <MemberRow
                      key={member.handle}
                      member={member}
                      navigate={navigate}
                    >
                      <Button
                        onClick={() =>
                          update(
                            actions.decide(member.handle, true),
                            "approved",
                          )
                        }
                        className="web2-approve"
                        aria-label={`${copy.approve} · ${member.displayName}`}
                      >
                        <Icon name="check" />
                      </Button>
                      <Button
                        variant="secondary"
                        onClick={() =>
                          update(
                            actions.decide(member.handle, false),
                            "declined",
                          )
                        }
                        aria-label={`${copy.decline} · ${member.displayName}`}
                      >
                        <Icon name="close" />
                      </Button>
                    </MemberRow>
                  ))}
                </ul>
              ) : (
                <p>{copy.noRequests}</p>
              )}
            </section>
            <section
              className="web2-panel web2-stack"
              aria-labelledby="followers-heading"
            >
              <h2 id="followers-heading">{copy.followers}</h2>
              {incoming.followers.length ? (
                <ul className="web2-list">
                  {incoming.followers.map((member) => (
                    <MemberRow
                      key={member.handle}
                      member={member}
                      navigate={navigate}
                    >
                      <ConfirmationDialog
                        destructive
                        title={copy.removeNamed(member.displayName)}
                        description={copy.removeDetail}
                        triggerLabel={copy.remove}
                        cancelLabel={copy.cancel}
                        confirmLabel={copy.remove}
                        failureLabel={copy.unavailable}
                        onConfirm={() => {
                          if (!actions.remove(member.handle))
                            throw new Error("Follower unavailable");
                          update(true, "removed");
                        }}
                      />
                    </MemberRow>
                  ))}
                </ul>
              ) : (
                <p>{copy.noFollowers}</p>
              )}
            </section>
          </div>
        </>
      );
    } else if (privacy) {
      headingText = copy.privacyTitle;
      content = (
        <>
          <p>{copy.privacyIntro}</p>
          <PrivacyForm
            feedback={feedbackNotice}
            value={privacy}
            copy={copy}
            save={(value) => update(actions.savePrivacy(value), "saved")}
            onEdit={() => {
              if (feedback === "saved") setFeedback(undefined);
            }}
          />
        </>
      );
    } else if (post) {
      headingText = copy.postTitle;
      content = (
        <div className="web2-panel web2-stack">
          <Link to={`/profile/${post.handle}`} navigate={navigate}>
            {post.displayName}
          </Link>
          <p>{copy.postNote}</p>
        </div>
      );
    } else {
      content = (
        <>
          <p>{copy.deniedDetail}</p>
          <Link to="/members" navigate={navigate}>
            {copy.backMembers}
          </Link>
        </>
      );
    }
    content = (
      <section
        className="web2-plain web2-stack"
        aria-labelledby="profile-title"
      >
        <h1 ref={title} id="profile-title" tabIndex={-1}>
          {headingText}
        </h1>
        {content}
      </section>
    );
  }

  return (
    <div className="web2-account">
      <div className="web2-account-bar">
        <nav className="web2-app-nav" aria-label={copy.ownProfile}>
          <Link to={ownPath} navigate={navigate} current={own}>
            <Icon name="profile" />
            {copy.own}
          </Link>
          <Link
            to="/members"
            navigate={navigate}
            current={section === "members"}
          >
            <Icon name="explore" />
            {copy.members}
          </Link>
          <Link to="/settings/privacy" navigate={navigate} current={!!privacy}>
            <Icon name="settings" />
            {copy.privacy}
          </Link>
        </nav>
        <details className="web2-account-menu">
          <summary>
            {copy.signedInAs} @{viewer.handle}
          </summary>
          <div className="web2-stack">
            <Button variant="secondary" onClick={() => logout(true)}>
              {copy.switchAccount}
            </Button>
            <Button variant="quiet" onClick={() => logout(false)}>
              {copy.signOut}
            </Button>
          </div>
        </details>
      </div>
      {!privacy && feedbackNotice}
      <div className="web2-stack web2-enter">{content}</div>
    </div>
  );
}
