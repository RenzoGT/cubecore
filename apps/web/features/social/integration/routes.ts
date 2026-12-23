// WEB4-INT internal destinations and their canonical paths. Only validated
// opaque identifiers travel through navigation: no grants, draft payloads,
// tokens or query strings. Only the Timer's local views use the fragment.

export type FeedKind = "FOLLOWING" | "DISCOVERY" | "SAVED";

/** The shared prop vocabulary from docs/harness/web4/interfaces.md. */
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

/** Routes the social shell renders. `drafts` is the private draft list (C19). */
export type SocialRoute =
  | Exclude<Destination, { kind: "timer" }>
  | { kind: "drafts" };

const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u;
const nil = "00000000-0000-0000-0000-000000000000";
// BE2 handles: lowercase letters, digits and underscore (web2/viewer.ts).
const handle = /^[a-z0-9_]{1,24}$/u;

export function isOpaqueId(value: unknown): value is string {
  return typeof value === "string" && uuid.test(value) && value !== nil;
}

export function isHandle(value: unknown): value is string {
  return typeof value === "string" && handle.test(value);
}

/** Canonical path of a destination, or null when an identifier is unsafe. */
export function pathFor(destination: Destination | SocialRoute): string | null {
  switch (destination.kind) {
    case "feed":
      return destination.feedKind === "SAVED"
        ? "/saved"
        : destination.feedKind === "DISCOVERY"
          ? "/feed/discovery"
          : "/feed";
    case "post":
      return isOpaqueId(destination.postId)
        ? "/post/" + destination.postId
        : null;
    case "edit":
      return isOpaqueId(destination.postId)
        ? "/post/" + destination.postId + "/edit"
        : null;
    case "profile":
      return isHandle(destination.handle)
        ? "/profile/" + destination.handle
        : null;
    case "requests":
      return "/requests";
    case "drafts":
      return "/drafts";
    case "timer":
      return "/training";
    case "composer":
      if (destination.draftId !== undefined)
        return isOpaqueId(destination.draftId)
          ? "/compose/draft/" + destination.draftId
          : null;
      if (destination.attemptId !== undefined)
        return isOpaqueId(destination.attemptId)
          ? "/compose/attempt/" + destination.attemptId
          : null;
      return "/compose";
  }
}

/**
 * Parse the path segments of a social route. Anything that is not exactly a
 * canonical path, including an identifier in a different case, is rejected.
 */
export function parseRoute(segments: readonly string[]): SocialRoute | null {
  const [first, second, third, ...rest] = segments;
  if (rest.length) return null;
  let route: SocialRoute | null = null;
  switch (first) {
    case "feed":
      if (second === undefined) route = { kind: "feed", feedKind: "FOLLOWING" };
      else if (second === "discovery" && third === undefined)
        route = { kind: "feed", feedKind: "DISCOVERY" };
      break;
    case "saved":
      if (second === undefined) route = { kind: "feed", feedKind: "SAVED" };
      break;
    case "post":
      if (third === undefined) route = { kind: "post", postId: second ?? "" };
      else if (third === "edit") route = { kind: "edit", postId: second ?? "" };
      break;
    case "profile":
      if (third === undefined)
        route = { kind: "profile", handle: second ?? "" };
      break;
    case "requests":
      if (second === undefined) route = { kind: "requests" };
      break;
    case "drafts":
      if (second === undefined) route = { kind: "drafts" };
      break;
    case "compose":
      if (second === undefined) route = { kind: "composer" };
      else if (second === "draft" && third !== undefined)
        route = { kind: "composer", draftId: third };
      else if (second === "attempt" && third !== undefined)
        route = { kind: "composer", attemptId: third };
      break;
  }
  if (!route) return null;
  const canonical = pathFor(route);
  return canonical === "/" + segments.join("/") ? route : null;
}

/** The bottom navigation destination that owns a route. */
export function sectionOf(route: SocialRoute): "home" | "profile" | "create" {
  switch (route.kind) {
    case "profile":
    case "requests":
      return "profile";
    case "composer":
    case "drafts":
    case "edit":
      return "create";
    default:
      return "home";
  }
}

/**
 * Private drafts inside the Timer (SOCIAL-01). The social routes have no
 * offline shell: the service worker answers only /training, so these views
 * live in its fragment and work from a cold offline start. They store, edit
 * and discard private drafts. They hold no server client, so nothing here
 * can upload, preview or publish; that continues at /compose when online.
 */
export type LocalView =
  | { kind: "drafts" }
  | { kind: "attempt" | "draft" | "edit"; id: string };

export function parseLocalView(hash: string): LocalView | null {
  if (hash === "#drafts") return { kind: "drafts" };
  const [, kind, id] = /^#(attempt|draft|edit)\/([^/]+)$/u.exec(hash) ?? [];
  if ((kind !== "attempt" && kind !== "draft" && kind !== "edit") || !id)
    return null;
  return isOpaqueId(id) ? { kind, id } : null;
}

/** Fragment of a local view on /training. */
export function hashFor(view: LocalView) {
  return view.kind === "drafts" ? "#drafts" : "#" + view.kind + "/" + view.id;
}
