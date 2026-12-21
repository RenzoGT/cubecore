// Synthetic members, follows, posts and comments for WEB4-C tests. Every
// identity and text is invented. A = Ada (private owner), B = Bia (public
// member), C = Caio (unauthorized third member).
import type {
  MemberSummary,
  PostReactionKind,
  ProfileVisibility,
  StatisticsVisibility,
} from "../../../features/social/community/index.ts";

export const fixedNow = Date.parse("2026-12-21T12:00:00.000Z");

function uuid(n: number) {
  return `00000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;
}

export type FixtureMember = MemberSummary & {
  visibility: ProfileVisibility;
  statisticsVisibility: StatisticsVisibility;
  suspended?: boolean;
};

export const ada: FixtureMember = {
  id: uuid(0xa),
  handle: "ada",
  displayName: "Ada Cuber",
  visibility: "PRIVATE",
  statisticsVisibility: "ONLY_ME",
};
export const bia: FixtureMember = {
  id: uuid(0xb),
  handle: "biacosta",
  displayName: "Bia Costa",
  visibility: "PUBLIC",
  statisticsVisibility: "AUDIENCE",
};
export const caio: FixtureMember = {
  id: uuid(0xc),
  handle: "caio",
  displayName: "Caio Prado",
  visibility: "PUBLIC",
  statisticsVisibility: "AUDIENCE",
};
export const lu: FixtureMember = {
  id: uuid(0xd),
  handle: "lumartins",
  displayName: "Lu Martins",
  visibility: "PUBLIC",
  statisticsVisibility: "AUDIENCE",
};
export const suspended: FixtureMember = {
  id: uuid(0xe),
  handle: "gone",
  displayName: "Gone",
  visibility: "PUBLIC",
  statisticsVisibility: "AUDIENCE",
  suspended: true,
};

const names = [
  "Rafa Lima",
  "Mio Santos",
  "Noa Reis",
  "Teo Alves",
  "Iris Melo",
  "Davi Rocha",
  "Lia Nunes",
  "Caê Dias",
  "Yara Luz",
  "Enzo Paz",
  "Gil Moura",
  "Ana Sá",
  "Rui Brito",
  "Bel Faria",
  "Kai Lopes",
  "Vic Ramos",
  "Zoe Pires",
  "Lou Matos",
  "Ivo Costa",
  "Mel Torres",
  "Jon Leal",
  "Sol Prado",
  "Ravi Dutra",
  "Nina Vaz",
  "Otto Maia",
];

/** Accepted followers of Ada beyond Bia: more than one default page. */
export const adaFollowers: FixtureMember[] = names.map(
  (displayName, index) => ({
    id: uuid(0x100 + index),
    handle: displayName
      .toLowerCase()
      .normalize("NFD")
      .replace(/[^a-z]/gu, ""),
    displayName,
    visibility: "PUBLIC",
    statisticsVisibility: "AUDIENCE",
  }),
);

/** Pending requests to Ada: more than one default page. */
export const adaRequesters: FixtureMember[] = Array.from(
  { length: 23 },
  (_, index) => ({
    id: uuid(0x200 + index),
    handle: `pedido${String(index + 1).padStart(2, "0")}`,
    displayName: `Pessoa ${index + 1}`,
    visibility: "PUBLIC",
    statisticsVisibility: "AUDIENCE",
  }),
);

export const members: FixtureMember[] = [
  ada,
  bia,
  caio,
  lu,
  suspended,
  ...adaFollowers,
  ...adaRequesters,
];

export type FixturePost = {
  id: string;
  authorId: string;
  audience: "APPROVED_FOLLOWERS" | "MEMBERS";
  caption: string;
  publishedAt: string;
};

export const adaPostId = uuid(0x5001);
export const biaPostId = uuid(0x5002);
export const luPostId = uuid(0x5003);

export const posts: FixturePost[] = [
  {
    id: adaPostId,
    authorId: ada.id,
    audience: "APPROVED_FOLLOWERS",
    caption: "Primeiro sub-10 gravado. A cruz saiu como treinei.",
    publishedAt: "2026-12-21T11:48:00.000Z",
  },
  {
    id: biaPostId,
    authorId: bia.id,
    audience: "MEMBERS",
    caption: "Treinando F2L devagar, sem pausas entre os pares.",
    publishedAt: "2026-12-21T11:25:00.000Z",
  },
  {
    id: luPostId,
    authorId: lu.id,
    audience: "MEMBERS",
    caption: "Alguém tem dica de dedilhado para o T-perm?",
    publishedAt: "2026-12-21T10:10:00.000Z",
  },
];

export type FixtureReaction = {
  postId: string;
  memberId: string;
  kind: PostReactionKind;
};

export const reactions: FixtureReaction[] = [
  { postId: adaPostId, memberId: adaFollowers[0]!.id, kind: "FIRE" },
  { postId: adaPostId, memberId: adaFollowers[1]!.id, kind: "LIKE" },
  { postId: adaPostId, memberId: adaFollowers[2]!.id, kind: "CLAP" },
  { postId: biaPostId, memberId: lu.id, kind: "LOVE" },
  { postId: biaPostId, memberId: adaFollowers[3]!.id, kind: "LIKE" },
];

export type FixtureComment = {
  id: string;
  postId: string;
  authorId: string;
  text: string;
  createdAt: string;
  parentId: string | null;
};

export const comments: FixtureComment[] = [
  {
    id: uuid(0x6001),
    postId: adaPostId,
    authorId: adaFollowers[0]!.id,
    text: "Que cruz limpa! Você planeja a cruz inteira na inspeção?",
    createdAt: "2026-12-21T11:50:00.000Z",
    parentId: null,
  },
  {
    id: uuid(0x6002),
    postId: adaPostId,
    authorId: ada.id,
    text: "Planejo a cruz e tento achar o primeiro par.",
    createdAt: "2026-12-21T11:53:00.000Z",
    parentId: uuid(0x6001),
  },
  {
    id: uuid(0x6003),
    postId: adaPostId,
    authorId: adaFollowers[1]!.id,
    text: "Parabéns pelo sub-10!",
    createdAt: "2026-12-21T11:55:00.000Z",
    parentId: null,
  },
  {
    id: uuid(0x6004),
    postId: biaPostId,
    authorId: lu.id,
    text: "Devagar e sempre. Funciona muito.",
    createdAt: "2026-12-21T11:30:00.000Z",
    parentId: null,
  },
];

/** Extra comments to page the Bia post beyond one page in pagination tests. */
export function manyComments(postId: string, count: number): FixtureComment[] {
  return Array.from({ length: count }, (_, index) => ({
    id: uuid(0x7000 + index),
    postId,
    authorId: adaFollowers[index % adaFollowers.length]!.id,
    text: `Comentário sintético ${index + 1}`,
    createdAt: new Date(
      Date.parse("2026-12-21T09:00:00.000Z") + index * 60_000,
    ).toISOString(),
    parentId: null,
  }));
}

export { uuid };
