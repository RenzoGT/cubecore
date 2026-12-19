import process from "node:process";

// The upstream is supplied to Next's config when building this checkout.
// eslint-disable-next-line turbo/no-undeclared-env-vars
const goOrigin = process.env.CUBECORE_GO_ORIGIN ?? "http://127.0.0.1:3002";

/** @type {import('next').NextConfig} */
const nextConfig = {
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
    ];
  },
};

export default nextConfig;
