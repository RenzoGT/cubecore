export type Visibility = "members" | "followers";
export type StatsVisibility = Visibility | "owner";
export type Relationship = "none" | "pending" | "following";

export type Summary = {
  handle: string;
  displayName: string;
  avatar?: string;
  visibility: Visibility;
};

export type Profile = Summary & {
  relationship: Relationship;
  details: {
    createdAt: string;
    bio?: "bioAda" | "bioLu" | "bioMio";
    followers: number;
    following: number;
    stats: { best: number; average: number; solves: number } | "hidden" | null;
    post: boolean;
  } | null;
};

export type Privacy = {
  visibility: Visibility;
  stats: StatsVisibility;
};

export type ProfileActions = {
  profile: (handle: string) => Profile | null;
  directory: () => Summary[];
  post: (slug: string) => Summary | null;
  toggleFollow: (handle: string) => Relationship;
  relationships: () => { pending: Summary[]; followers: Summary[] };
  decide: (handle: string, accept: boolean) => boolean;
  remove: (handle: string) => boolean;
  privacy: () => Privacy | null;
  savePrivacy: (value: Privacy) => boolean;
};
