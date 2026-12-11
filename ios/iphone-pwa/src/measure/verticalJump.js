// Standing Vertical Jump rules (KHOJ Test 4, ruling C21): the score is the jump reach minus the standing reach, both read at the fingertip
// of the raised dominant arm, the athlete standing side-on to the wall. These are the named thresholds and the stance check; the scoring
// itself is in the page's scorer and uses them.
//
// Pure: no DOM, no clock.
import { median } from "../core/numeric.js";

/**
 * How long the standing reach (the raised arm and fingertip, heels down) must be held still before the jump. The on-screen instruction
 * says "hold 1 second"; the scorer used 0.4 s, which did not match what the assessor was told.
 */
export const STANDING_REACH_HOLD_MS = 1000;
/** The fingertip may move this far (cm) during that hold and still count as held still. */
export const STANDING_REACH_MAX_DRIFT_CM = 3.0;
/** The standing reach must come within this long before the jump, so an arm raised while setting up is not paired with a later jump. */
export const STANDING_REACH_MAX_BEFORE_JUMP_MS = 6000;
/**
 * Side-on to the wall means the shoulders are one behind the other as the camera sees them. The horizontal distance between the two
 * shoulder points, as a share of the shoulder-to-hip distance, is about 0.8 for a person squarely facing the camera and under 0.4
 * seen from the side. Above this the athlete is not side-on. Own design value, to be tuned with the pilot footage.
 */
export const SIDE_ON_MAX_SHOULDER_RATIO = 0.55;
/** At least this share of the usable frames must be side-on for the result to be rated green. */
export const MIN_SIDE_ON_SHARE = 0.7;

/**
 * @param {number|null|undefined} shoulderRatio horizontal distance between the shoulders divided by the shoulder-to-hip distance
 * @returns {boolean}
 */
export const isSideOn = shoulderRatio => typeof shoulderRatio === "number" && Number.isFinite(shoulderRatio) && shoulderRatio <= SIDE_ON_MAX_SHOULDER_RATIO;

/**
 * How much of a recording was side-on.
 * @param {Array<{shoulderRatio?: number}>} frames usable frames
 * @returns {{share: number|null, ok: boolean, framesRead: number}} share is null when no frame carried a reading, and then ok is true:
 *   a missing reading is not evidence against the stance, so nothing is claimed either way and the caller keeps the other checks.
 */
export function sideOnShare(frames) {
  const read = frames.filter(f => Number.isFinite(f.shoulderRatio));
  if (!read.length) return { share: null, ok: true, framesRead: 0 };
  const share = read.filter(f => isSideOn(f.shoulderRatio)).length / read.length;
  return { share, ok: share >= MIN_SIDE_ON_SHARE, framesRead: read.length };
}

// ---- The standing reach: heels down and the arm stretched (KHOJ Test 4, job jumps) -----------------------------------------------------
// Handbook Test 4: "keeping the dominant arm raised and stretched completely above the head. He/she will then touch the marked scale on the wall
// with the tip of the middle finger without raising heels." Both are checked on the frames of the standing reach. A check that cannot be done
// (the landmark not seen) is amber with a reason; it is never a silent pass and never a rejection.

/**
 * How far the heels may be above the toes (cm) during the standing reach and still count as "heels down". A flat foot reads a centimetre or two
 * (the heel and toe landmarks are not at one height); standing on the toes reads several. The handbook gives no number. Invented, tune from
 * validation (docs/TUNABLES.md).
 */
export const VJ_HEEL_RAISE_MAX_CM = 4.0;
/** The share of the standing-reach frames in which the heels (and the elbow of the raised arm) must have been seen for the check to count. Invented, tune from validation. */
export const VJ_MIN_STANDING_SEEN_SHARE = 0.5;

/**
 * Were the heels down at the standing reach?
 * @param {Array<{heelRaisePx?: number|null}>} frames the frames of the standing reach; heelRaisePx: how far the heel is above the toe, in pixels, null when not seen
 * @param {number} cmPerPx
 * @returns {{status: "down"|"raised"|"unverified", raiseCm: number|null, seenShare: number|null}}
 *   raiseCm: the median over the frames that had a reading. unverified: too few readings, or no usable scale.
 */
export function heelsDownAtStandingReach(frames, cmPerPx) {
  const vals = frames.map(f => f.heelRaisePx).filter(/** @returns {v is number} */ v => typeof v === "number" && Number.isFinite(v));
  const seenShare = frames.length ? vals.length / frames.length : null;
  if (!frames.length || !(cmPerPx > 0) || !Number.isFinite(cmPerPx) || seenShare === null || seenShare < VJ_MIN_STANDING_SEEN_SHARE) return { status: "unverified", raiseCm: null, seenShare };
  const raiseCm = median(vals) * cmPerPx;
  return { status: raiseCm > VJ_HEEL_RAISE_MAX_CM ? "raised" : "down", raiseCm, seenShare };
}

/**
 * Could the arm be seen to be stretched at the standing reach? The raised arm is only taken as stretched when its elbow was seen (the elbow angle
 * is what says so); a hidden elbow used to count as straight.
 * @param {Array<{elbowSeen?: boolean}>} frames the frames of the standing reach
 * @returns {{verified: boolean, seenShare: number|null}}
 */
export function armVerifiedAtStandingReach(frames) {
  if (!frames.length) return { verified: false, seenShare: null };
  const seenShare = frames.filter(f => f.elbowSeen === true).length / frames.length;
  return { verified: seenShare >= VJ_MIN_STANDING_SEEN_SHARE, seenShare };
}

// ---- Rule 2a: no rule rejects an attempt on a single noisy frame (owner, 11 Dec 2026; docs/audit/REJECT_RULES.md V1, V2, V3, V5) -----------------
// All numbers below are our own design (docs/TUNABLES.md, KI-030): tune from calibration, Sat 12 Dec table.

/**
 * A hip drop before take-off of less than this (cm) is "no knee dip seen". It is an engineering guard, not a handbook rule (KHOJ Test 4 says
 * nothing about a countermovement), so it only makes the result amber (VJ_NO_DIP_SEEN); it never rejects. 4 cm is the value the page already had.
 */
export const VJ_DIP_SEEN_MIN_CM = 4.0;
/** @param {number} dipCm the deepest hip drop in the 1.2 s before take-off @returns {boolean} true when a knee dip was seen */
export const dipSeen = dipCm => Number.isFinite(dipCm) && dipCm >= VJ_DIP_SEEN_MIN_CM;
