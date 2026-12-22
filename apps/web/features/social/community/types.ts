// Narrow structural projections of be2-identity-1 (services/api/schema/profiles.graphql)
// and be4-posts-1 (services/api/schema/posts.graphql) that WEB4-C reads.
// Field names, enum strings and nullability match the SDL. INT binds these
// to the generated WEB4-DATA client; the generated types are wider and
// structurally assignable.

export type CommunityLocale = "pt-BR" | "en";

export type ProfileVisibility = "PUBLIC" | "PRIVATE";
export type StatisticsVisibility = "AUDIENCE" | "ONLY_ME";
export type FollowState = "NONE" | "PENDING" | "ACCEPTED";
export type PostReactionKind = "LIKE" | "LOVE" | "FIRE" | "CLAP";
export type FeedKind = "FOLLOWING" | "DISCOVERY" | "SAVED";

export const reactionKinds: readonly PostReactionKind[] = [
  "LIKE",
  "LOVE",
  "FIRE",
  "CLAP",
];

export type MemberSummary = {
  id: string;
  handle: string;
  displayName: string;
};

export type PageInfo = {
  /** Opaque, bound to viewer and list. Null on an empty page. */
  endCursor: string | null;
  hasNextPage: boolean;
};

export type MemberConnection = {
  nodes: MemberSummary[];
  pageInfo: PageInfo;
};

export type FollowRequest = {
  requester: MemberSummary;
  requestedAt: string;
};

export type FollowRequestConnection = {
  nodes: FollowRequest[];
  pageInfo: PageInfo;
};

/** Profile as the viewer sees it. Counts and followers are null without access. */
export type Profile = {
  id: string;
  handle: string;
  displayName: string;
  visibility: ProfileVisibility;
  isViewer: boolean;
  viewerFollowState: FollowState;
  followsViewer: boolean;
  canViewContent: boolean;
  canViewStatistics: boolean;
  followerCount: number | null;
  followingCount: number | null;
  /** First page only: DATA's Profile query uses the default arguments. */
  followers: MemberConnection | null;
  settings: { statisticsVisibility: StatisticsVisibility } | null;
};

export type UpdateProfileInput = {
  displayName?: string | null;
  visibility?: ProfileVisibility | null;
  statisticsVisibility?: StatisticsVisibility | null;
};

/** The Post fields C reads. A passes its server post; DATA returns PostFields. */
export type InteractionPost = {
  id: string;
  author: MemberSummary;
  reactionCount: number;
  commentCount: number;
  viewerReaction: PostReactionKind | null;
  viewerSaved: boolean;
};

export type PostComment = {
  id: string;
  author: MemberSummary;
  text: string;
  createdAt: string;
  parentId: string | null;
  replyCount: number;
};

export type PostCommentConnection = {
  nodes: PostComment[];
  pageInfo: PageInfo;
};

export type PostReaction = {
  member: MemberSummary;
  kind: PostReactionKind;
};

export type PostReactionConnection = {
  nodes: PostReaction[];
  pageInfo: PageInfo;
};

type Page = { first?: number | null; after?: string | null };

/**
 * The session-bound subset of the WEB4-DATA SocialClient that WEB4-C calls.
 * Exact root field names, one object of named root arguments plus an
 * optional AbortSignal, unwrapped field value. Rejections carry a
 * SocialError-like `{ code, outcome?, reason?, retryAfterSeconds? }`.
 * Profile operations take no operationId; only the schema's own
 * operationId arguments are sent.
 */
export type CommunityClient = {
  /**
   * Accepted DATA `Profile($handle, $followersFirst, $followersAfter)`.
   * Without the follower arguments the server returns its default page.
   */
  profile(
    args: {
      handle: string;
      followersFirst?: number | null;
      followersAfter?: string | null;
    },
    signal?: AbortSignal,
  ): Promise<Profile | null>;
  followRequests(
    args: Page,
    signal?: AbortSignal,
  ): Promise<FollowRequestConnection>;
  updateProfile(
    args: { input: UpdateProfileInput },
    signal?: AbortSignal,
  ): Promise<Profile>;
  requestFollow(
    args: { memberId: string },
    signal?: AbortSignal,
  ): Promise<Profile>;
  decideFollow(
    args: { requesterId: string; accept: boolean },
    signal?: AbortSignal,
  ): Promise<FollowState>;
  unfollow(args: { memberId: string }, signal?: AbortSignal): Promise<Profile>;
  removeFollower(
    args: { memberId: string },
    signal?: AbortSignal,
  ): Promise<boolean>;
  setMemberBlocked(
    args: { memberId: string; blocked: boolean; operationId: string },
    signal?: AbortSignal,
  ): Promise<boolean>;
  setPostReaction(
    args: {
      postId: string;
      reaction?: PostReactionKind | null;
      operationId: string;
    },
    signal?: AbortSignal,
  ): Promise<InteractionPost>;
  setPostSaved(
    args: { postId: string; saved: boolean; operationId: string },
    signal?: AbortSignal,
  ): Promise<InteractionPost>;
  postComments(
    args: { postId: string; parentId?: string | null } & Page,
    signal?: AbortSignal,
  ): Promise<PostCommentConnection>;
  addPostComment(
    args: {
      postId: string;
      parentId?: string | null;
      text: string;
      operationId: string;
    },
    signal?: AbortSignal,
  ): Promise<PostComment>;
  postReactions(
    args: { postId: string } & Page,
    signal?: AbortSignal,
  ): Promise<PostReactionConnection>;
};

/**
 * Follower pages beyond the first, normally `profileFollowersFrom(client)`.
 * Resolves null when the viewer can no longer see the profile content.
 */
export type ProfileFollowers = (
  args: { handle: string } & Page,
  signal?: AbortSignal,
) => Promise<MemberConnection | null>;

/** Internal destinations. Only opaque identifiers travel. */
export type Destination =
  | { kind: "feed"; feedKind: FeedKind }
  | { kind: "post"; postId: string }
  | { kind: "profile"; handle: string }
  | { kind: "requests" }
  | { kind: "composer"; draftId?: undefined; attemptId?: undefined }
  | { kind: "composer"; draftId: string; attemptId?: undefined }
  | { kind: "composer"; attemptId: string; draftId?: undefined }
  | { kind: "edit"; postId: string }
  | { kind: "timer" };

/** Invalidation messages. They never carry response bodies. */
export type Change =
  | { kind: "post"; postId: string }
  | { kind: "access"; memberId: string }
  | { kind: "session" };

/** Inbound invalidations supplied by INT (other modules, other tabs). */
export type ChangeSource = {
  subscribe(listener: (change: Change) => void): () => void;
};
