// Operation projection from the reviewed be1-viewer-1 SDL.
export const meOperation =
  "query Me { me { id handle displayName createdAt } }";

export type Viewer = {
  id: string;
  handle: string;
  displayName: string;
  createdAt: string;
};

export type ViewerResponse = {
  status: number;
  body: {
    data?: { me: Viewer } | null;
    errors?: Array<{ extensions?: { code?: string; requestId?: string } }>;
  };
};

export type ViewerResult =
  | { kind: "ready"; viewer: Viewer }
  | { kind: "expired" | "unavailable" | "invalid"; requestId?: string };

export function readViewer({ status, body }: ViewerResponse): ViewerResult {
  const errors = body.errors ?? [];
  if (
    status === 401 ||
    errors.some(({ extensions }) => extensions?.code === "UNAUTHENTICATED")
  ) {
    return { kind: "expired" };
  }
  const serviceError = errors.find(
    ({ extensions }) =>
      extensions?.code === "UNAVAILABLE" || extensions?.code === "INTERNAL",
  );
  if (serviceError || status >= 500) {
    return {
      kind: "unavailable",
      requestId: serviceError?.extensions?.requestId,
    };
  }
  const viewer = body.data?.me;
  if (
    status !== 200 ||
    errors.length ||
    !viewer ||
    ![viewer.id, viewer.handle, viewer.displayName, viewer.createdAt].every(
      (value) => typeof value === "string" && value.trim(),
    ) ||
    !viewer.createdAt.endsWith("Z") ||
    !Number.isFinite(Date.parse(viewer.createdAt))
  ) {
    return { kind: "invalid" };
  }
  return { kind: "ready", viewer };
}

const handle = "[a-z0-9_]{1,24}";
const slug = "[a-z0-9-]{1,48}";
const lessonSlug = "(?=[a-z0-9-]{1,80}$)[a-z0-9]+(?:-[a-z0-9]+)*";
const destinationPattern = new RegExp(
  `^/(?:members|requests|settings/privacy|training|learn(?:/${lessonSlug})?|profile/${handle}|post/${slug}|feed|feed/discovery|saved|drafts)$`,
);

export function safeDestination(
  value: string | null | undefined,
): string | null {
  // Accept only canonical product paths. A destination never grants access.
  return value && destinationPattern.test(value) && !/\s/u.test(value)
    ? value
    : null;
}
