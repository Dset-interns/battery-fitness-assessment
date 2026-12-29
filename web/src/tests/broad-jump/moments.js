// Broad jump, after the recording: when the athlete stands, jumps and lands, and which pictures to look at.
import { median } from "../../shared/numeric.js";

/** @typedef {import("../../vision/upright.js").Look} Look */

/** The pictures are spread over so many looks next to the jump. Own design. */
export const PICK_FROM = 8;

/**
 * Without the guide's word the jump is the longest way of the feet within this time (ms); it starts at the
 * first share of the way and has landed at the second. Own design.
 */
export const MOVE_MS = 900;
export const MOVE_FROM = 0.15;
export const MOVE_TO = 0.9;

/** The stand is looked at this long before and after the guide called it done (ms). Own design. */
export const STAND_BEFORE_MS = 600;
export const STAND_AFTER_MS = 200;

/**
 * Which part of the recording is looked at (ms): before the take-off the guide saw, and after the landing it
 * saw; and one picture in so many ms, the feet are found in each. Own design.
 */
export const LOOK_BEFORE_MS = 1600;

export const LOOK_AFTER_MS = 1300;

export const LOOK_EVERY_MS = 60;

/**
 * The feet stand still when they stay within this share of the athlete's height for so long (ms). Own design:
 * 0.012 is about 2 cm.
 */
export const STILL_SHARE = 0.012;

export const STILL_MS = 240;

/**
 * The feet are still again at most so long (ms) after they were still before the jump: longer, and something
 * else happened in between (a step after the landing). Own design; first recording: 0.8 s.
 */
export const STILL_GAP_MS = 1500;

/**
 * After the landing: the hips lower than this over the soles, or a hand this near to the floor behind the
 * heels, as shares of the height: sat or fell back. Own design.
 */
export const HIPS_LOW = 0.12;

export const HAND_LOW = 0.05;

/**
 * The still moments of the feet: the last before they leave and the first after they land.
 * @param {Look[]} looks in time order
 * @returns {{before: Look[], after: Look[]}|null}
 */
export function stillMoments(looks) {
  if (looks.length < 8) return null;
  const tall = median(looks.map(l => l.tall));
  const most = STILL_SHARE * tall;
  const runs = /** @type {Look[][]} */ ([]);
  // Every moment is tried as the start of a still time, and still times that touch are one: cut one after the
  // other, the last one before a jump could end too early (28 Dec 2026, attempt 6)
  for (let i = 0, end = -1; i < looks.length; i++) {
    let j = i;
    let lo = looks[i].x;
    let hi = lo;
    while (looks[j].t - looks[i].t < STILL_MS && j + 1 < looks.length) {
      j++;
      lo = Math.min(lo, looks[j].x);
      hi = Math.max(hi, looks[j].x);
    }
    if (looks[j].t - looks[i].t < STILL_MS || hi - lo > most) continue;
    if (i <= end) runs[runs.length - 1].push(...looks.slice(end + 1, j + 1));
    else runs.push(looks.slice(i, j + 1));
    end = Math.max(end, j);
  }
  let at = -1;
  let far = 0;
  for (let i = 1; i < runs.length; i++) {
    const d = Math.abs(
      median(runs[i].slice(0, PICK_FROM).map(l => l.x)) - median(runs[i - 1].slice(-PICK_FROM).map(l => l.x)),
    );
    if (d > far) {
      far = d;
      at = i;
    }
  } // the jump is the longest way between two still moments
  return at < 1 || far < 0.12 * tall || runs[at][0].t - runs[at - 1][runs[at - 1].length - 1].t > STILL_GAP_MS
    ? null
    : { before: runs[at - 1], after: runs[at] };
}

/**
 * When the athlete stood, left the floor and landed: from the guide, or, when the guide missed the jump, from
 * the feet in the live frames. All in one clock.
 * @param {{phases: Array<[string, number]>, stands: number[], frames: Array<{t: number, ankX?: number}>}} a
 * @returns {{stand: number, air: number, landed: number}|null} null: no jump after a still stand
 */
export function broadMoments({ phases, stands, frames }) {
  const last = (/** @type {string} */ p) =>
    phases.filter(q => q[0] === p).reduce((/** @type {number|null} */ m, q) => q[1], null);
  let air = last("air");
  let landed = last("landed");
  if (air !== null && (landed === null || landed < air)) landed = air + 1500;
  if (air === null) {
    const f = /** @type {Array<{t: number, ankX: number}>} */ (frames.filter(q => Number.isFinite(q.ankX)));
    let far = 0;
    let at = -1;
    let to = -1;
    for (let i = 0, j = 0; i < f.length; i++) {
      while (j + 1 < f.length && f[j + 1].t - f[i].t <= MOVE_MS) j++;
      const d = Math.abs(f[j].ankX - f[i].ankX);
      if (d > far) {
        far = d;
        at = i;
        to = j;
      }
    }
    if (at < 0) return null;
    const way = f.slice(at, to + 1);
    const gone = (/** @type {number} */ share) =>
      /** @type {{t: number}} */ (way.find(q => Math.abs(q.ankX - f[at].ankX) >= share * far)).t;
    air = gone(MOVE_FROM);
    landed = gone(MOVE_TO);
  }
  const before = stands.filter(t => t <= /** @type {number} */ (air));
  return before.length ? { stand: Math.max(...before), air, landed: /** @type {number} */ (landed) } : null;
}

/**
 * The times that are looked at: around the stand, and around the jump; not the wait between them.
 * @param {{standMs: number, airMs: number, landedMs: number}} o
 */
export function lookTimes({ standMs, airMs, landedMs }) {
  const out = [];
  const a = [Math.max(0, standMs - STAND_BEFORE_MS), standMs + STAND_AFTER_MS];
  const b = [Math.max(0, airMs - LOOK_BEFORE_MS), landedMs + LOOK_AFTER_MS];
  for (let t = Math.min(a[0], b[0]); t < b[1]; t += LOOK_EVERY_MS)
    if ((t >= a[0] && t <= a[1]) || t >= b[0]) out.push(t);
  return out;
}
