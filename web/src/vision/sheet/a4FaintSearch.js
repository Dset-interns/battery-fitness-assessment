// The search for a sheet almost the colour of the wall, as the camera page uses it: it hands the pictures to a
// worker (src/vision/sheet/a4FaintWorker.js), which keeps the last ones and searches them, and gives out each answer
// once. A
// phone that cannot start the worker simply goes without this search.
import { FAINT_GRAB_MS, FAINT_N } from "./a4Faint.js";

/** An answer older than this (ms) is not used: the phone may have moved. Own design. */
export const FAINT_ANSWER_MS = 1500;

/** @typedef {{x0: number, y0: number, x1: number, y1: number}|null} Box */
/**
 * @param {{makeWorker: () => Worker, onFail: (message: string) => void, now?: () => number}} o
 */
export function createFaintSearch({ makeWorker, onFail, now = () => performance.now() }) {
  let kept = 0;
  let size = 0;
  let at = -Infinity;
  let id = 0;
  let busy = false;
  let dead = false;
  let ms = 0;
  let way = "";
  let worker = /** @type {Worker|null} */ (null);
  let answer = /** @type {{found: any[], at: number}|null} */ (null);
  const fail = (/** @type {unknown} */ m) => {
    busy = false;
    dead = true;
    worker = null;
    onFail(String(m || ""));
  };
  const send = (/** @type {any} */ m, /** @type {Transferable[]} */ give = []) => {
    if (dead) return;
    try {
      if (!worker) {
        worker = makeWorker();
        worker.onmessage = e => {
          busy = false;
          ms = e.data.ms;
          if (e.data.id === id) {
            way = e.data.way;
            answer = { found: e.data.found, at: now() };
          }
        };
        worker.onerror = e => fail(e.message);
      }
      worker.postMessage(m, give);
    } catch (err) {
      fail(err && /** @type {Error} */ (err).message);
    }
  };
  return {
    /**
     * Is it time to keep another picture? None while a search runs: they would only queue up.
     * @param {number} t
     * @param {number} [every] ms between pictures
     */
    due: (t, every = FAINT_GRAB_MS) => !dead && !busy && t - at >= every,
    /**
     * Hands a colour picture over; the caller must not use it afterwards.
     * @param {Uint8ClampedArray} rgba
     * @param {number} w
     * @param {number} h
     * @param {number} t
     */
    add(rgba, w, h, t) {
      at = t;
      if (size !== w * h) kept = 0;
      size = w * h;
      kept++;
      send({ add: rgba, w, h }, [rgba.buffer]);
    },
    /**
     * Asks for a search, unless one is running or there are too few pictures yet.
     * @param {number} w
     * @param {number} h
     * @param {Box} roi
     */
    ask(w, h, roi) {
      if (busy || dead || kept < FAINT_N) return;
      busy = true;
      send({ id: ++id, w, h, roi });
    },
    /** The latest answer, once, if it is fresh; an empty list otherwise. @returns {any[]} */
    take() {
      const a = answer;
      answer = null;
      return a && now() - a.at < FAINT_ANSWER_MS ? a.found : [];
    },
    /** Forget everything seen so far (the assessor pressed Find). */
    reset() {
      kept = 0;
      answer = null;
      id++;
      if (worker) send({ reset: true });
    },
    /** The camera closed. */
    stop() {
      if (worker) worker.terminate();
      worker = null;
      busy = false;
      kept = 0;
      answer = null;
    },
    /** How long the last search took (ms), and which look found the sheet ("" when none did). */
    lastMs: () => ms,
    lastWay: () => way,
  };
}
