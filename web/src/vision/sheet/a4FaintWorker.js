// The search for a sheet almost the colour of the wall (src/vision/sheet/a4Faint.js), off the page's own thread: on the
// A001 it takes hundreds of ms, which froze the camera screen (23 Dec 2026). The page sends each picture once and
// this keeps the last few; the answer is the finder's list, which look found it and how long it took. Nothing is
// saved or sent anywhere else, and the pictures go when the camera closes.
import { createFaintFinder } from "./a4Faint.js";

const ctx = /** @type {any} */ (self);
const finder = createFaintFinder();

/** @typedef {{x0: number, y0: number, x1: number, y1: number}} Box */
ctx.onmessage = (
  /** @type {{data: {add?: Uint8ClampedArray, w: number, h: number, reset?: boolean, id?: number, roi?: Box|null}}} */ e,
) => {
  const { add, w, h, reset, id, roi } = e.data;
  if (reset) finder.reset();
  else if (add) finder.push(add, w, h);
  else {
    const t0 = performance.now();
    const r = finder.find(roi || null);
    ctx.postMessage({ id, found: r.found, way: r.way, ms: Math.round(performance.now() - t0) });
  }
};
