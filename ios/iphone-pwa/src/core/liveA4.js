// The A4 sheet on the wall is the one physical reference, found again in the live picture and taken as the truth. First it must be seen the same way in 5 pictures in a row (then the scale is locked);
// after that it is looked at about every 5 s and the scale follows what is seen. A shape that is not where the sheet was, or not about its length, is not the sheet and changes nothing; if a new place
// is seen 3 times in a row the sheet has been moved and the scale is locked there. Pure: detections in, a decision out; the page does the picture and the clock.

/** A sheet 29.7 cm long. */
export const A4_CM = 29.7;
/** Pictures in a row to lock; how far apart they may be in length (share of the median) and in place (share of the picture width). Provisional. */
export const LOCK_SAMPLES = 5, LOCK_SPREAD = 0.03, LOCK_PLACE = 0.05;
/** A sheet seen again counts as the same one within this share of the locked length and this share of the picture width. Provisional. */
export const NEAR_LOCK = 0.08, NEAR_PLACE = 0.05;
/** The scale follows the median of this many latest sheets seen. Provisional. */
export const SMOOTH_N = 3;
/** A new place must be seen this many times in a row, agreeing within RELOCK_SPREAD, before the scale moves to it. Provisional. */
export const RELOCK_N = 3, RELOCK_SPREAD = 0.03;
/** The length a sheet may have, as a share of what the phone at the set camera distance would show (the optics): outside this it is some other shape. Provisional. */
export const OPTICS_MIN = 0.6, OPTICS_MAX = 1.6;
/** Seconds between looks: while not locked, and once locked. Provisional. */
export const LOOK_FIRST_MS = 500, LOOK_LOCKED_MS = 5000;

/** @typedef {{longPx: number, mid: {x: number, y: number}, ends: Array<{x: number, y: number}>}} Seen */
/** @typedef {{px: number, mid: {x: number, y: number}, ends: Array<{x: number, y: number}>}} Lock */
/** @typedef {{lock: Lock|null, cands: Seen[], buf: number[], other: Seen[]}} LiveState */

/** @returns {LiveState} */
export const freshState = () => ({ lock: null, cands: [], buf: [], other: [] });

const median = (/** @type {number[]} */ v) => { const s = [...v].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
const near = (/** @type {Seen} */ a, /** @type {{px?: number, longPx?: number, mid: {x: number, y: number}}} */ b, /** @type {number} */ w, /** @type {number} */ lenTol, /** @type {number} */ placeTol) => {
  const pa = a.longPx, pb = b.px ?? b.longPx ?? 0;
  return Math.abs(pa - pb) / pb <= lenTol && Math.hypot(a.mid.x - b.mid.x, a.mid.y - b.mid.y) <= placeTol * w;
};

/**
 * One look.
 * @param {LiveState} st
 * @param {Seen|null} seen  the sheet found in this picture, or null
 * @param {{w: number, opticsPx: number, exclude?: {x0: number, y0: number, x1: number, y1: number}|null, locking?: boolean}} ctx
 *        opticsPx: the sheet's length in picture px that the optics expect at the set distance; exclude: the athlete's box, a sheet whose middle lies in it is the shirt; locking false: no new lock is made (during a recording)
 * @returns {{st: LiveState, event: "lock"|"update"|"relock"|"none", lock: Lock|null}}
 */
export function liveStep(st, seen, ctx) {
  let d = seen;
  if (d && !(d.longPx >= OPTICS_MIN * ctx.opticsPx && d.longPx <= OPTICS_MAX * ctx.opticsPx)) d = null;
  const ex = ctx.exclude; if (d && ex && d.mid.x >= ex.x0 && d.mid.x <= ex.x1 && d.mid.y >= ex.y0 && d.mid.y <= ex.y1) d = null;
  if (!st.lock) {
    if (ctx.locking === false) return { st, event: "none", lock: null };
    const cands = d ? [...st.cands, d].slice(-LOCK_SAMPLES) : [];
    if (cands.length >= LOCK_SAMPLES) {
      const m = median(cands.map(c => c.longPx));
      if (cands.every(c => Math.abs(c.longPx - m) / m <= LOCK_SPREAD && Math.hypot(c.mid.x - cands[0].mid.x, c.mid.y - cands[0].mid.y) <= LOCK_PLACE * ctx.w)) {
        const last = cands[cands.length - 1], lock = { px: m, mid: last.mid, ends: last.ends };
        return { st: { lock, cands: [], buf: [m], other: [] }, event: "lock", lock };
      }
    }
    return { st: { ...st, cands }, event: "none", lock: null };
  }
  if (!d) return { st: { ...st, other: [] }, event: "none", lock: null };
  if (near(d, st.lock, ctx.w, NEAR_LOCK, NEAR_PLACE)) {
    const buf = [...st.buf, d.longPx].slice(-SMOOTH_N), lock = { px: median(buf), mid: d.mid, ends: d.ends };
    return { st: { lock, cands: [], buf, other: [] }, event: "update", lock };
  }
  if (ctx.locking === false) return { st, event: "none", lock: null };
  const other = [...st.other, d].slice(-RELOCK_N);
  if (other.length >= RELOCK_N) {
    const m = median(other.map(c => c.longPx));
    if (other.every(c => Math.abs(c.longPx - m) / m <= RELOCK_SPREAD && Math.hypot(c.mid.x - other[0].mid.x, c.mid.y - other[0].mid.y) <= LOCK_PLACE * ctx.w)) {
      const last = other[other.length - 1], lock = { px: m, mid: last.mid, ends: last.ends };
      return { st: { lock, cands: [], buf: [m], other: [] }, event: "relock", lock };
    }
  }
  return { st: { ...st, other }, event: "none", lock: null };
}

/**
 * The sheet's length in picture px that the optics expect, at a camera distance (m), for a picture of this size (the same optics as the distance estimate).
 * @param {number} distM @param {number} W @param {number} H
 */
export const opticsPx = (distM, W, H) => A4_CM / (((distM * 100) * (H >= W ? 34.61 / 25.4 : 25.96 / 25.4)) / H);
