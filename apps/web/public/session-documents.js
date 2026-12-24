// Tells a sign-in page how many CubeCore documents this browser has open
// (features/web2/open-views.ts). Only a worker can list them, including those
// of an older version. It controls no page, caches nothing and sees no request.
self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("message", (event) => {
  const [port] = event.ports;
  if (event.data !== "cubecore-documents-v1" || !port) return;
  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((documents) => port.postMessage(documents.length)),
  );
});
