import {
  IdentityError,
  readSessionViewer,
  viewerUnderLock,
  withSessionLock,
} from "../../web2/session.ts";
import type { Dispatch } from "../../web2/session.ts";
import {
  graphqlError,
  isAuthRejection,
  isObject,
  SocialError,
} from "./error.ts";
import { socialOperations as operations } from "./generated/social.ts";
import type * as Wire from "./generated/social.ts";
import { prepareUpload, transferUpload, uploadOrigin } from "./upload.ts";
import type { PutUploadInput } from "./upload.ts";

export type SocialSession = {
  viewerId: string;
  generation: string | number;
  signal: AbortSignal;
};

export type SocialClientOptions = {
  /** Access the existing authenticated shell state. Abort its old signal on every transition. */
  getSession: () => SocialSession | null;
  /** Exact approved origin for BE4 media capabilities, including any port. */
  uploadOrigin: string;
  /**
   * Guards every request at the moment it leaves, and its reply before it is
   * used. Rejects with ACCESS_LOCKED once this device's account changed or a
   * sign-out was stored. The signal ends the wait for that decision.
   */
  whileOpen?: (signal: AbortSignal) => Dispatch;
};

export type SocialClient = ReturnType<typeof createSocialClient>;

type Operation<Result> = {
  field: string;
  name: string;
  query: string;
  mutation: boolean;
  encode: (variables: unknown) => object;
  decode: (field: unknown) => Result;
};

