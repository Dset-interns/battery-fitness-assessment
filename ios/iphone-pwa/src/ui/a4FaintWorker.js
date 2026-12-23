// The search for a sheet almost the colour of the wall (src/core/a4Faint.js), off the page's own thread: on the A001 it takes hundreds of ms, which froze the
// camera screen (23 Dec 2026). The page sends its last pictures; the answer is the finder's list and how long it took. Nothing is kept or sent anywhere else.
import { faintPlane } from "../core/a4Faint.js";
import { findA4, findA4In } from "../core/a4Find.js";

const ctx = /** @type {any} */ (self);
ctx.onmessage = (/** @type {{data: {id: number, frames: Uint8Array[], w: number, h: number, roi: {x0: number, y0: number, x1: number, y1: number}|null}}} */ e) => {
  const { id, frames, w, h, roi } = e.data, t0 = performance.now(), p = faintPlane(frames, w, h);
  ctx.postMessage({ id, found: roi ? findA4In(p, w, h, roi) : findA4(p, w, h), ms: Math.round(performance.now() - t0) });
};
