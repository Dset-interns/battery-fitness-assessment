// Capture limits, from the Concept Note v3.0 (Jul 2026), section 6.3.1, plus the rulings that override parts of
// it. They apply under both profiles: KHOJ gives no capture limits.
//
// What happens outside the limits is decided by rulings C27 and C37, not by the Concept Note's "reject":
// - below the minimum duration: do NOT reject. Warn clearly, still analyse, and cap the confidence at amber with
// the reason.
// - over the maximum: warn near the limit and auto-stop at it.
// - oversized: compress. Size never rejects a clip (C37).
import { reason, withReasons } from "../scoring/reasons.js";
import { floorTo } from "../shared/numeric.js";

/** [minimum, maximum] seconds, Concept Note 6.3.1. */
export const DURATION_SEC = Object.freeze({
  height: Object.freeze([10, 30]),
  sit_and_reach: Object.freeze([10, 30]),
  vertical_jump: Object.freeze([15, 30]),
  broad_jump: Object.freeze([15, 30]),
  medicine_ball_throw: Object.freeze([15, 30]),
  sprint_30m: Object.freeze([10, 45]),
  shuttle_run: Object.freeze([15, 60]),
  sit_ups: Object.freeze([30, 60]),
  endurance_run: Object.freeze([120, 900]),
});

// Ruling C38: the endurance run hard-stops at 17 minutes and the video is cut off after that. The Concept Note
// says 15 minutes (900 s). The ruling is specific to the endurance run, so 1020 s is used there. Recorded in
// Known_Issues.md.
export const ENDURANCE_HARD_STOP_SEC = 1020;

export const ENDURANCE_CONCEPT_NOTE_MAX_SEC = 900;

/**
 * [minimum, maximum] megabytes per video, Concept Note 6.3.1, with 50 percent tolerance. Advisory: size never
 * rejects a clip (C37).
 */
export const VIDEO_MB = Object.freeze({
  height: Object.freeze([2, 15]),
  sit_and_reach: Object.freeze([2, 15]),
  vertical_jump: Object.freeze([3, 15]),
  broad_jump: Object.freeze([3, 15]),
  medicine_ball_throw: Object.freeze([3, 15]),
  sprint_30m: Object.freeze([2, 25]),
  shuttle_run: Object.freeze([3, 30]),
  sit_ups: Object.freeze([5, 30]),
  endurance_run: Object.freeze([20, 200]),
});

export const SIZE_TOLERANCE = 0.5;

/** The weight photo, in bytes: 100 KB to 1 MB (Concept Note 6.3.1). */
export const WEIGHT_PHOTO_BYTES = Object.freeze([100 * 1024, 1024 * 1024]);

/**
 * @param {number} bytes
 * @returns {"over"|"under"|"ok"} where a weight photo of this size sits against WEIGHT_PHOTO_BYTES
 */
export function photoSizeState(bytes) {
  if (bytes > WEIGHT_PHOTO_BYTES[1]) return "over";
  if (bytes < WEIGHT_PHOTO_BYTES[0]) return "under";
  return "ok";
}

/** The ways a photo is encoded, from the best to the smallest: the first that is not over the limit is kept. */
export const PHOTO_STEPS = Object.freeze([
  Object.freeze({ maxEdge: 1280, quality: 0.8 }),
  Object.freeze({ maxEdge: 1280, quality: 0.65 }),
  Object.freeze({ maxEdge: 1024, quality: 0.6 }),
  Object.freeze({ maxEdge: 800, quality: 0.5 }),
  Object.freeze({ maxEdge: 640, quality: 0.4 }),
]);

/**
 * Encodes a photo with the best step that fits under the size limit. Size is never a reason to refuse a photo
 * (C37): if even the smallest step is over, that one is returned. A photo under the minimum is returned as it
 * is, with its state, so the page can tell the assessor.
 * @param {(step: {maxEdge: number, quality: number}) => Promise<Blob>} encode
 * @returns {Promise<{blob: Blob, state: "over"|"under"|"ok", step: number}>}
 */
export async function encodePhotoWithinLimit(encode) {
  let blob = await encode(PHOTO_STEPS[0]);
  let i = 0;
  while (photoSizeState(blob.size) === "over" && i < PHOTO_STEPS.length - 1) blob = await encode(PHOTO_STEPS[++i]);
  return { blob, state: photoSizeState(blob.size), step: i };
}

/**
 * The warning before the maximum is proportional: this share of the maximum, but never less than the floor
 * below. Own design under C27 ("warn near the limit"; the rulings give no number): 3 s of warning on a 30 s
 * clip is too little to act on, and 5 s on a 17 minute run is far too little.
 */
