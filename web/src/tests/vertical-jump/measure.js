// Standing Vertical Jump rules (KHOJ Test 4, ruling C21): the score is the jump reach minus the standing reach,
// both read at the fingertip of the raised dominant arm, the athlete standing side-on to the wall. These are the
// named thresholds and the stance check; the scoring itself is in the page's scorer and uses them.
//
// Pure: no DOM, no clock.
import { median, pct } from "../../shared/numeric.js";
import { SIDE_ON_MAX_SHOULDER_RATIO } from "../shared/sideOn.js";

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

/** At least this share of the usable frames must be side-on for the result to be rated green. */
export const MIN_SIDE_ON_SHARE = 0.7;

/**
 * @param {number|null|undefined} shoulderRatio horizontal distance between the shoulders divided by the
 *   shoulder-to-hip distance
 * @returns {boolean}
 */
export const isSideOn = shoulderRatio =>
  typeof shoulderRatio === "number" && Number.isFinite(shoulderRatio) && shoulderRatio <= SIDE_ON_MAX_SHOULDER_RATIO;

/**
 * How much of a recording was side-on.
 * @param {Array<{shoulderRatio?: number}>} frames usable frames
 * @returns {{share: number|null, ok: boolean, framesRead: number}} share is null when no frame carried a
 *   reading, and then ok is true: a missing reading is not evidence against the stance, so nothing is claimed
 *   either way and the caller keeps the other checks.
 */
export function sideOnShare(frames) {
  const read = frames.filter(f => Number.isFinite(f.shoulderRatio));
  if (!read.length) return { share: null, ok: true, framesRead: 0 };
  const share = read.filter(f => isSideOn(f.shoulderRatio)).length / read.length;
  return { share, ok: share >= MIN_SIDE_ON_SHARE, framesRead: read.length };
}

// ---- The standing reach: heels down and the arm stretched (KHOJ Test 4, job jumps)
// ----------------------------------------------------- Handbook Test 4: "keeping the dominant arm raised and
// stretched completely above the head. He/she will then touch the marked scale on the wall with the tip of the
// middle finger without raising heels." Both are checked on the frames of the standing reach. A check that cannot
// be done (the landmark not seen) is amber with a reason; it is never a silent pass and never a rejection.

/**
 * How far the heels may be above the toes (cm) during the standing reach and still count as "heels down". A
 * flat foot reads a centimetre or two (the heel and toe landmarks are not at one height); standing on the toes
 * reads several. The handbook gives no number. Invented, tune from validation (docs/TUNABLES.md).
 */
export const VJ_HEEL_RAISE_MAX_CM = 4.0;

/**
 * The share of the standing-reach frames in which the heels (and the elbow of the raised arm) must have been
 * seen for the check to count. Invented, tune from validation.
 */
export const VJ_MIN_STANDING_SEEN_SHARE = 0.5;

/**
 * Were the heels down at the standing reach?
 * @param {Array<{heelRaisePx?: number|null}>} frames the frames of the standing reach; heelRaisePx: how far the
 *   heel is above the toe, in pixels, null when not seen
 * @param {number} cmPerPx
 * @returns {{status: "down"|"raised"|"unverified", raiseCm: number|null, seenShare: number|null}} raiseCm: the
 *   median over the frames that had a reading. unverified: too few readings, or no usable scale.
 */
export function heelsDownAtStandingReach(frames, cmPerPx) {
  const vals = frames
    .map(f => f.heelRaisePx)
    .filter(/** @returns {v is number} */ v => typeof v === "number" && Number.isFinite(v));
  const seenShare = frames.length ? vals.length / frames.length : null;
  if (
    !frames.length ||
    !(cmPerPx > 0) ||
    !Number.isFinite(cmPerPx) ||
    seenShare === null ||
    seenShare < VJ_MIN_STANDING_SEEN_SHARE
  )
    return { status: "unverified", raiseCm: null, seenShare };
  const raiseCm = median(vals) * cmPerPx;
  return { status: raiseCm > VJ_HEEL_RAISE_MAX_CM ? "raised" : "down", raiseCm, seenShare };
}

/**
 * Could the arm be seen to be stretched at the standing reach? The raised arm is only taken as stretched when
 * its elbow was seen (the elbow angle is what says so); a hidden elbow used to count as straight.
 * @param {Array<{elbowSeen?: boolean}>} frames the frames of the standing reach
 * @returns {{verified: boolean, seenShare: number|null}}
 */
export function armVerifiedAtStandingReach(frames) {
  if (!frames.length) return { verified: false, seenShare: null };
  const seenShare = frames.filter(f => f.elbowSeen === true).length / frames.length;
  return { verified: seenShare >= VJ_MIN_STANDING_SEEN_SHARE, seenShare };
}

// ---- Rule 2a: no rule rejects an attempt on a single noisy frame (owner, 11 Dec 2026; docs/audit/REJECT_RULES.md
// V1, V2, V3, V5) ----------------- All numbers below are our own design (docs/TUNABLES.md, KI-030): tune from
// calibration, Sat 12 Dec table.

/**
 * A hip drop before take-off of less than this (cm) is "no knee dip seen". It is an engineering guard, not a
 * handbook rule (KHOJ Test 4 says nothing about a countermovement), so it only makes the result amber
 * (VJ_NO_DIP_SEEN); it never rejects. 4 cm is the value the page already had.
 */
export const VJ_DIP_SEEN_MIN_CM = 4.0;

/**
 * @param {number} dipCm the deepest hip drop in the 1.2 s before take-off
 * @returns {boolean} true when a knee dip was seen
 */
export const dipSeen = dipCm => Number.isFinite(dipCm) && dipCm >= VJ_DIP_SEEN_MIN_CM;

