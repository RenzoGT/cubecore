// Appended by the release builder. The manifest includes only inert same-origin files.
export function serveOffline({ version, assets, launch }) {
  const cacheName = "cubecore-training-" + version;
  const names = new Set(assets.map(({ path }) => path));
  self.addEventListener("install", (event) => {
    event.waitUntil(
      (async () => {
        const cache = await caches.open(cacheName);
        try {
          for (const { path, sha256, type } of assets) {
            const response = await fetch(path, {
              credentials: "omit",
              cache: "no-store",
              redirect: "error",
            });
            if (
              !response.ok ||
              response.headers.get("content-type")?.split(";")[0] !== type
            ) {
              throw new Error("OFFLINE_ASSET_RESPONSE");
            }
            const hash = await crypto.subtle.digest(
              "SHA-256",
              await response.clone().arrayBuffer(),
            );
            const actual = Array.from(new Uint8Array(hash), (value) =>
              value.toString(16).padStart(2, "0"),
            ).join("");
            if (actual !== sha256) throw new Error("OFFLINE_ASSET_CHANGED");
            await cache.put(path, response);
          }
        } catch (error) {
          await caches.delete(cacheName);
          throw error;
        }
      })(),
    );
  });
  self.addEventListener("activate", (event) =>
    event.waitUntil(self.clients.claim()),
  );
  self.addEventListener("message", (event) => {
    if (event.data !== "verify-training-cache" || !event.ports[0]) return;
    event.waitUntil(
      (async () => {
        const cache = await caches.open(cacheName);
        const present = await Promise.all(
          assets.map(({ path }) => cache.match(path)),
        );
        event.ports[0].postMessage(present.every(Boolean));
      })(),
    );
  });
  self.addEventListener("fetch", (event) => {
    const url = new URL(event.request.url);
    if (
      url.origin !== self.location.origin ||
      url.search ||
      event.request.method !== "GET"
    )
      return;
    const path =
      event.request.mode === "navigate"
        ? url.pathname === launch
          ? launch
          : null
        : url.pathname;
    if (!path || !names.has(path)) return;
    event.respondWith(
      (async () =>
        (await (await caches.open(cacheName)).match(path)) ??
        fetch(event.request))(),
    );
  });
}
