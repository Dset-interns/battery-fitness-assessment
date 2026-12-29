// Sit and reach: the rules, one by one: hold, bouncing, toes, heels, fingertips.
import { sitReachRules } from "../../protocol/sitReach.js";

/** @typedef {import("./measure.js").Pt} Pt */

/** The 2 s hold: the 10th-to-90th percentile spread of the held reach may be at most this many cm. */
export const SITREACH_HOLD_SPREAD_CM = 3.5;

/** The 2 s hold: no gap between two frames longer than this. */
export const SITREACH_HOLD_MAX_GAP_MS = 400;

// ---- New in job sitreach. All invented ("tune from validation") unless a source is named. ----
/**
 * A landmark used by one of the new checks (heel, toe, thumb, little finger, index tip, the far knee) must be
 * seen at least this well.
 */
export const SITREACH_LM_MIN_VIS = 0.5;

/** Bounce: a swing back and forward of at least this many cm counts (smaller is noise of the landmarks). */
export const BOUNCE_MIN_AMPLITUDE_CM = 3.0;

/** Bounce: one swing (top to top) is a bounce when it takes at most this many ms. */
export const BOUNCE_MAX_CYCLE_MS = 1000;

/** Sudden movement: the speed is measured over at least this many ms. */
export const SUDDEN_WINDOW_MS = 250;

/**
 * How far the foot stands above the floor line: 90 when the toes point straight up, 0 when the foot lies flat,
 * negative when the toes point down. The sign of u does not matter (the athlete may face either way).
 * @param {Pt} heel @param {Pt} toe @param {Pt} u
 * @returns {number} degrees, -90 to 90
 */
export function footElevationDeg(heel, toe, u) {
  let ux = -u.y;
  let uy = u.x; // perpendicular to the leg; make it point up the picture (y down)
  if (uy > 0) {
    ux = -ux;
    uy = -uy;
  }
  const fx = toe.x - heel.x;
  const fy = toe.y - heel.y;
  const up = fx * ux + fy * uy;
  const along = Math.abs(fx * u.x + fy * u.y);
  return (Math.atan2(up, along) * 180) / Math.PI;
}

/**
 * The distance between the two heels in the picture, in cm.
 * @param {Pt} a
 * @param {Pt} b
 * @param {number} cmPerPx
 * @returns {number}
 */
export function heelGapCm(a, b, cmPerPx) {
  return Math.hypot(a.x - b.x, a.y - b.y) * cmPerPx;
}

/**
 * How far apart two points are along the leg axis, in cm.
 * @param {Pt} a
 * @param {Pt} b
 * @param {Pt} u
 * @param {number} cmPerPx
 * @returns {number}
 */
export function fingertipOffsetCm(a, b, u, cmPerPx) {
  return Math.abs((a.x - b.x) * u.x + (a.y - b.y) * u.y) * cmPerPx;
}

/**
 * The height of the thumb over the little finger (up the picture, across the leg) as a share of the hand
 * length. A hand lying palm down seen from the side has the thumb and the little finger at the same height
 * (about 0); a hand on its edge has the thumb above (about the width of the hand over its length). A hand palm
 * up reads about 0 as well, so palm up cannot be told from palm down in a side view. Null when there is no hand
 * length to compare with.
 * @param {Pt} thumb @param {Pt} pinky @param {Pt} wrist @param {Pt} indexTip @param {Pt} u
 * @returns {number|null}
 */
export function palmTiltRatio(thumb, pinky, wrist, indexTip, u) {
  const handLen = Math.hypot(indexTip.x - wrist.x, indexTip.y - wrist.y);
  if (handLen < 1e-6) return null;
  const nx = -u.y;
  const ny = u.x; // across the leg
  return Math.abs((thumb.x - pinky.x) * nx + (thumb.y - pinky.y) * ny) / handLen;
}

/**
 * The farthest steady hold: a run of usable frames lasting at least holdMs whose 10th-to-90th percentile spread
 * is within tolCm and with no gap over SITREACH_HOLD_MAX_GAP_MS. Its value is the median reach of the run.
 * (Moved unchanged from the old page.)
 * @param {number[]} t ms @param {number[]} v reach in cm @param {boolean[]} use frames that may count
 * @param {number} [holdMs] @param {number} [tolCm]
 * @returns {{value: number, i0: number, i1: number, holdMs: number}|null}
 */
