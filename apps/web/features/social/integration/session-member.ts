import { cookies } from "next/headers";
import { meOperation, readViewer } from "../../web2/viewer.ts";

// Inlined from next.config.js at build time, like the rewrite destinations.
// eslint-disable-next-line turbo/no-undeclared-env-vars
const origin = process.env.CUBECORE_GO_ORIGIN ?? "http://127.0.0.1:3002";
const accessCookie = "__Host-cubecore_access";
const waitMs = 1500;

/**
 * The member the API names for the session that requested this page, or null
 * when it cannot say: no valid access cookie, no answer in time. It never
 * renews the session, grants nothing and logs nothing. The browser cannot
 * read its own session cookies, so this is how a page that loses the
 * connection before its first answer knows whose session it has.
 */
export async function sessionMember(): Promise<string | null> {
  const access = (await cookies()).get(accessCookie);
  if (!access) return null;
  try {
    const response = await fetch(origin + "/graphql", {
      method: "POST",
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(waitMs),
      headers: {
        "Content-Type": "application/json",
        "X-CubeCore-CSRF": "1",
        // A fixed read made by this server, not a relayed request.
        "Sec-Fetch-Site": "same-origin",
        Cookie: accessCookie + "=" + access.value,
      },
      body: JSON.stringify({ query: meOperation }),
    });
    const result = readViewer({
      status: response.status,
      body: await response.json(),
    });
    return result.kind === "ready" ? result.viewer.id : null;
  } catch {
    return null;
  }
}
