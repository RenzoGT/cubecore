// Appended by the release builder. The manifest includes only inert same-origin files.
export function serveOffline({ version, assets, launch, shell = launch }) {
  const cacheName = "cubecore-training-" + version;
  const names = new Set(assets.map(({ path }) => path));
  function matchesType(header, expected) {
    const type = header?.split(";")[0];
    return type === expected || (expected === "text/javascript" && type === "application/javascript");
  }

  async function completeCache() {
    const cache = await caches.open(cacheName);
    return (await Promise.all(assets.map(({ path }) => cache.match(path)))).every(Boolean);
  }

  async function clientIdle(client) {
    const channel = new MessageChannel();
    return new Promise((resolve) => {
      const timeout = setTimeout(() => {
        channel.port1.close();
        resolve(false);
      }, 750);
      channel.port1.onmessage = ({ data }) => {
        clearTimeout(timeout);
        channel.port1.close();
        resolve(data === true);
      };
      client.postMessage("training-cache-idle", [channel.port2]);
    });
  }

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
              !matchesType(response.headers.get("content-type"), type)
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
    if (event.data === "prune-training-cache") {
      event.waitUntil((async () => {
        if (!await completeCache()) return;
        const clients = (await self.clients.matchAll({ type: "window", includeUncontrolled: true }))
          .filter(({ url }) => new URL(url).pathname === launch);
        if (!(await Promise.all(clients.map(clientIdle))).every(Boolean)) return;
        const previous = (await caches.keys()).filter((name) =>
          /^cubecore-training-[a-f0-9]{20}$/u.test(name) && name !== cacheName,
        );
        await Promise.all(previous.map((name) => caches.delete(name)));
      })());
      return;
    }
    if (event.data !== "verify-training-cache" || !event.ports[0]) return;
    event.waitUntil(
      (async () => {
        event.ports[0].postMessage(await completeCache());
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
    if (event.request.mode === "navigate" && url.pathname === launch && shell !== launch) {
      event.respondWith(fetch(event.request).catch(async () =>
        (await (await caches.open(cacheName)).match(shell)) ?? Response.error(),
      ));
      return;
    }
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