// ---- V5: the standing reach found from sustained evidence
// ------------------------------------------------------------------------------ KHOJ Test 4: the dominant arm
// raised and stretched, the middle fingertip touching the scale, heels down. Used to be: every frame of a 1 s run
// had to pass four raw per-frame tests and the raw fingertip had to stay within 3 cm from its minimum to its
// maximum, so one frame with the elbow at 144 degrees, a visibility dip or one wild fingertip sample made it "no
// standing reach", an athlete foul that uses the attempt.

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

// ---- V2: walking toward or away from the camera (rule 2a)
// --------------------------------------------------------------------------------- KHOJ Test 4: "He/she should
// jump from the spot without shuffling of feet and approach steps". The body's size in the picture (shoulder to
// foot, px) before take-off against after landing says whether the athlete moved toward or away from the camera.
// The windows hold a knee dip before and a landing crouch after, which shorten shoulder-to-foot, and a single bad
// pose frame: so each window is read at its upright size, a high percentile.

/**
 * The percentile of the size over each window read as the upright size. Invented (KI-030), tune from
 * calibration, Sat 12 Dec table.
 */
export const VJ_SIZE_UPRIGHT_PCT = 0.75;

/**
 * A change of the upright size over this percent is the foul VJ_MOVED_TOWARD_CAMERA (athlete foul, uses the
 * attempt). Invented, tune from calibration.
 */
export const VJ_SIZE_REJECT_PCT = 20;

/**
 * A change over this percent, up to VJ_SIZE_REJECT_PCT, scores the jump and caps it at amber
 * VJ_SIZE_CHANGED_UNSURE (the old foul limit was 10 percent on the median). Invented, tune from calibration.
 */
export const VJ_SIZE_AMBER_PCT = 10;

/** Each window needs at least this many readings, or nothing is claimed. */
export const VJ_SIZE_MIN_READINGS = 3;

/**
 * @param {number[]} pre body size (px) of the frames before take-off
 * @param {number[]} post body size (px) of the frames after landing
 * @returns {{status: "ok"|"unsure"|"reject"|"unknown", pct: number|null}} pct: the size after landing against
 *   before it, in percent (unsigned); unknown: too few readings
 */
export function bodySizeChange(pre, post) {
  const a = pre.filter(Number.isFinite);
  const b = post.filter(Number.isFinite);
  if (a.length < VJ_SIZE_MIN_READINGS || b.length < VJ_SIZE_MIN_READINGS) return { status: "unknown", pct: null };
  const before = pct(a, VJ_SIZE_UPRIGHT_PCT);
  const after = pct(b, VJ_SIZE_UPRIGHT_PCT);
  if (!(before > 0)) return { status: "unknown", pct: null };
  const change = Math.abs(after / before - 1) * 100;
  // a float error of the last digit is not counted as being past a limit
  const rounded = Number(change.toPrecision(12));
  return {
    status: rounded > VJ_SIZE_REJECT_PCT ? "reject" : rounded > VJ_SIZE_AMBER_PCT ? "unsure" : "ok",
    pct: change,
  };
}

// ---- V1: the phone moved (technical, rule 2a)
// ----------------------------------------------------------------------------------------------- A phone that was
// tilted or touched shifts the whole picture and looks like a jump. The jump itself jolts a phone on a stand for a
// few frames, so the peak-to-peak range of the tilt over the clip (the old test) read the jump as a phone move.
// What says the phone moved is that the tilt before the jump and the tilt after it differ: the median of each.

/**
 * The tilt (degrees, pitch or roll) the median may change by from before take-off to after landing. The limit
 * the page already had (a larger one is a bump); the statistic is new.
 */
export const VJ_PHONE_TILT_MEDIAN_SHIFT_DEG = 4;

/**
 * The window before take-off (ms) and the window after landing (ms) the tilt is taken over. The windows the
 * page already used.
 */
export const VJ_PHONE_PRE_MS = 1000;

export const VJ_PHONE_POST_MS = 500;

/**
 * Each window needs at least this many tilt samples, or nothing is claimed (no sensor data: do not block).
 * Invented (KI-030).
 */
export const VJ_PHONE_MIN_SAMPLES = 3;

/**
 * @param {Array<{pitch: number, roll: number}|null|undefined>} pre tilt samples of the VJ_PHONE_PRE_MS before
 *   take-off
 * @param {Array<{pitch: number, roll: number}|null|undefined>} post tilt samples of the VJ_PHONE_POST_MS after
 *   landing
 * @returns {{moved: boolean, shiftDeg: number|null}} shiftDeg: the larger of the pitch shift and the roll shift
 *   of the median, null with too few samples
 */
export function phoneTiltShift(pre, post) {
  const a = pre.filter(
    /** @returns {o is {pitch: number, roll: number}} */ o =>
      !!o && Number.isFinite(o.pitch) && Number.isFinite(o.roll),
  );
  const b = post.filter(
    /** @returns {o is {pitch: number, roll: number}} */ o =>
      !!o && Number.isFinite(o.pitch) && Number.isFinite(o.roll),
  );
  if (a.length < VJ_PHONE_MIN_SAMPLES || b.length < VJ_PHONE_MIN_SAMPLES) return { moved: false, shiftDeg: null };
  const shiftDeg = Math.max(
    Math.abs(median(b.map(o => o.pitch)) - median(a.map(o => o.pitch))),
    Math.abs(median(b.map(o => o.roll)) - median(a.map(o => o.roll))),
  );
  return { moved: Number(shiftDeg.toPrecision(12)) > VJ_PHONE_TILT_MEDIAN_SHIFT_DEG, shiftDeg };
}
