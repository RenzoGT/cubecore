/* global document, window */
/* Bridge the local reference renderer to the React lesson controls. */
const canvas = document.getElementById("cube");
const progress = document.getElementById("progress");
const origin = window.location.origin;
const ready = typeof window.getCubeFacelets === "function";
const lessonKeys = new Set(["ArrowLeft", "ArrowRight", "Home", "End", "Space"]);

// The embedded player handles rendering and orbit. The lesson owns navigation.
window.addEventListener(
  "keydown",
  (event) => {
    if (!lessonKeys.has(event.code)) return;
    event.stopImmediatePropagation();
    if (
      !ready ||
      event.repeat ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey
    )
      return;
    event.preventDefault();
    window.parent.postMessage({ lessonKey: event.code }, origin);
  },
  { capture: true },
);

if (ready) {
  window.addEventListener("message", (event) => {
    if (event.origin !== origin || event.source !== window.parent) return;
    const step = event.data?.step;
    if (!Number.isInteger(step) || step < 0 || step > 7) return;
    progress.value = String(step);
    progress.dispatchEvent(new Event("input"));
  });
}

window.addEventListener("load", () => {
  window.parent.postMessage(
    ready ? "cubecore-cube-ready" : "cubecore-cube-unavailable",
    origin,
  );
});

canvas.addEventListener("webglcontextlost", () => {
  window.parent.postMessage("cubecore-cube-unavailable", origin);
});
