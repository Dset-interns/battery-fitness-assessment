// The A4 sheet on the wall is the one physical reference, found again in the live picture and taken as the truth.
// First it must be seen the same way in 5 pictures in a row (then the scale is locked); after that it is looked at
// about every 1 s and the scale follows what is seen. A shape that is not where the sheet was, or not about its
// length, is not the sheet and changes nothing; if a new place is seen 3 times in a row the sheet has been moved
// and the scale is locked there. Pure: detections in, a decision out; the page does the picture and the clock.

/** A sheet 29.7 cm long. */
export const A4_CM = 29.7;

/**
 * Pictures in a row to lock; how far apart they may be in length (share of the median) and in place (share of
 * the picture width). Provisional.
 */
export const LOCK_SAMPLES = 5;
export const LOCK_SPREAD = 0.03;
export const LOCK_PLACE = 0.05;

/**
 * A sheet seen again counts as the same one within this share of the locked length and this share of the
 * picture width. Provisional.
 */
export const NEAR_LOCK = 0.08;
export const NEAR_PLACE = 0.05;

/** The scale follows the median of this many latest sheets seen. Provisional. */
export const SMOOTH_N = 3;

/**
 * Height: the sheet's length is the median of this many looks (about one a second). It was read as 153 to 155
 * px on a still sheet (A001, 23 Dec 2026), and 1 px is about 1 cm of height, so more looks are used than for
 * the jumps. Provisional.
 */
export const HEIGHT_SMOOTH_N = 7;

/**
 * The sheet counts as in view when it was seen within this long (ms): three looks at LOOK_LOCKED_MS and a
 * margin. Provisional.
 */
export const A4_IN_VIEW_MS = 3500;

/**
 * A new place must be seen this many times in a row, agreeing within RELOCK_SPREAD, before the scale moves to
 * it. Provisional.
 */
export const RELOCK_N = 3;
export const RELOCK_SPREAD = 0.03;

/**
 * The length a sheet may have, as a share of what the phone at the set camera distance would show (the optics):
 * outside this it is some other shape. Provisional.
 */
export const OPTICS_MIN = 0.6;
export const OPTICS_MAX = 1.6;

/** Seconds between looks: while not locked, and once locked. Provisional. */
export const LOOK_FIRST_MS = 500;
export const LOOK_LOCKED_MS = 1000;

/**
 * Height, while recording: the held sheet is still looked at this often (ms), so a phone that drifts nearer or
 * farther changes the sheet and the student together. Until 23 Dec 2026 the sheet was read once before the
 * recording; a hand-held phone's tilt changed by 0.9 degrees and the rows by 21 px during one 10 s recording.
 * Own design.
 */
export const LOOK_RECORDING_MS = 500;

/**
 * @typedef {{longPx: number, mid: {x: number, y: number}, ends: Array<{x: number, y: number}>, kind?: string,
 *   score?: number}} Seen
 */
/**
 * @typedef {{px: number, mid: {x: number, y: number}, ends: Array<{x: number, y: number}>, kind: "upright",
 *   pinned: boolean}} Lock
 */
/** @typedef {{lock: Lock|null, cands: Seen[], buf: number[], other: Seen[]}} LiveState */

/** @returns {LiveState} */
export const freshState = () => ({ lock: null, cands: [], buf: [], other: [] });

const median = (/** @type {number[]} */ v) => {
  const s = [...v].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};

const near = (
  /** @type {Seen} */ a,
  /** @type {{px?: number, longPx?: number, mid: {x: number, y: number}}} */ b,
  /** @type {number} */ w,
  /** @type {number} */ lenTol,
  /** @type {number} */ placeTol,
) => {
  const pa = a.longPx;
  const pb = b.px ?? b.longPx ?? 0;
  return Math.abs(pa - pb) / pb <= lenTol && Math.hypot(a.mid.x - b.mid.x, a.mid.y - b.mid.y) <= placeTol * w;
};

const better = (/** @type {Seen} */ a, /** @type {Seen} */ b) => ((a.score ?? 0) >= (b.score ?? 0) ? a : b);

/**
 * The best sheet of a picture (a sheet facing the camera; a sheet lying flat is no longer used).
 * @param {Seen[]} list @returns {Seen|null}
 */
export function pickByOrder(list) {
  const up = list.filter(c => !c.kind || c.kind === "upright");
  return up.length ? up.reduce(better) : null;
}

