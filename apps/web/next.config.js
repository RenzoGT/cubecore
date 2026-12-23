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
// presence only: the API and the client gate still verify identity. A shared
// post returns after sign-in (PROFILE-06), where access is checked again.
const signedOut = [
  { type: "cookie", key: "__Host-cubecore_access" },
  { type: "cookie", key: "__Host-cubecore_refresh" },
];
const sharedPost = "/post/:id([0-9a-f-]{36})";

/** @type {import('next').NextConfig} */
const nextConfig = {
  async redirects() {
    return [
      { source: sharedPost, missing: signedOut, destination: "/login?returnTo=/post/:id", permanent: false },
      ...socialRoutes.map((source) => ({ source, missing: signedOut, destination: "/login", permanent: false })),
    ];
  },
  async rewrites() {
    return [
      { source: "/auth/:path*", destination: goOrigin + "/auth/:path*" },
      { source: "/graphql", destination: goOrigin + "/graphql" },
      // BE4 media capabilities. Only the two approved paths are proxied; the
      // grant in the query string authorizes each request on the API.
      { source: "/media/upload", destination: goOrigin + "/media/upload" },
      { source: "/media/view", destination: goOrigin + "/media/view" },
      // Side-effect-free server time sample (HTTP Date) for capability
      // deadlines. Sends no cookies and returns no content.
      { source: "/server-clock", destination: goOrigin + "/healthz" },
    ];
  },
  async headers() {
    return [
      { source: "/auth/:path*", headers: [{ key: "Cache-Control", value: "no-store" }] },
      { source: "/graphql", headers: [{ key: "Cache-Control", value: "no-store" }] },
      { source: "/training", headers: [{ key: "Cache-Control", value: "private, no-store" }] },
      { source: "/training-worker.js", headers: [{ key: "Cache-Control", value: "no-cache" }] },
      { source: "/media/:path*", headers: [noStore, noReferrer] },
      { source: "/server-clock", headers: [{ key: "Cache-Control", value: "no-store" }] },
      ...socialRoutes.map((source) => ({ source, headers: [noStore, noReferrer] })),
    ];
  },
};

export default nextConfig;
