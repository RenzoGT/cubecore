// System preferences that govern motion. Reduced motion follows only the
// operating system (founder decision, 2026-12-20) and reacts to runtime changes.

type Listener = () => void;

function media(query: string) {
  return typeof matchMedia === "function" ? matchMedia(query) : null;
}

export function subscribeReducedMotion(listener: Listener) {
  const query = media("(prefers-reduced-motion: reduce)");
  query?.addEventListener("change", listener);
  return () => query?.removeEventListener("change", listener);
}
export function prefersReducedMotion() {
  return !!media("(prefers-reduced-motion: reduce)")?.matches;
}

let webgl: boolean | undefined;
export function webglAvailable() {
  if (webgl !== undefined) return webgl;
  try {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("webgl2");
    webgl = !!context;
    context?.getExtension("WEBGL_lose_context")?.loseContext();
  } catch {
    webgl = false;
  }
  return webgl;
}

type Economy = { reasons: Set<string>; listeners: Set<Listener> };
const economy: Economy = { reasons: new Set(), listeners: new Set() };

function setEconomy(reason: string, on: boolean) {
  const had = economy.reasons.has(reason);
  if (on === had) return;
  if (on) economy.reasons.add(reason);
  else economy.reasons.delete(reason);
  for (const listener of economy.listeners) listener();
}

let probed = false;
function probe() {
  if (probed || typeof navigator === "undefined") return;
  probed = true;
  const connection = (
    navigator as Navigator & { connection?: { saveData?: boolean } }
  ).connection;
  if (connection?.saveData) setEconomy("save-data", true);
  const battery = (
    navigator as Navigator & {
      getBattery?: () => Promise<{
        level: number;
        charging: boolean;
        addEventListener(type: string, listener: () => void): void;
      }>;
    }
  ).getBattery;
  void battery?.call(navigator).then(
    (status) => {
      const update = () =>
        setEconomy("battery", !status.charging && status.level <= 0.2);
      update();
      status.addEventListener("levelchange", update);
      status.addEventListener("chargingchange", update);
    },
    () => {},
  );
}

/** Economy rendering: flat cube, no orbit or glow, same timings. */
export function economyMode() {
  probe();
  return economy.reasons.size > 0;
}
export function subscribeEconomy(listener: Listener) {
  probe();
  economy.listeners.add(listener);
  return () => economy.listeners.delete(listener);
}
/** Called by renderers when the median of the first 30 frames is over budget. */
export function reportSlowFrames() {
  setEconomy("frame-budget", true);
}
