// Capture limits, from the Concept Note v3.0 (Jul 2026), section 6.3.1, plus the rulings that override parts of it.
// They apply under both profiles: KHOJ gives no capture limits.
//
// What happens outside the limits is decided by rulings C27 and C37, not by the Concept Note's "reject":
//   - below the minimum duration: do NOT reject. Warn clearly, still analyse, and cap the confidence at amber with the reason.
//   - over the maximum: warn near the limit and auto-stop at it.
//   - oversized: compress. Size never rejects a clip (C37).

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

// Ruling C38: the endurance run hard-stops at 17 minutes and the video is cut off after that. The Concept Note says 15 minutes
// (900 s). The ruling is specific to the endurance run, so 1020 s is used there. Recorded in Known_Issues.md.
export const ENDURANCE_HARD_STOP_SEC = 1020;
export const ENDURANCE_CONCEPT_NOTE_MAX_SEC = 900;

/** [minimum, maximum] megabytes per video, Concept Note 6.3.1, with 50 percent tolerance. Advisory: size never rejects a clip (C37). */
export const VIDEO_MB = Object.freeze({
  height: Object.freeze([2, 15]), sit_and_reach: Object.freeze([2, 15]), vertical_jump: Object.freeze([3, 15]),
  broad_jump: Object.freeze([3, 15]), medicine_ball_throw: Object.freeze([3, 15]), sprint_30m: Object.freeze([2, 25]),
  shuttle_run: Object.freeze([3, 30]), sit_ups: Object.freeze([5, 30]), endurance_run: Object.freeze([20, 200]),
});
export const SIZE_TOLERANCE = 0.5;

/** The weight photo, in bytes: 100 KB to 1 MB (Concept Note 6.3.1). */
export const WEIGHT_PHOTO_BYTES = Object.freeze([100 * 1024, 1024 * 1024]);

/** Warn this many seconds before the maximum. */
export const NEAR_MAX_WARNING_SEC = 5;

/** The longest a recording of this test may run: the Concept Note maximum, except the endurance run (C38). */
export function maxSeconds(testKey) {
  if (testKey === "endurance_run") return ENDURANCE_HARD_STOP_SEC;
  const d = DURATION_SEC[testKey];
  return d ? d[1] : null;
}

/** The shortest recording that fully meets the limits. */
export function minSeconds(testKey) {
  const d = DURATION_SEC[testKey];
  return d ? d[0] : null;
}

/**
 * Where a recording of `seconds` stands against the limits.
 *   below_min  shorter than the minimum: analyse it, warn, cap the confidence at amber (C27)
 *   ok         within the limits
 *   near_max   within NEAR_MAX_WARNING_SEC of the maximum: warn
 *   at_max     at or over the maximum: stop recording
 */
export function durationState(testKey, seconds) {
  const lo = minSeconds(testKey), hi = maxSeconds(testKey);
  if (lo === null) throw new Error(`Unknown test "${testKey}"`);
  if (seconds >= hi) return "at_max";
  if (seconds >= hi - NEAR_MAX_WARNING_SEC) return "near_max";
  if (seconds < lo) return "below_min";
  return "ok";
}

/** The size state of a clip, for display only. */
export function sizeState(testKey, bytes) {
  const r = VIDEO_MB[testKey];
  if (!r) throw new Error(`Unknown test "${testKey}"`);
  const mb = bytes / 1048576;
  if (mb > r[1] * (1 + SIZE_TOLERANCE)) return "oversize";
  if (mb < r[0] * (1 - SIZE_TOLERANCE)) return "undersize";
  return "ok";
}
