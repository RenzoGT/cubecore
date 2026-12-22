// Synthetic accounts and posts for WEB4-A tests. No real people or content.
// Shapes follow services/api/schema/posts.graphql (be4-posts-1).
import type {
  FeedPost,
  MemberSummary,
  PostResult,
} from "../../../features/social/feed/types.ts";

export const members = {
  ada: {
    id: "10000000-0000-4000-8000-0000000000a1",
    handle: "ada",
    displayName: "Ada Cuber",
  },
  lu: {
    id: "10000000-0000-4000-8000-0000000000b2",
    handle: "lumartins",
    displayName: "Lu Martins",
  },
  rafa: {
    id: "10000000-0000-4000-8000-0000000000c3",
    handle: "rafacube",
    displayName: "Rafa Lima",
  },
  mio: {
    id: "10000000-0000-4000-8000-0000000000d4",
    handle: "mio",
    displayName: "Mio Santos",
  },
  bia: {
    id: "10000000-0000-4000-8000-0000000000e5",
    handle: "biacosta",
    displayName: "Bia Costa",
  },
} satisfies Record<string, MemberSummary>;

export const viewerId = members.ada.id;
export const fixedNow = Date.parse("2026-12-21T12:00:00.000Z");

const clip = {
  kind: "VIDEO" as const,
  durationMs: 2312,
  width: 640,
  height: 440,
};

function result(patch: Partial<PostResult>): PostResult {
  return {
    source: "TIMER",
    event: "333",
    rawMs: null,
    penalty: "OK",
    effectiveMs: null,
    scramble: null,
    method: null,
    equipment: null,
    ao5: null,
    ao12: null,
    ...patch,
  };
}

export function postId(n: number) {
  return "20000000-0000-4000-8000-" + String(n).padStart(12, "0");
}

export function post(
  n: number,
  author: MemberSummary,
  minutesAgo: number,
  patch: Partial<FeedPost> = {},
): FeedPost {
  return {
    id: postId(n),
    revision: 1,
    author,
    authorFollowState: author.id === viewerId ? "NONE" : "ACCEPTED",
    publishedAt: new Date(fixedNow - minutesAgo * 60_000).toISOString(),
    editedAt: null,
    caption: "",
    audience: "MEMBERS",
    requestFeedback: false,
    lesson: null,
    media: null,
    result: null,
    solve: false,
    reactionCount: 0,
    commentCount: 0,
    viewerReaction: null,
    viewerSaved: false,
    ...patch,
  };
}

/** The anatomy cases, in server order (publishedAt then ID descending). */
export function followingPosts(): FeedPost[] {
  const base = [
    post(1, members.lu, 12, {
      caption: "Synthetic solve post: first sub-9 on camera.",
      media: { id: "30000000-0000-4000-8000-000000000001", ...clip },
      result: result({
        rawMs: 8420,
        effectiveMs: 8420,
        scramble: "U2 R' F2 L D2 B' U R2 F D' L2 B2 D F' R2 U' L2 B U2 R",
        ao5: { effectiveMs: 9120, dnf: false },
      }),
      solve: true,
      reactionCount: 124,
      commentCount: 18,
    }),
    post(2, members.rafa, 35, {
      caption: "Synthetic text post: slow, pause-free F2L pairs helped most.",
      reactionCount: 42,
      commentCount: 7,
    }),
    post(3, members.mio, 50, {
      caption: "Synthetic manual time card without video.",
      result: result({
        source: "MANUAL",
        rawMs: 12310,
        effectiveMs: 12310,
        ao12: { effectiveMs: null, dnf: true },
      }),
      audience: "APPROVED_FOLLOWERS",
    }),
    post(4, members.bia, 70, {
      caption: "Synthetic video alone, no linked result.",
      media: { id: "30000000-0000-4000-8000-000000000004", ...clip },
    }),
    post(5, members.lu, 95, {
      caption: "Synthetic DNF solve with video.",
      media: { id: "30000000-0000-4000-8000-000000000005", ...clip },
      result: result({ rawMs: 7980, penalty: "DNF", effectiveMs: null }),
      solve: true,
      requestFeedback: true,
    }),
    post(6, members.rafa, 130, {
      caption: "Synthetic +2 time card.",
      result: result({ rawMs: 9050, penalty: "PLUS_TWO", effectiveMs: 11050 }),
      editedAt: new Date(fixedNow - 120 * 60_000).toISOString(),
    }),
    post(7, members.mio, 160, {
      caption: "Synthetic lesson attachment, labeled as a local fixture.",
      lesson: {
        lessonId: "40000000-0000-4000-8000-000000000001",
        revision: 3,
        fixture: true,
      },
      requestFeedback: true,
    }),
  ];
  const filler = Array.from({ length: 17 }, (_, i) =>
    post(100 + i, i % 2 ? members.bia : members.rafa, 200 + i * 15, {
      caption: "Synthetic filler post " + (i + 1) + ".",
    }),
  );
  return [...base, ...filler];
}

export function discoveryPosts(): FeedPost[] {
  return [
    post(201, members.rafa, 180, {
      caption: "Synthetic public solve with video.",
      authorFollowState: "NONE",
      media: { id: "30000000-0000-4000-8000-000000000201", ...clip },
      result: result({ rawMs: 9910, effectiveMs: 9910 }),
      solve: true,
    }),
    post(202, members.ada, 240, {
      caption: "Synthetic post by the viewer, visible in Discovery only.",
      result: result({ rawMs: 10450, effectiveMs: 10450 }),
    }),
    post(203, members.mio, 300, {
      caption: "Synthetic public text post.",
      authorFollowState: "PENDING",
    }),
    ...Array.from({ length: 9 }, (_, i) =>
      post(210 + i, members.bia, 320 + i * 20, {
        caption: "Synthetic discovery filler " + (i + 1) + ".",
        authorFollowState: "NONE",
      }),
    ),
  ];
}

export function savedPosts(): FeedPost[] {
  const following = followingPosts();
  return [following[0]!, following[2]!, following[1]!].map((item) => ({
    ...item,
    viewerSaved: true,
  }));
}
