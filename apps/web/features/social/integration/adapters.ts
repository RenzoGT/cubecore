import type { CommunityClient, InteractionClient } from "../community/index.ts";
import type { ComposerClient } from "../composer/index.ts";
import type { SocialClient } from "../data/index.ts";
import type { FeedClient } from "../feed/index.ts";
import type { ServerClock } from "./server-clock.ts";

/** Latest publication or edit receipt per post, for trusted receipt navigation. */
export type ReceiptLog = {
  record(receipt: { postId: string; revision: number; deleted: boolean }): void;
  revision(postId: string): number | undefined;
};

export function createReceiptLog(): ReceiptLog {
  const revisions = new Map<string, number>();
  return {
    record({ postId, revision, deleted }) {
      if (deleted || !postId || !Number.isSafeInteger(revision)) return;
      const known = revisions.get(postId);
      if (known === undefined || revision > known)
        revisions.set(postId, revision);
    },
    revision: (postId) => revisions.get(postId),
  };
}

export type SocialAdapters = {
  feed: FeedClient;
  composer: ComposerClient;
  community: CommunityClient;
  interactions: InteractionClient;
};

/**
 * Bind each module's narrow client to the session-bound DATA client. Every
 * mapping is checked by the compiler without casts. Two seams add behavior:
 *
 * - Media grants and previews state deadlines in server time. A fresh server
 *   clock sample is taken before a grant is requested, and the feed compares
 *   deadlines with that clock (see FeedScreen `now`). Preview deadlines are
 *   converted to the device timeline because the composer compares them
 *   with Date.now(); the server still enforces its own deadline.
 * - Publication and edit receipts are remembered so the post detail opened
 *   after publishing waits for that revision.
 */
export function socialAdapters(
  client: SocialClient,
  clock: ServerClock,
  receipts: ReceiptLog,
): SocialAdapters {
  const feed: FeedClient = {
    postFeed: client.postFeed,
    post: client.post,
    deletePost: client.deletePost,
    async postMediaGrant(args, signal) {
      await clock.sync(signal);
      return client.postMediaGrant(args, signal);
    },
  };

  const composer: ComposerClient = {
    beginUpload: client.beginUpload,
    putUpload: client.putUpload,
    uploadStatus: client.uploadStatus,
    abandonUpload: client.abandonUpload,
    post: client.post,
    async previewPost(args, signal) {
      await clock.sync(signal);
      const preview = await client.previewPost(args, signal);
      return { ...preview, expiresAt: clock.toDevice(preview.expiresAt) };
    },
    async previewPostEdit(args, signal) {
      await clock.sync(signal);
      const preview = await client.previewPostEdit(args, signal);
      return { ...preview, expiresAt: clock.toDevice(preview.expiresAt) };
    },
    async createPost(args, signal) {
      const receipt = await client.createPost(args, signal);
      receipts.record(receipt);
      return receipt;
    },
    async editPost(args, signal) {
      const receipt = await client.editPost(args, signal);
      receipts.record(receipt);
      return receipt;
    },
  };

  const community: CommunityClient = {
    profile: client.profile,
    followRequests: client.followRequests,
    updateProfile: client.updateProfile,
    requestFollow: client.requestFollow,
    decideFollow: client.decideFollow,
    unfollow: client.unfollow,
    removeFollower: client.removeFollower,
    setMemberBlocked: client.setMemberBlocked,
    setPostReaction: client.setPostReaction,
    setPostSaved: client.setPostSaved,
    postComments: client.postComments,
    addPostComment: client.addPostComment,
    postReactions: client.postReactions,
  };

  return { feed, composer, community, interactions: community };
}
