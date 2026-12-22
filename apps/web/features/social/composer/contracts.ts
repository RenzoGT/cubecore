import type { ShareField } from "../../post-drafts/model.ts";
import type {
  CreateArguments,
  CreateCandidate,
  EditArguments,
  EditCandidate,
} from "../../post-drafts/publication.ts";
import type { privateDraftStore } from "../../post-drafts/store.ts";
import type { Visibility } from "../../web2/profile-model.ts";

type Method<Variables, Result> = (
  variables: Variables,
  signal?: AbortSignal,
) => Promise<Result>;

export type ComposerSession = {
  viewerId: string;
  generation: number | string;
  signal: AbortSignal;
};

export type UploadStatus = {
  mediaId: string;
  state: "UPLOADING" | "PROCESSING" | "READY" | "FAILED" | "EXPIRED";
  bytesExpected: number;
  bytesReceived: number;
  uploadExpiresAt: string;
  failure: "INVALID_VIDEO" | "LIMIT_EXCEEDED" | "PROCESSING_FAILED" | null;
};

type Capability = { url: string; expiresAt: string; contentType: string };
export type PostResult = {
  source: "TIMER" | "MANUAL";
  event: string;
  penalty: "OK" | "PLUS_TWO" | "DNF";
  effectiveMs: number | null;
};
type PostAverage = { dnf: boolean; effectiveMs: number | null };

export type ServerPreview = EditCandidate & {
  previewId: string;
  expiresAt: string;
  requestFeedback: boolean;
  shared: ReadonlyArray<ShareField>;
  excluded: ReadonlyArray<ShareField>;
  media: { id: string } | null;
  solve: boolean;
  result:
    | (PostResult & {
        scramble: string | null;
        method: string | null;
        equipment: string | null;
        ao5: PostAverage | null;
        ao12: PostAverage | null;
      })
    | null;
};

export type Receipt = { postId: string; revision: number; deleted: boolean };
export type ComposerClient = {
  beginUpload: Method<
    {
      input: {
        operationId: string;
        bytes: number;
        mediaType: "MP4" | "WEBM";
        durationMs: number;
      };
    },
    { upload: UploadStatus; capability: Capability | null }
  >;
  putUpload: Method<
    {
      capability: Capability;
      file: Blob;
      onProgress?: (loaded: number, total: number) => void;
    },
    void
  >;
  uploadStatus: Method<{ mediaId: string }, UploadStatus>;
  abandonUpload: Method<{ mediaId: string; operationId: string }, UploadStatus>;
  post: Method<
    { id: string },
    | (EditCandidate & { id: string; revision: number; author: { id: string } })
    | null
  >;
  previewPost: Method<{ candidate: CreateCandidate }, ServerPreview>;
  createPost: Method<CreateArguments, Receipt>;
  previewPostEdit: Method<
    Omit<EditArguments, "previewId" | "operationId">,
    ServerPreview
  >;
  editPost: Method<EditArguments, Receipt>;
};

export type ComposerEntry =
  | { kind: "composer"; attemptId?: string; draftId?: never }
  | { kind: "composer"; draftId: string; attemptId?: never }
  | { kind: "edit"; postId: string };

export type ComposerDestination =
  | ComposerEntry
  | { kind: "post"; postId: string }
  | { kind: "timer" };

export type ControllerOptions = {
  session: ComposerSession;
  getSession: () => ComposerSession | null;
  client: ComposerClient;
  store: ReturnType<typeof privateDraftStore>;
  profileVisibility?: Visibility;
  online?: boolean;
  onNavigate?: (destination: ComposerDestination) => void;
  onInvalidate?: (change: { kind: "post"; postId: string }) => void;
};

export function issueCode(error: unknown) {
  if (error instanceof DOMException) return error.name;
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "string"
  ) {
    if ("reason" in error && typeof error.reason === "string")
      return error.reason;
    return error.code;
  }
  return "RETRY_LATER";
}

export function rejectionCode(error: unknown) {
  if (
    typeof error === "object" &&
    error !== null &&
    "outcome" in error &&
    error.outcome === "rejected" &&
    "code" in error &&
    typeof error.code === "string"
  )
    return error.code;
}

export class ComposerError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}