export function createSocialClient(options: SocialClientOptions) {
  const initial = options.getSession();
  if (!initial?.viewerId || initial.signal.aborted)
    throw new SocialError("UNAUTHENTICATED");
  const { viewerId, generation, signal: sessionSignal } = initial;
  const origin = uploadOrigin(options.uploadOrigin);
  const whileOpen = options.whileOpen ?? ((): Dispatch => (send) => send());
  const uploadBytes = new WeakMap<Wire.UploadCapabilityFields, number>();

  function check(
    signal?: AbortSignal,
    outcome: SocialError["outcome"] = "rejected",
  ) {
    signal?.throwIfAborted();
    const current = options.getSession();
    if (
      sessionSignal.aborted ||
      current?.viewerId !== viewerId ||
      current.generation !== generation ||
      current.signal !== sessionSignal
    )
      throw new SocialError("SESSION_CHANGED", { outcome });
  }

  function verifyViewer(viewer: Awaited<ReturnType<typeof readSessionViewer>>) {
    if (viewer.kind === "unavailable") throw new SocialError("RETRY_LATER");
    if (viewer.kind !== "ready") throw new SocialError("UNAUTHENTICATED");
    if (viewer.viewer.id !== viewerId) throw new SocialError("SESSION_CHANGED");
  }

  function bind<Variables extends object>() {
    return <Result>(operation: Operation<Result>) =>
      async (variables: Variables, signal?: AbortSignal): Promise<Result> => {
        check(signal);
        const requestSignal = AbortSignal.any([
          sessionSignal,
          AbortSignal.timeout(12_000),
          ...(signal ? [signal] : []),
        ]);
        // Serialize once, so a retry uses the original candidate and operation ID.
        let body: string;
        try {
          body = JSON.stringify({
            operationName: operation.name,
            query: operation.query,
            variables: operation.encode(variables),
          });
        } catch {
          throw new SocialError("INVALID_INPUT");
        }
        if (new TextEncoder().encode(body).length > 256 * 1024)
          throw new SocialError("PAYLOAD_TOO_LARGE");
        const dispatch = whileOpen(requestSignal);
        let sent = false;
        const outcome = () =>
          sent && operation.mutation ? "unknown" : "rejected";
        try {
          const result = await withSessionLock(async () => {
            check(signal);
            requestSignal.throwIfAborted();
            let viewer = await readSessionViewer(requestSignal);
            let usedRenewal = viewer.kind === "expired";
            check(signal);
            if (usedRenewal)
              viewer = await viewerUnderLock(requestSignal, dispatch);
            verifyViewer(viewer);

            for (;;) {
              // A sign-out closes the device gate first and then waits for the
              // session lock, so the server can still name this member.
              const response = await dispatch(async () => {
                check(signal);
                requestSignal.throwIfAborted();
                sent = true;
                return fetch("/graphql", {
                  method: "POST",
                  headers: {
                    "Content-Type": "application/json",
                    "X-CubeCore-CSRF": "1",
                  },
                  body,
                  credentials: "same-origin",
                  cache: "no-store",
                  redirect: "error",
                  signal: requestSignal,
                });
              });
              const envelope: unknown =
                response.status === 401
                  ? null
                  : await response.json().catch((error: unknown) => {
                      if (error instanceof SyntaxError) return null;
                      throw error;
                    });
              if (response.status === 401)
                void response.body?.cancel().catch(() => {});
              if (isAuthRejection(response, envelope, operation.field)) {
                sent = false;
                check(signal);
                if (usedRenewal) throw new SocialError("UNAUTHENTICATED");
                usedRenewal = true;
                viewer = await viewerUnderLock(requestSignal, dispatch);
                verifyViewer(viewer);
                continue;
              }

              // The gate may have closed since. The reply is not used then.
              await dispatch(async () => {});
              check(signal, outcome());
              requestSignal.throwIfAborted();
              const failure = graphqlError(
                response,
                envelope,
                operation.mutation,
              );
              if (failure) throw failure;
              try {
                if (!isObject(envelope) || !isObject(envelope.data))
                  throw new SocialError("INVALID_RESPONSE");
                return operation.decode(envelope.data[operation.field]);
              } catch {
                throw new SocialError("INVALID_RESPONSE", {
                  outcome: outcome(),
                });
              }
            }
          }, requestSignal);
          check(signal, outcome());
          requestSignal.throwIfAborted();
          return result;
        } catch (error) {
          check(signal, outcome());
          if (error instanceof SocialError) throw error;
          if (error instanceof Error && error.message === "ACCESS_LOCKED")
            throw new SocialError("SESSION_CHANGED", { outcome: outcome() });
          if (error instanceof IdentityError) {
            if (error.code === "UNAUTHENTICATED")
              throw new SocialError("UNAUTHENTICATED");
            if (error.code === "RATE_LIMITED") {
              const retry = error.retryAfter;
              throw new SocialError("RATE_LIMITED", {
                retryAfterSeconds:
                  typeof retry === "number" &&
                  Number.isSafeInteger(retry) &&
                  retry >= 0
                    ? retry
                    : undefined,
              });
            }
          }
          throw new SocialError("TRANSPORT", { outcome: outcome() });
        }
      };
  }

  const beginUpload = bind<Wire.BeginUploadVariables>()(operations.beginUpload);

  return {
    postFeed: bind<Wire.PostFeedVariables>()(operations.postFeed),
    post: bind<Wire.PostVariables>()(operations.post),
    postMediaGrant: bind<Wire.PostMediaGrantVariables>()(
      operations.postMediaGrant,
    ),
    deletePost: bind<Wire.DeletePostVariables>()(operations.deletePost),
    async beginUpload(args: Wire.BeginUploadVariables, signal?: AbortSignal) {
      const result = await beginUpload(args, signal);
      check(signal, "unknown");
      if (result.capability)
        uploadBytes.set(
          Object.freeze(result.capability),
          result.upload.bytesExpected,
        );
      return result;
    },
    uploadStatus: bind<Wire.UploadStatusVariables>()(operations.uploadStatus),
    abandonUpload: bind<Wire.AbandonUploadVariables>()(
      operations.abandonUpload,
    ),
    previewPost: bind<Wire.PreviewPostVariables>()(operations.previewPost),
    createPost: bind<Wire.CreatePostVariables>()(operations.createPost),
    previewPostEdit: bind<Wire.PreviewPostEditVariables>()(
      operations.previewPostEdit,
    ),
    editPost: bind<Wire.EditPostVariables>()(operations.editPost),
    profile: bind<Wire.ProfileVariables>()(operations.profile),
    followRequests: bind<Wire.FollowRequestsVariables>()(
      operations.followRequests,
    ),
    updateProfile: bind<Wire.UpdateProfileVariables>()(
      operations.updateProfile,
    ),
    requestFollow: bind<Wire.RequestFollowVariables>()(
      operations.requestFollow,
    ),
    decideFollow: bind<Wire.DecideFollowVariables>()(operations.decideFollow),
    unfollow: bind<Wire.UnfollowVariables>()(operations.unfollow),
    removeFollower: bind<Wire.RemoveFollowerVariables>()(
      operations.removeFollower,
    ),
    setMemberBlocked: bind<Wire.SetMemberBlockedVariables>()(
      operations.setMemberBlocked,
    ),
    setPostReaction: bind<Wire.SetPostReactionVariables>()(
      operations.setPostReaction,
    ),
    setPostSaved: bind<Wire.SetPostSavedVariables>()(operations.setPostSaved),
    postComments: bind<Wire.PostCommentsVariables>()(operations.postComments),
    addPostComment: bind<Wire.AddPostCommentVariables>()(
      operations.addPostComment,
    ),
    postReactions: bind<Wire.PostReactionsVariables>()(
      operations.postReactions,
    ),

    async putUpload(input: PutUploadInput, signal?: AbortSignal) {
      check(signal);
      const { capability, file, onProgress } = input;
      const expected = uploadBytes.get(capability);
      if (expected === undefined) throw new SocialError("INVALID_GRANT");
      const transfer = { capability, file };
      const url = prepareUpload(transfer, expected, origin);
      const total = file.size;
      const requestSignal = AbortSignal.any([
        sessionSignal,
        AbortSignal.timeout(120_000),
        ...(signal ? [signal] : []),
      ]);
      onProgress?.(0, total);
      check(signal);
      const dispatch = whileOpen(requestSignal);
      let sent = false;
      try {
        await dispatch(async () => {
          check(signal);
          sent = true;
          return transferUpload(url, transfer, requestSignal);
        });
        await dispatch(async () => {});
        check(signal, "unknown");
        requestSignal.throwIfAborted();
      } catch (error) {
        const outcome = sent ? "unknown" : "rejected";
        check(signal, outcome);
        if (error instanceof SocialError) throw error;
        if (error instanceof Error && error.message === "ACCESS_LOCKED")
          throw new SocialError("SESSION_CHANGED", { outcome });
        throw new SocialError("TRANSPORT", { outcome: "unknown" });
      }
      onProgress?.(total, total);
    },
  };
}
