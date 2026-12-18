import type { AuthFixture } from "./auth-fixture";
import type {
  Privacy,
  Profile,
  ProfileActions,
  Relationship,
  Summary,
} from "../../features/web2/profile-model";
import type { Viewer } from "../../features/web2/viewer";

type Edge = { from: string; to: string; status: Exclude<Relationship, "none"> };
const postOwner = "lu";
const postSlug = "quiet-cross";

const avatars = { ada: "/art/ada.svg", lu: "/art/lu.svg", mio: "/art/mio.svg" };

const bios = {
  ada: "bioAda",
  lu: "bioLu",
  mio: "bioMio",
} as const;

const practiceStats = {
  ada: { best: 8.42, average: 10.21, solves: 128 },
  lu: { best: 9.64, average: 11.21, solves: 204 },
} as const;

export class ProfileFixture implements ProfileActions {
  private preferences = new Map<string, Privacy>([
    ["ada", { visibility: "members", stats: "members" }],
    ["lu", { visibility: "followers", stats: "followers" }],
  ]);
  private edges: Edge[] = [{ from: "mio", to: "lu", status: "pending" }];

  constructor(private auth: AuthFixture) {}

  private settings(handle: string): Privacy {
    return (
      this.preferences.get(handle) ?? { visibility: "members", stats: "owner" }
    );
  }

  private summary({ handle, displayName }: Viewer): Summary {
    return {
      handle,
      displayName,
      avatar: Object.hasOwn(avatars, handle)
        ? avatars[handle as keyof typeof avatars]
        : undefined,
      visibility: this.settings(handle).visibility,
    };
  }

  private find(handle: string) {
    return this.auth.listMembers().find((member) => member.handle === handle);
  }

  private edge(from: string, to: string) {
    return this.edges.find((edge) => edge.from === from && edge.to === to);
  }

  directory() {
    return this.auth.listMembers().map((member) => this.summary(member));
  }

  profile(handle: string): Profile | null {
    const actor = this.auth.activeHandle;
    const member = this.find(handle);
    if (!actor || !member) return null;
    const { visibility, stats } = this.settings(handle);
    const relationship = this.edge(actor, handle)?.status ?? "none";
    const own = actor === handle;
    const mayRead =
      own || visibility === "members" || relationship === "following";
    const mayReadStats =
      own ||
      stats === "members" ||
      (stats === "followers" && relationship === "following");
    return {
      ...this.summary(member),
      relationship,
      details: mayRead
        ? {
            createdAt: member.createdAt,
            bio: Object.hasOwn(bios, handle)
              ? bios[handle as keyof typeof bios]
              : undefined,
            followers: this.edges.filter(
              (edge) => edge.to === handle && edge.status === "following",
            ).length,
            following: this.edges.filter(
              (edge) => edge.from === handle && edge.status === "following",
            ).length,
            stats: mayReadStats
              ? Object.hasOwn(practiceStats, handle)
                ? practiceStats[handle as keyof typeof practiceStats]
                : null
              : "hidden",
            post: handle === postOwner,
          }
        : null,
    };
  }

  post(slug: string) {
    if (slug !== postSlug) return null;
    const owner = this.profile(postOwner);
    return owner?.details?.post
      ? {
          handle: owner.handle,
          displayName: owner.displayName,
          avatar: owner.avatar,
          visibility: owner.visibility,
        }
      : null;
  }

  feedPost() {
    const actor = this.auth.activeHandle;
    const author = this.post(postSlug);
    if (!actor || !author) return null;
    return {
      author,
      following:
        actor === author.handle ||
        this.edge(actor, author.handle)?.status === "following",
    };
  }

  toggleFollow(handle: string): Relationship {
    const actor = this.auth.activeHandle;
    if (!actor || actor === handle || !this.find(handle)) return "none";
    const edge = this.edge(actor, handle);
    if (edge) {
      this.edges = this.edges.filter((item) => item !== edge);
      return "none";
    }
    const status =
      this.settings(handle).visibility === "members" ? "following" : "pending";
    this.edges.push({ from: actor, to: handle, status });
    return status;
  }

  relationships() {
    const actor = this.auth.activeHandle;
    const incoming = this.edges.filter((edge) => edge.to === actor);
    return {
      pending: this.directory().filter((member) =>
        incoming.some(
          (edge) => edge.from === member.handle && edge.status === "pending",
        ),
      ),
      followers: this.directory().filter((member) =>
        incoming.some(
          (edge) => edge.from === member.handle && edge.status === "following",
        ),
      ),
    };
  }

  decide(handle: string, accept: boolean) {
    const actor = this.auth.activeHandle;
    const edge = actor && this.edge(handle, actor);
    if (!edge || edge.status !== "pending") return false;
    if (accept) edge.status = "following";
    else this.edges = this.edges.filter((item) => item !== edge);
    return true;
  }

  remove(handle: string) {
    const actor = this.auth.activeHandle;
    const edge = actor && this.edge(handle, actor);
    if (!edge || edge.status !== "following") return false;
    this.edges = this.edges.filter((item) => item !== edge);
    return true;
  }

  privacy() {
    const actor = this.auth.activeHandle;
    return actor ? this.settings(actor) : null;
  }

  savePrivacy(value: Privacy) {
    const actor = this.auth.activeHandle;
    if (!actor) return false;
    this.preferences.set(actor, { ...value });
    return true;
  }
}
