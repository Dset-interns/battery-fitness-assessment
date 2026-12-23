// The search for a sheet almost the colour of the wall, as the camera page uses it: it keeps the last pictures (src/core/a4Faint.js), has them searched in a
// worker (src/ui/a4FaintWorker.js), and hands out each answer once. A phone that cannot start the worker simply goes without this search.
import { FAINT_N, FAINT_GRAB_MS } from "../core/a4Faint.js";

/** An answer older than this (ms) is not used: the phone may have moved. Own design. */
export const FAINT_ANSWER_MS = 1500;

/** @typedef {{x0: number, y0: number, x1: number, y1: number}|null} Box */
/**
 * @param {{makeWorker: () => Worker, onFail: (message: string) => void, now?: () => number}} o
 */
export function createFaintSearch({ makeWorker, onFail, now = () => performance.now() }) {
  let ring = /** @type {Uint8Array[]} */ ([]), at = -Infinity, id = 0, busy = false, dead = false, ms = 0;
  let worker = /** @type {Worker|null} */ (null), answer = /** @type {{found: any[], at: number}|null} */ (null);
  const fail = (/** @type {unknown} */ m) => { busy = false; dead = true; worker = null; onFail(String(m || "")); };
  return {
    /** Is it time to keep another picture? @param {number} t */
    due: t => !dead && t - at >= FAINT_GRAB_MS,
    /** @param {Uint8Array} g @param {number} t */
    add(g, t) { at = t; if (ring.length && ring[0].length !== g.length) ring = []; ring.push(g); if (ring.length > FAINT_N) ring.shift(); },
    /** Asks for a search, unless one is running or there are too few pictures yet. @param {number} w @param {number} h @param {Box} roi */
    ask(w, h, roi) {
      if (busy || dead || ring.length < FAINT_N) return;
      try {
        if (!worker) {
          worker = makeWorker();
          worker.onmessage = e => { busy = false; ms = e.data.ms; if (e.data.id === id) answer = { found: e.data.found, at: now() }; };
          worker.onerror = e => fail(e.message);
        }
        busy = true; worker.postMessage({ id: ++id, frames: ring, w, h, roi });
      } catch (err) { fail(err && /** @type {Error} */ (err).message); }
    },
    /** The latest answer, once, if it is fresh; an empty list otherwise. @returns {any[]} */
    take() { const a = answer; answer = null; return a && now() - a.at < FAINT_ANSWER_MS ? a.found : []; },
    /** Forget everything seen so far (the assessor pressed Find). */
    reset() { ring = []; answer = null; id++; },
    /** The camera closed. */
    stop() { if (worker) worker.terminate(); worker = null; busy = false; ring = []; answer = null; },
    /** How long the last search took (ms). */
    lastMs: () => ms,
  };
}
