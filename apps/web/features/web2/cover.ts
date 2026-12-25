// Covers the page with one plain colour while nobody can say whether its private
// content may still be shown.
//
// The browser keeps the last frame of a tab in the background and shows it when
// the tab returns, before any code of the page runs. A page that is busy,
// frozen or stopped by then cannot take that frame back. So the cover must be
// part of the frame before the page can stop.
//
// The page draws no frame of its own once it is hidden. A canvas that a worker
// draws still does, and the browser combines both. That worker also covers a
// page that stopped answering, which cannot tell anyone that it was hidden.
//
// The canvas is a popover, to be above dialogs too. It takes no input.
import { coverSupported } from "./cover-support.ts";

/** A page that does not answer for this long is covered, also when visible. */
const answerLimitMs = 500;
const answerMs = 100;

// From a string, so that it needs no request and works in the offline Timer.
const worker = `
let paint, colour, covered = false, watching = false, heard = 0;
const draw = () => requestAnimationFrame(() => {
  paint.clearRect(0, 0, 4, 4);
  if (!covered) return;
  paint.fillStyle = colour;
  paint.fillRect(0, 0, 4, 4);
});
onmessage = ({ data }) => {
  heard = performance.now();
  if (data.canvas) paint = data.canvas.getContext("2d");
  if (data.colour) colour = data.colour;
  if ("covered" in data) {
    covered = data.covered;
    watching = data.watching;
    draw();
  }
  if (data.canvas) postMessage("ready");
};
setInterval(() => {
  if (covered || !watching || performance.now() - heard < ${answerLimitMs}) return;
  covered = true;
  draw();
  postMessage("covered");
}, 100);
`;

type Cover = { canvas: HTMLCanvasElement; worker: Worker };
let ready: Promise<Cover> | undefined;
let current: Cover | undefined;
let covered = false;
let answering: ReturnType<typeof setInterval> | undefined;
let onStall = () => {};

/** `run` is called when the worker covered a page that did not answer. */
export function whenStalled(run: () => void) {
  onStall = run;
}

export const isCovered = () => covered;

// A dialog or a full-screen element that opened later would be above.
const raise = () => {
  if (!current?.canvas.isConnected) return;
  for (const above of [
    current.canvas,
    document.querySelector<HTMLElement>(".presentation-notice"),
  ]) {
    above?.hidePopover();
    above?.showPopover();
  }
};

function create() {
  return new Promise<Cover>((resolve, reject) => {
    const canvas = document.createElement("canvas");
    canvas.className = "presentation-cover";
    canvas.width = canvas.height = 4;
    canvas.setAttribute("aria-hidden", "true");
    canvas.popover = "manual";
    const url = URL.createObjectURL(
      new Blob([worker], { type: "text/javascript" }),
    );
    const drawing = new Worker(url);
    const failed = () => {
      clearTimeout(limit);
      drawing.terminate();
      canvas.remove();
      reject(new Error("COVER_UNAVAILABLE"));
    };
    const limit = setTimeout(failed, 5000);
    drawing.onerror = failed;
    drawing.onmessage = ({ data }) => {
      if (data === "covered") {
        // The worker acted alone. The page takes over from here.
        cover();
        onStall();
        return;
      }
      clearTimeout(limit);
      URL.revokeObjectURL(url);
      drawing.onerror = null;
      resolve({ canvas, worker: drawing });
    };
    try {
      document.body.append(canvas);
      canvas.showPopover();
      const surface = canvas.transferControlToOffscreen();
      drawing.postMessage({ canvas: surface, colour: colour() }, [surface]);
    } catch {
      failed();
    }
  });
}

const colour = () => getComputedStyle(document.body).backgroundColor;

/**
 * Resolves when the cover can be used. Private content must wait for it, so it
 * rejects when there is none: COVER_UNSUPPORTED when this browser cannot provide
 * one, COVER_UNAVAILABLE when it failed this time.
 */
export async function prepareCover() {
  if (typeof document === "undefined") return;
  if (!coverSupported()) throw new Error("COVER_UNSUPPORTED");
  if (current && !current.canvas.isConnected) {
    current.worker.terminate();
    current = ready = undefined;
  }
  ready ??= create();
  try {
    if (current) return;
    current = await ready;
  } catch (error) {
    ready = undefined;
    throw error;
  }
}

if (typeof document !== "undefined") {
  // Runs before the frame in which the dialog appears.
  new MutationObserver((changes) => {
    if (
      changes.some(
        ({ target }) => target instanceof HTMLDialogElement && target.open,
      )
    )
      raise();
  }).observe(document, {
    subtree: true,
    attributes: true,
    attributeFilter: ["open"],
  });
  document.addEventListener("fullscreenchange", raise);
}

const checking = {
  en: "Checking access…",
  "pt-BR": "Verificando acesso…",
};
/** Say why the page is covered when the answer takes longer than this. */
const noticeMs = 700;
let held: (() => void) | undefined;

/**
 * The tab returned and waits for its account to be confirmed. What is under the
 * cover cannot be used or read out meanwhile. `uncover` ends this.
 */
export function hold() {
  if (held || !current) return;
  const { canvas } = current;
  const focus = document.activeElement;
  const inert = Array.from(document.body.children).filter(
    (node): node is HTMLElement =>
      node instanceof HTMLElement && node !== canvas && !node.inert,
  );
  for (const node of inert) node.inert = true;
  const notice = document.createElement("p");
  notice.className = "presentation-notice";
  notice.setAttribute("role", "status");
  notice.popover = "manual";
  document.body.append(notice);
  notice.showPopover();
  const speaking = setTimeout(() => {
    notice.textContent =
      checking[document.documentElement.lang === "pt-BR" ? "pt-BR" : "en"];
  }, noticeMs);
  held = () => {
    held = undefined;
    clearTimeout(speaking);
    notice.remove();
    for (const node of inert) node.inert = false;
    if (
      document.activeElement === document.body &&
      focus instanceof HTMLElement &&
      focus.isConnected
    )
      focus.focus({ preventScroll: true });
  };
}

/** Cover the page now, in its own frames and in the one the browser keeps. */
export function cover() {
  covered = true;
  clearInterval(answering);
  if (!current) return;
  const shown = colour();
  current.canvas.style.background = shown;
  current.worker.postMessage({ covered, colour: shown, watching: false });
}

/** Show the page. While `watching`, it must keep answering to stay visible. */
export function uncover(watching: boolean) {
  covered = false;
  clearInterval(answering);
  held?.();
  if (!current) return;
  const { canvas, worker } = current;
  canvas.style.background = "";
  worker.postMessage({ covered, watching });
  if (watching) answering = setInterval(() => worker.postMessage({}), answerMs);
}
