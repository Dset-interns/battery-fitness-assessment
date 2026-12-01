// Standing Vertical Jump rules (KHOJ Test 4, ruling C21): the score is the jump reach minus the standing reach, both read at the fingertip
// of the raised dominant arm, the athlete standing side-on to the wall. These are the named thresholds and the stance check; the scoring
// itself is in the page's scorer and uses them.
//
// Pure: no DOM, no clock.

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
