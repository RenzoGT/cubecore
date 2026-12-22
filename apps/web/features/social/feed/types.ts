// Narrow structural projections of be4-posts-1 (services/api/schema/posts.graphql)
// and be2-identity-1 (profiles.graphql). INT binds these to the generated
// WEB4-DATA client. Field names, enum strings and nullability match the SDL.

export type FeedLocale = "pt-BR" | "en";

export type FeedKind = "FOLLOWING" | "DISCOVERY" | "SAVED";
export type FollowState = "NONE" | "PENDING" | "ACCEPTED";
export type PostAudience = "APPROVED_FOLLOWERS" | "MEMBERS";
export type PostResultSource = "TIMER" | "MANUAL";
export type PostResultPenalty = "OK" | "PLUS_TWO" | "DNF";
export type PostReactionKind = "LIKE" | "LOVE" | "FIRE" | "CLAP";
export type PostMediaPurpose = "POSTER" | "PLAYBACK";

export type MemberSummary = {
  id: string;
  handle: string;
  displayName: string;
};

export type PostAverage = {
  effectiveMs: number | null;
  dnf: boolean;
};

export type PostResult = {
  source: PostResultSource;
  event: string;
  rawMs: number | null;
  penalty: PostResultPenalty;
  effectiveMs: number | null;
  scramble: string | null;
  method: string | null;
  equipment: string | null;
  ao5: PostAverage | null;
  ao12: PostAverage | null;
};

export type PostMedia = {
  id: string;
  kind: "VIDEO";
  durationMs: number;
  width: number;
  height: number;
};

export type PostLesson = {
  lessonId: string;
  revision: number;
  fixture: boolean;
};

export type FeedPost = {
  id: string;
  revision: number;
  author: MemberSummary;
  authorFollowState: FollowState;
  publishedAt: string;
  editedAt: string | null;
  caption: string;
  audience: PostAudience;
  requestFeedback: boolean;
  lesson: PostLesson | null;
  media: PostMedia | null;
  result: PostResult | null;
  solve: boolean;
  reactionCount: number;
  commentCount: number;
  viewerReaction: PostReactionKind | null;
  viewerSaved: boolean;
};

export type PageInfo = {
  endCursor: string | null;
  hasNextPage: boolean;
};

export type PostConnection = {
  nodes: FeedPost[];
  pageInfo: PageInfo;
};

export type PostMediaGrant = {
  url: string;
  expiresAt: string;
};

export type PostReceipt = {
  postId: string;
  revision: number;
  deleted: boolean;
};

/**
 * The session-bound subset of the WEB4-DATA SocialClient that WEB4-A calls.
 * Each method uses the exact root field name, one object of named root
 * arguments and an optional AbortSignal, and resolves to the unwrapped field.
 * Rejections carry a SocialError-like `{ code, reason?, retryAfterSeconds? }`.
 */
export type FeedClient = {
  postFeed(
    args: { kind: FeedKind; first?: number | null; after?: string | null },
    signal?: AbortSignal,
  ): Promise<PostConnection>;
  post(args: { id: string }, signal?: AbortSignal): Promise<FeedPost | null>;
  postMediaGrant(
    args: { postId: string; purpose: PostMediaPurpose },
    signal?: AbortSignal,
  ): Promise<PostMediaGrant>;
  deletePost(
    args: { postId: string; expectedRevision: number; operationId: string },
    signal?: AbortSignal,
  ): Promise<PostReceipt>;
};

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

/** Connectivity seam. Defaults to navigator.onLine and online/offline events. */
export type Connectivity = {
  online(): boolean;
  subscribe(listener: () => void): () => void;
};
