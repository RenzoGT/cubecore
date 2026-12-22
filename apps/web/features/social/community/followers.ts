import type { CommunityClient, ProfileFollowers } from "./types.ts";

/**
 * Follower pagination over the accepted DATA binding: the nested
 * `Profile.followers(first, after)` page of `profile(handle)`. A null outer
 * profile or null followers means the content is no longer visible.
 */
export function profileFollowersFrom(
  client: Pick<CommunityClient, "profile">,
): ProfileFollowers {
  return async ({ handle, first, after }, signal) => {
    const profile = await client.profile(
      { handle, followersFirst: first, followersAfter: after },
      signal,
    );
    return profile?.followers ?? null;
  };
}
