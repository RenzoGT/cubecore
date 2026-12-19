export async function verifyOffline(
  workerPath: string,
  probeStorage: () => Promise<unknown>,
  signal: AbortSignal,
) {
  const workers = navigator.serviceWorker;
  const registration = await workers.register(workerPath, {
    type: "module",
    updateViaCache: "none",
  });
  signal.throwIfAborted();
  await new Promise<void>((resolve, reject) => {
    const attempt = () => {
      if (
        workers.controller?.scriptURL === registration.active?.scriptURL &&
        workers.controller
      )
        resolve();
      else if (
        !registration.active &&
        !registration.installing &&
        !registration.waiting
      )
        reject(new Error("OFFLINE_INSTALL"));
    };
    workers.addEventListener("controllerchange", attempt, { signal });
    registration.installing?.addEventListener("statechange", attempt, {
      signal,
    });
    signal.addEventListener("abort", () => reject(signal.reason), {
      once: true,
    });
    attempt();
  });
  signal.throwIfAborted();
  const valid = await new Promise<boolean>((resolve, reject) => {
    const channel = new MessageChannel();
    const close = () => channel.port1.close();
    signal.addEventListener(
      "abort",
      () => {
        close();
        reject(signal.reason);
      },
      { once: true },
    );
    channel.port1.onmessage = (event) => {
      close();
      resolve(event.data === true);
    };
    workers.controller?.postMessage("verify-training-cache", [channel.port2]);
  });
  if (!valid) throw new Error("OFFLINE_ASSETS_MISSING");
  await probeStorage();
}
