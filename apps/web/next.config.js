import process from "node:process";

// The upstream is supplied to Next's config when building this checkout.
// eslint-disable-next-line turbo/no-undeclared-env-vars
const goOrigin = process.env.CUBECORE_GO_ORIGIN ?? "http://127.0.0.1:3002";

const noStore = { key: "Cache-Control", value: "private, no-store" };
const noReferrer = { key: "Referrer-Policy", value: "no-referrer" };
// Authenticated social routes (WEB4-INT). Never cached by shared caches.
const socialRoutes = [
  "/feed",
  "/feed/:path*",
  "/saved",
  "/post/:path*",
  "/profile/:path*",
  "/requests",
  "/drafts",
  "/compose",
  "/compose/:path*",
];

// Without a BE2 session cookie, a social route never serves its shell. This is
// presence only: the API and the client gate still verify identity. A canonical
// post or profile returns after sign-in (PROFILE-06), where safeDestination and
// the API check the path and the new member's access again.
const signedOut = [
  { type: "cookie", key: "__Host-cubecore_access" },
  { type: "cookie", key: "__Host-cubecore_refresh" },
];
const returning = [
  ["/post/:id([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})", "/post/:id"],
  ["/profile/:handle([a-z0-9_]{1,24})", "/profile/:handle"],
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  // app/media/* and app/server-clock call the API directly instead of through a
  // rewrite, which would print a failed capability URL. Fixed at build time.
  env: { CUBECORE_GO_ORIGIN: goOrigin },
  // `next dev` prints request URLs. A capability is a secret in the query.
  logging: { incomingRequests: { ignore: [/^\/media\//u] } },
  async redirects() {
    return [
      ...returning.map(([source, path]) => ({ source, missing: signedOut, destination: "/login?returnTo=" + path, permanent: false })),
      ...socialRoutes.map((source) => ({ source, missing: signedOut, destination: "/login", permanent: false })),
    ];
  },
  async rewrites() {
    return [
      { source: "/auth/:path*", destination: goOrigin + "/auth/:path*" },
      { source: "/graphql", destination: goOrigin + "/graphql" },
    ];
  },
  async headers() {
    return [
      { source: "/auth/:path*", headers: [{ key: "Cache-Control", value: "no-store" }] },
      { source: "/graphql", headers: [{ key: "Cache-Control", value: "no-store" }] },
      { source: "/training", headers: [{ key: "Cache-Control", value: "private, no-store" }] },
      { source: "/training-worker.js", headers: [{ key: "Cache-Control", value: "no-cache" }] },
      ...socialRoutes.map((source) => ({ source, headers: [noStore, noReferrer] })),
    ];
  },
};

export default nextConfig;