export const NEAR_MAX_SHARE = 0.1;

/** The shortest warning, in seconds. */
export const NEAR_MAX_FLOOR_SEC = 5;

/** Seconds of warning before the maximum for this test. @param {string} testKey @returns {number} */
export function nearMaxWarningSec(testKey) {
  const hi = maxSeconds(testKey);
  if (hi === null) throw new Error(`Unknown test "${testKey}"`);
  return Math.max(NEAR_MAX_FLOOR_SEC, Math.round(hi * NEAR_MAX_SHARE));
}

/**
 * Seconds left until the recording stops by itself, for the countdown.
 * @param {string} testKey
 * @param {number} seconds
 * @returns {number}
 */
export function secondsLeft(testKey, seconds) {
  const hi = maxSeconds(testKey);
  if (hi === null) throw new Error(`Unknown test "${testKey}"`);
  return Math.max(0, Math.ceil(hi - seconds));
}

/**
 * The still-hold a measurement needs, which is NOT the recording minimum above. The Concept Note's 10 s is the
 * shortest clip; the Height measurement itself reads the steadiest stretch of the clip (the plateau selector
 * takes the most stable window of at least 6 valid frames), so the athlete has to stand correctly for `sec`
 * seconds in total (not necessarily in one piece) with at least `frames` valid frames, and the recording then
 * runs on to the minimum without asking the athlete to hold still any longer. Own design: 3 s and 18 frames
 * keep the median of the plateau on a few dozen frames even at a low frame rate. To be tuned from the pilot
 * (docs/development/TUNABLES.md).
 */
export const HOLD_REQUIRED = Object.freeze({ height: Object.freeze({ sec: 3, frames: 18 }) });

/**
 * Where a still-hold test stands, for the screen and for when to stop: the hold is met once enough valid
 * standing time and frames have been seen; the recording is done once the hold is met AND the recording minimum
 * has passed.
 * @param {string} testKey
 * @param {{elapsedSec: number, validSec: number, validFrames: number}} seen
 * @returns {{holdMet: boolean, minMet: boolean, done: boolean, holdSecLeft: number, minSecLeft: number} | null}
 *   null for a test with no hold
 */
export function holdProgress(testKey, { elapsedSec, validSec, validFrames }) {
  const h = HOLD_REQUIRED[/** @type {keyof typeof HOLD_REQUIRED} */ (testKey)];
  if (!h) return null;
  const holdMet = validSec >= h.sec && validFrames >= h.frames;
  const minMet = elapsedSec >= (minSeconds(testKey) ?? 0);
  return {
    holdMet,
    minMet,
    done: holdMet && minMet,
    holdSecLeft: Math.max(0, h.sec - validSec),
    minSecLeft: Math.max(0, Math.ceil((minSeconds(testKey) ?? 0) - elapsedSec)),
  };
}

/** The tables above, looked up by a test key that may be unknown (then the entry is undefined, as at run time). */
const durationOf = (/** @type {string} */ k) =>
  /** @type {Readonly<Record<string, readonly number[]|undefined>>} */ (DURATION_SEC)[k];

const videoMbOf = (/** @type {string} */ k) =>
  /** @type {Readonly<Record<string, readonly number[]|undefined>>} */ (VIDEO_MB)[k];

/**
 * The longest a recording of this test may run: the Concept Note maximum, except the endurance run (C38).
 * @param {string} testKey
 * @returns {number|null} seconds; null for a test with no recording limit
 */
export function maxSeconds(testKey) {
  if (testKey === "endurance_run") return ENDURANCE_HARD_STOP_SEC;
  const d = durationOf(testKey);
  return d ? d[1] : null;
}

/**
 * The shortest recording that fully meets the limits.
 * @param {string} testKey
 * @returns {number|null} seconds; null for a test with no recording limit
 */
export function minSeconds(testKey) {
  const d = durationOf(testKey);
  return d ? d[0] : null;
}

/**
 * Where a recording of `seconds` stands against the limits.
 *   below_min  shorter than the minimum: analyse it, warn, cap the confidence at amber (C27)
 *   ok         within the limits
 *   near_max   within nearMaxWarningSec of the maximum: warn
 *   at_max     at or over the maximum: stop recording
 * @param {string} testKey
 * @param {number} seconds
 * @returns {"below_min"|"ok"|"near_max"|"at_max"}
 */
