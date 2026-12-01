// Confidence from the phone, not only from the measurement (Concept Note 8.2: the confidence includes the frame rate and the device tier
// and must signal reduced accuracy instead of silently giving a wrong result). A measurement that read cleanly is still capped at amber
// when the phone could not deliver the frame rate, or ran the pose model too slowly, for that test.
//
// All numbers here are own design values, set so that a result is never claimed more precise than the phone could make it, and to be
// tuned from the pilot and the device runs (docs/VALIDATION.md). Nothing here ever raises a confidence or rejects a result.
//
// Pure: no DOM, no clock.
import { median } from "../core/numeric.js";

/**
 * The frame rate the analysis really saw, from the frame times: 1000 divided by the median gap between frames. Not the camera's setting:
 * a phone that asks for 30 fps and processes 12 gives 12.
 * @param {Array<{t: number}>} frames in time order
 * @returns {number|null} frames per second, or null with fewer than 3 usable gaps
 */
export function effectiveFps(frames) {
  const gaps = [];
  for (let i = 1; i < frames.length; i++) { const d = frames[i].t - frames[i - 1].t; if (d > 0) gaps.push(d); }
  if (gaps.length < 3) return null;
  const m = median(gaps);
  return m > 0 ? 1000 / m : null;
}

/**
 * The lowest effective frame rate at which each test can be rated green.
 *  - timed runs and the ball (motion timing, a crossing or a landing placed to one frame): 25 fps, as the 30 m analyser already asks (40 ms a frame);
 *  - the jumps (a rise and a flight of about half a second read from the pose): 30 fps, so the apex is within a frame of true;
 *  - sit-ups (a rep takes seconds): 10 fps; the 800 m lap crossings: 15 fps; the still tests (height, sit and reach): 5 and 8 fps.
 */
export const MIN_FPS_FOR_GREEN = Object.freeze({
  height: 5, sit_and_reach: 8, vertical_jump: 30, broad_jump: 30, medicine_ball_throw: 25, sprint_30m: 25, shuttle_run: 25, sit_ups: 10, endurance_run: 15,
});

/** A camera that is nominally at the needed rate measures a little under it (29.9 for 30): this much below the need is still the need. The same one-fps tolerance as the video-quality rule (FULL_FPS_FROM 29). */
export const FPS_TOLERANCE = 1;

/** The tests whose reading needs the pose model to keep up with the camera; on a CPU-only phone they are capped at amber. */
const DYNAMIC_POSE_TESTS = Object.freeze(["vertical_jump", "broad_jump"]);

/**
 * The device tier from what the pose model actually ran on: the full model on the GPU is "high", the lite model on the GPU "mid", the lite
 * model on the CPU "low". Anything else is "unknown" and is not penalised (a missing fact is not evidence of a slow phone).
 * @param {{model?: string, delegate?: string}|null|undefined} d
 * @returns {"high"|"mid"|"low"|"unknown"}
 */
export function deviceTier(d) {
  if (!d) return "unknown";
  if (d.model === "full" && d.delegate === "GPU") return "high";
  if (d.model === "lite" && d.delegate === "GPU") return "mid";
  if (d.model === "lite" && d.delegate === "CPU") return "low";
  return "unknown";
}

/**
 * Apply the phone's limits to a result. A result that is not valid, or not green, is returned unchanged; a green one may be capped at amber,
 * with the reason in `method` and in the audit list. Pure: returns a new object when it changes anything.
 * @template {{valid?: boolean, confidence?: string, method?: string, audit?: Array<Object>}} R
 * @param {R|null|undefined} result
 * @param {{testKey: string, fps: number|null, tier: "high"|"mid"|"low"|"unknown"}} phone
 * @returns {R}
 */
export function applyPhoneLimits(result, { testKey, fps, tier }) {
  if (!result || !result.valid || result.confidence !== "GREEN") return /** @type {R} */ (result);      // null or undefined comes back as it came
  const need = /** @type {Readonly<Record<string, number|undefined>>} */ (MIN_FPS_FOR_GREEN)[testKey], reasons = [];
  if (fps !== null && need !== undefined && fps < need - FPS_TOLERANCE) reasons.push(`frame rate ${fps.toFixed(0)} fps is under the ${need} fps this test needs for a green result`);
  if (tier === "low" && DYNAMIC_POSE_TESTS.includes(testKey)) reasons.push("this phone ran the pose model on the CPU, which is too slow to follow a jump closely");
  if (!reasons.length) return result;
  const why = `Reduced accuracy: ${reasons.join("; ")}, so the result is capped at amber`;
  return { ...result, confidence: "AMBER", method: `${result.method} · ${why}`, audit: [...(result.audit || []), { label: "Phone limits", detail: why, valid: true }] };
}