export function sitReachBestHold(t, v, use, holdMs = sitReachRules().holdMs, tolCm = SITREACH_HOLD_SPREAD_CM) {
  /** @type {{value: number, i0: number, i1: number, holdMs: number}|null} */
  let best = null;
  for (let i = 0; i < v.length; i++) {
    if (!use[i]) continue;
    let j = i;
    while (j + 1 < v.length && use[j + 1] && t[j + 1] - t[j] <= SITREACH_HOLD_MAX_GAP_MS && t[j] - t[i] < holdMs) j++;
    if (t[j] - t[i] < holdMs) continue;
    const w = v.slice(i, j + 1).sort((a, b) => a - b);
    const lo = w[Math.floor(0.1 * (w.length - 1))];
    const hi = w[Math.ceil(0.9 * (w.length - 1))];
    if (hi - lo > tolCm) continue;
    const med = w[Math.floor(w.length / 2)];
    if (!best || med > best.value) best = { value: med, i0: i, i1: j, holdMs: t[j] - t[i] };
  }
  return best;
}

/**
 * The turning points of a series that are at least `amp` apart (a zig-zag filter): small wobbles are not
 * turning points.
 * @param {number[]} r @param {number} amp
 * @returns {{i: number, kind: "max"|"min"}[]}
 */
function turningPoints(r, amp) {
  /** @type {{i: number, kind: "max"|"min"}[]} */
  const out = [];
  if (r.length < 2) return out;
  let dir = 0;
  let hi = 0;
  let lo = 0;
  let ext = 0;
  for (let i = 1; i < r.length; i++) {
    if (dir === 0) {
      if (r[i] > r[hi]) hi = i;
      if (r[i] < r[lo]) lo = i;
      if (r[i] - r[lo] >= amp) {
        out.push({ i: lo, kind: "min" });
        dir = 1;
        ext = i;
      } else if (r[hi] - r[i] >= amp) {
        out.push({ i: hi, kind: "max" });
        dir = -1;
        ext = i;
      }
    } else if (dir === 1) {
      if (r[i] > r[ext]) ext = i;
      else if (r[ext] - r[i] >= amp) {
        out.push({ i: ext, kind: "max" });
        dir = -1;
        ext = i;
      }
    } else {
      if (r[i] < r[ext]) ext = i;
      else if (r[i] - r[ext] >= amp) {
        out.push({ i: ext, kind: "min" });
        dir = 1;
        ext = i;
      }
    }
  }
  if (dir !== 0) out.push({ i: ext, kind: dir === 1 ? "max" : "min" });
  return out;
}

/**
 * Bounces in a reach series: a swing back by at least `amp` and forward again, top to top within `maxCycleMs`.
 * @param {number[]} t ms @param {number[]} r cm
 * @param {number} [amp] @param {number} [maxCycleMs]
 * @returns {{cycles: number}}
 */
export function countBounces(t, r, amp = BOUNCE_MIN_AMPLITUDE_CM, maxCycleMs = BOUNCE_MAX_CYCLE_MS) {
  const p = turningPoints(r, amp);
  let cycles = 0;
  for (let k = 0; k + 2 < p.length; k++) {
    if (
      p[k].kind === "max" &&
      p[k + 1].kind === "min" &&
      p[k + 2].kind === "max" &&
      t[p[k + 2].i] - t[p[k].i] <= maxCycleMs
    )
      cycles++;
  }
  return { cycles };
}

/**
 * The fastest forward movement of the reach, in cm per second, over windows of at least `windowMs`. Negative or
 * 0 when it only goes back or stays.
 * @param {number[]} t ms @param {number[]} r cm @param {number} [windowMs]
 * @returns {number}
 */
export function peakForwardSpeed(t, r, windowMs = SUDDEN_WINDOW_MS) {
  let best = -Infinity;
  let j = 0;
  for (let i = 0; i < r.length - 1; i++) {
    if (j <= i) j = i + 1;
    while (j < r.length && t[j] - t[i] < windowMs) j++;
    if (j >= r.length) break;
    best = Math.max(best, ((r[j] - r[i]) * 1000) / (t[j] - t[i]));
  }
  return Number.isFinite(best) ? best : 0;
}
