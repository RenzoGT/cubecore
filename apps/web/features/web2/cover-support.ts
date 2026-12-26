/**
 * Whether this browser has what the cover needs: a canvas that a worker draws,
 * above everything else on the page. When it has not, only another version of
 * the browser helps. A cover that fails for another reason may work next time.
 */
export const coverSupported = () =>
  "showPopover" in HTMLElement.prototype &&
  "transferControlToOffscreen" in HTMLCanvasElement.prototype;
