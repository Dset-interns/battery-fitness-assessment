// Vertical jump: finding the standing reach before the jump.
import { median, pct } from "../../shared/numeric.js";

/**
 * How long the standing reach (the raised arm and fingertip, heels down) must be held still before the jump.
 * The on-screen instruction says "hold 1 second"; the scorer used 0.4 s, which did not match what the assessor
 * was told.
 */
export const STANDING_REACH_HOLD_MS = 1000;

/** The fingertip may move this far (cm) during that hold and still count as held still. */
export const STANDING_REACH_MAX_DRIFT_CM = 3.0;

/**
 * The standing reach must come within this long before the jump, so an arm raised while setting up is not
 * paired with a later jump.
 */
export const STANDING_REACH_MAX_BEFORE_JUMP_MS = 6000;

/**
 * A window of the hold passes when at least this share of its frames pass the per-frame tests (after bridging).
 * Invented (KI-030), tune from calibration, Sat 12 Dec table.
 */
export const VJ_REACH_SHARE = 0.8;

/**
 * A dropout (frames failing the per-frame tests between two passing frames) inside a window is bridged, and
 * does not end the hold, when the two passing frames are at most this far apart in time (ms); a longer hole
 * breaks the window. The bad frames still count against VJ_REACH_SHARE. Invented, tune from calibration.
 */
export const VJ_REACH_BRIDGE_MS = 200;

/**
 * The fingertip steadiness is the range between these two percentiles of the tip height, against
 * STANDING_REACH_MAX_DRIFT_CM, in place of min to max. Invented, tune from calibration.
 */
export const VJ_REACH_RANGE_LOW_PCT = 0.1;

export const VJ_REACH_RANGE_HIGH_PCT = 0.9;

/**
 * The arm was "up for most of the time" when at least this share of the frames of a VJ_REACH_UNSURE_SPAN_MS
 * window before take-off had the arm up. With that but no strict hold, the result is amber
 * VJ_STANDING_REACH_UNSURE, scored from the best window. Under it, there was no raised-arm window and
 * VJ_NO_STANDING_REACH stays. Invented, tune from calibration.
 */
export const VJ_REACH_UNSURE_SHARE = 0.6;

/**
 * The length (ms) of the window in which VJ_REACH_UNSURE_SHARE is read: two holds. A shorter one (1 s) read a
 * 0.65 s raise of the arm as most of the time. Invented, tune from calibration.
 */
export const VJ_REACH_UNSURE_SPAN_MS = 2 * STANDING_REACH_HOLD_MS;

/**
 * Finds the standing reach before a take-off.
 * @param {{t: number[], pass: boolean[], armUp: boolean[], tip: number[], cmPerPx: number, takeIdx: number}} a
 *   frame arrays of equal length. pass: the per-frame tests (arm up, elbow straight, landmarks seen, a finite
 *   fingertip, the ankle on the floor); armUp: the arm up alone; tip: the raw fingertip y in px (NaN when not
 *   read); takeIdx: the first airborne frame (the hold ends before it).
 * @returns {{status: "found"|"unsure"|"none", reach: {y: number, frames: number, from: number, to:
 *   number}|null, armUpShare: number}} found: a window of at least STANDING_REACH_HOLD_MS passes the share
 *   (VJ_REACH_SHARE of the frames pass, and no hole inside it is longer than VJ_REACH_BRIDGE_MS) and its
 *   fingertip p10 to p90 range is within STANDING_REACH_MAX_DRIFT_CM; the latest such window. unsure: no such
 *   window, but the arm was up in VJ_REACH_UNSURE_SHARE of a VJ_REACH_UNSURE_SPAN_MS window; reach is the best
 *   window (most passing frames, the latest on a tie). none: neither.
 */
export function findStandingReach({ t, pass, armUp, tip, cmPerPx, takeIdx }) {
  const last = Math.min(takeIdx, t.length) - 1;
  let k0 = last + 1;
  while (k0 > 0 && t[last] - t[k0 - 1] <= STANDING_REACH_MAX_BEFORE_JUMP_MS) k0--;
  /**
   * @param {number} i
   * @param {number} j
   * @returns {{good: number, tips: number[], gapOk: boolean}} the passing frames of the window, the tips of
   *   those, and whether every dropout inside it is short
   */
  const read = (i, j) => {
    let good = 0;
    let gapOk = true;
    const tips = [];
    for (let k = i; k <= j; k++) {
      if (pass[k]) {
        good++;
        if (Number.isFinite(tip[k])) tips.push(tip[k]);
        continue;
      }
      let b = k;
      while (b + 1 <= j && !pass[b + 1]) b++;
      // a hole in the middle that is too long to bridge
      if (k > i && b < j && t[b + 1] - t[k - 1] > VJ_REACH_BRIDGE_MS) gapOk = false;
      k = b;
    }
    return { good, tips, gapOk };
  };
  /** @type {{y: number, frames: number, from: number, to: number}|null} */ let found = null;
  /** @type {{y: number, frames: number, from: number, to: number, good: number}|null} */ let best = null;
  for (let i = k0; i <= last; i++) {
    let j = i;
    while (j <= last && t[j] - t[i] < STANDING_REACH_HOLD_MS) j++;
    if (j > last) break;
    const { good, tips, gapOk } = read(i, j);
    const n = j - i + 1;
    if (tips.length < 3) continue;
    const reach = { y: median(tips), frames: n, from: i, to: j };
    if (!best || good >= best.good) best = { ...reach, good };
    const range = (pct(tips, VJ_REACH_RANGE_HIGH_PCT) - pct(tips, VJ_REACH_RANGE_LOW_PCT)) * cmPerPx;
    if (gapOk && good / n >= VJ_REACH_SHARE && range <= STANDING_REACH_MAX_DRIFT_CM) found = reach;
  }
  // The share of the arm being up in the best window of VJ_REACH_UNSURE_SPAN_MS (the whole look-back when it is
  // shorter than that)
  let armUpShare = 0;
  let anyFull = false;
  for (let e = k0; e <= last; e++) {
    if (t[e] - t[k0] < VJ_REACH_UNSURE_SPAN_MS) continue;
    anyFull = true;
    let s = e;
    while (s > k0 && t[e] - t[s - 1] <= VJ_REACH_UNSURE_SPAN_MS) s--;
    let up = 0;
    for (let k = s; k <= e; k++) if (armUp[k]) up++;
    armUpShare = Math.max(armUpShare, up / (e - s + 1));
  }
  if (!anyFull && last >= k0) {
    let up = 0;
    for (let k = k0; k <= last; k++) if (armUp[k]) up++;
    armUpShare = up / (last - k0 + 1);
  }
  if (found) return { status: "found", reach: found, armUpShare };
  if (best && armUpShare >= VJ_REACH_UNSURE_SHARE)
    return { status: "unsure", reach: { y: best.y, frames: best.frames, from: best.from, to: best.to }, armUpShare };
  return { status: "none", reach: null, armUpShare };
}