export function durationState(testKey, seconds) {
  const lo = minSeconds(testKey);
  const hi = /** @type {number} */ (maxSeconds(testKey)); // null only where lo is null too, and that throws below
  if (lo === null) throw new Error(`Unknown test "${testKey}"`);
  if (seconds >= hi) return "at_max";
  if (seconds >= hi - nearMaxWarningSec(testKey)) return "near_max";
  if (seconds < lo) return "below_min";
  return "ok";
}

/**
 * The size state of a clip, for display only.
 * @param {string} testKey
 * @param {number} bytes
 * @returns {"oversize"|"undersize"|"ok"}
 */
export function sizeState(testKey, bytes) {
  const r = videoMbOf(testKey);
  if (!r) throw new Error(`Unknown test "${testKey}"`);
  const mb = bytes / 1048576;
  if (mb > r[1] * (1 + SIZE_TOLERANCE)) return "oversize";
  if (mb < r[0] * (1 - SIZE_TOLERANCE)) return "undersize";
  return "ok";
}

/**
 * The limits the capture screen uses for a test, from the tables above, so the page keeps no copy of its own.
 * @param {string} testKey
 * @returns {{minSec: number, maxSec: number, minMB: number, maxMB: number} | null} null for a test with no
 *   camera recording (weight)
 */
export function captureLimits(testKey) {
  const d = durationOf(testKey);
  const v = videoMbOf(testKey);
  if (!d || !v) return null;
  return { minSec: d[0], maxSec: /** @type {number} */ (maxSeconds(testKey)), minMB: v[0], maxMB: v[1] };
}

/**
 * Bits per second the recorder is asked for, the same everywhere (the page keeps no copy). The endurance run is
 * fixed low: it is the longest clip.
 */
export const ENDURANCE_BPS = 700000;

export const MIN_BPS = 600000;

export const MAX_BPS = 2500000;

/**
 * The video bitrate for a test: 90 percent of its size limit spread over its longest recording, kept between
 * MIN_BPS and MAX_BPS. This is how an oversized clip is kept inside the limit (C27, C37): the recording is made
 * small, since a finished clip is not re-encoded.
 * @param {string} testKey
 * @returns {number} bits per second
 */
export function recordingBitrate(testKey) {
  const lim = captureLimits(testKey);
  if (!lim) throw new Error(`Unknown test "${testKey}"`);
  if (testKey === "endurance_run") return ENDURANCE_BPS;
  return Math.max(MIN_BPS, Math.min(MAX_BPS, Math.floor((lim.maxMB * 8e6 * 0.9) / Math.max(lim.maxSec, 1))));
}

/**
 * The most a recording can grow to at its bitrate, in megabytes (1048576 bytes), if it runs to its maximum length.
 * @param {string} testKey
 * @returns {number}
 */
export function worstCaseMB(testKey) {
  const lim = /** @type {NonNullable<ReturnType<typeof captureLimits>>} */ (captureLimits(testKey));
  return ((recordingBitrate(testKey) / 8) * lim.maxSec) / 1048576;
}

/**
 * A recording shorter than the minimum is still analysed (C27) but its confidence is capped at amber, with the
 * reason shown.
 * @param {string} testKey
 * @param {number} seconds recorded length
 * @param {"GREEN"|"AMBER"|"RED"} confidence what the analysis gave
 * @returns {{confidence: "GREEN"|"AMBER"|"RED", belowMin: boolean, minSec: number|null, seconds: number}}
 */
export function capForDuration(testKey, seconds, confidence) {
  const lo = minSeconds(testKey);
  const belowMin = lo !== null && seconds < lo;
  return { confidence: belowMin && confidence === "GREEN" ? "AMBER" : confidence, belowMin, minSec: lo, seconds };
}

/**
 * Apply the short-clip rule to an attempt result: a valid result from a clip under the minimum keeps its value
 * but is capped at amber, with the reason SHORT_CLIP in `reasons`. A result that is not valid, or a clip long
 * enough, comes back unchanged. Pure: returns a new object.
 * @template {{valid?: boolean, confidence?: string, reasons?: Array<import("../scoring/reasons.js").Reason>}} R
 * @param {R|null|undefined} result
 * @param {string} testKey
 * @param {number} seconds recorded length
 * @returns {R}
 */
export function applyShortClip(result, testKey, seconds) {
  if (!result || !result.valid) return /** @type {R} */ (result); // null or undefined comes back as it came
  const cap = capForDuration(testKey, seconds, /** @type {any} */ (result.confidence));
  if (!cap.belowMin) return result;
  return {
    ...withReasons(result, reason("SHORT_CLIP", { seconds: floorTo(seconds, 2), minSec: cap.minSec })),
    confidence: cap.confidence,
  };
}