/**
 * One look.
 * @param {LiveState} st
 * @param {Seen|Seen[]|null} seen the sheet(s) found in this picture (a list: the reflections and the real sheet
 *   come together), or null
 * @param {{w: number, opticsPx: number, exclude?: {x0: number, y0: number, x1: number, y1: number}|null,
 *   locking?: boolean, lockSamples?: number, smoothN?: number}} ctx opticsPx: the sheet's length in picture px
 *   that the optics expect at the set distance; exclude: the athlete's box, a sheet whose middle lies in it is
 *   the shirt; locking false: no new lock is made (during a recording)
 * @returns {{st: LiveState, event: "lock"|"update"|"relock"|"none", lock: Lock|null}}
 */
export function liveStep(st, seen, ctx) {
  const ex = ctx.exclude;
  const list = (Array.isArray(seen) ? seen : seen ? [seen] : []).filter(d => {
    if (!(d.longPx >= OPTICS_MIN * ctx.opticsPx && d.longPx <= OPTICS_MAX * ctx.opticsPx)) return false;
    if (d.kind && d.kind !== "upright") return false;
    return !(ex && d.mid.x >= ex.x0 && d.mid.x <= ex.x1 && d.mid.y >= ex.y0 && d.mid.y <= ex.y1);
  });
  const mk = (/** @type {number} */ px, /** @type {Seen} */ c, /** @type {boolean} */ pinned) =>
    /** @type {Lock} */ ({ px, mid: c.mid, ends: c.ends, kind: "upright", pinned });
  if (!st.lock) {
    if (ctx.locking === false) return { st, event: "none", lock: null };
    const d = pickByOrder(list);
    const need = ctx.lockSamples ?? LOCK_SAMPLES; // field tuning (src/app/tuning.js) may change it
    const cands = d ? [...st.cands, d].slice(-need) : [];
    if (cands.length >= need) {
      const m = median(cands.map(c => c.longPx));
      if (
        cands.every(
          c =>
            Math.abs(c.longPx - m) / m <= LOCK_SPREAD &&
            Math.hypot(c.mid.x - cands[0].mid.x, c.mid.y - cands[0].mid.y) <= LOCK_PLACE * ctx.w,
        )
      ) {
        const lock = mk(m, cands[cands.length - 1], false);
        return { st: { lock, cands: [], buf: [m], other: [] }, event: "lock", lock };
      }
    }
    return { st: { ...st, cands }, event: "none", lock: null };
  }
  const L = st.lock;
  // the sheet that is held, where it was; of several, the nearest (a reflection beside it is ignored)
  const mine = list
    .filter(c => near(c, L, ctx.w, NEAR_LOCK, NEAR_PLACE))
    .sort(
      (a, b) => Math.hypot(a.mid.x - L.mid.x, a.mid.y - L.mid.y) - Math.hypot(b.mid.x - L.mid.x, b.mid.y - L.mid.y),
    );
  if (mine.length) {
    const d = mine[0];
    const buf = [...st.buf, d.longPx].slice(-(ctx.smoothN ?? SMOOTH_N));
    const lock = mk(median(buf), d, L.pinned);
    return { st: { lock, cands: [], buf, other: [] }, event: "update", lock };
  }
  // a sheet the assessor chose is not left for another shape
  if (L.pinned || ctx.locking === false) return { st: { ...st, other: [] }, event: "none", lock: null };
  // somewhere else: seen 3 times in a row, the sheet was moved there
  const d = pickByOrder(list);
  if (!d) return { st: { ...st, other: [] }, event: "none", lock: null };
  const other = [...st.other, d].slice(-RELOCK_N);
  if (other.length >= RELOCK_N) {
    const m = median(other.map(c => c.longPx));
    if (
      other.every(
        c =>
          Math.abs(c.longPx - m) / m <= RELOCK_SPREAD &&
          Math.hypot(c.mid.x - other[0].mid.x, c.mid.y - other[0].mid.y) <= LOCK_PLACE * ctx.w,
      )
    ) {
      const lock = mk(m, other[other.length - 1], false);
      return { st: { lock, cands: [], buf: [m], other: [] }, event: "relock", lock };
    }
  }
  return { st: { ...st, other }, event: "none", lock: null };
}

/**
 * The assessor chose this sheet (tapped it, or placed the dots on it): the lock is set there at once and kept
 * there, whatever else the camera finds.
 * @param {Seen} c @returns {LiveState}
 */
export const pinned = c => ({
  lock: { px: c.longPx, mid: c.mid, ends: c.ends, kind: "upright", pinned: true },
  cands: [],
  buf: [c.longPx],
  other: [],
});

/**
 * The sheet's length in picture px that the optics expect, at a camera distance (m), for a picture of this size
 * (the same optics as the distance estimate).
 * @param {number} distM @param {number} W @param {number} H
 */
export const opticsPx = (distM, W, H) => A4_CM / ((distM * 100 * (H >= W ? 34.61 / 25.4 : 25.96 / 25.4)) / H);
