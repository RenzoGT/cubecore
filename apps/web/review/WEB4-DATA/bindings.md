# WEB4-DATA bindings

Code base `488cbe3bce7ba502245e564cc97547424740cbe2` · planning `2417d4924e40e92dea3452ad44a7c98caed15081` · schema `be4-posts-1` and `be2-identity-1`.

After the frozen install, run these commands from the repository root.

```sh
node apps/web/scripts/generate-social.mjs
node apps/web/scripts/generate-social.mjs --check
```

The public entry is `apps/web/features/social/data/index.ts`. Exports include the named documents, their variables, their response types and reusable projections.

```ts
import type {
  PostFeedVariables,
  PostFeedData,
  ProfileData,
  CreatePostVariables,
} from "./features/social/data";

const following: PostFeedVariables = {
  kind: "FOLLOWING",
  first: 20,
  after: null,
};
type Feed = PostFeedData["postFeed"];
type ProfileOrNull = ProfileData["profile"];
type Confirmation = CreatePostVariables;
```

Wire operation names use PascalCase versions of the root field names. The generator validates the complete SDL and checks the expanded field count on each standalone document.

## WEB4-C follower paging

```ts
type ProfileVariables = {
  handle: string;
  followersFirst?: number | null;
  followersAfter?: string | null;
};

type ProfileMethod = (
  args: ProfileVariables,
  signal?: AbortSignal,
) => Promise<ProfileData["profile"]>;
```

`profile({ handle })` keeps the server's default page of 20. To continue, pass the opaque `profile.followers.pageInfo.endCursor` as `followersAfter` while `hasNextPage` is true. Keep the same viewer and profile across pages. The outer profile and nested followers are both nullable. A private profile can return its discovery fields with `followers: null`. Follow request cursors stay with `followRequests`. Profile mutations keep the default projection.
