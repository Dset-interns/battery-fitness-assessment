// Sit-ups: every limit of the counting and of the rules.
import { finite } from "./counter.js";

/** @typedef {import("./counter.js").SitUpThresholds} SitUpThresholds */

/**
 * Knee angle (hip-knee-ankle) above which the set is flagged amber: KHOJ K-9.4 "the angle at the knees is less
 * than 90 degrees".
 */
export const KNEE_AMBER_DEG = 90;

/**
 * Flat on the back: torso at most this many degrees above the floor (start position, K-9.2). Starting value
 * from the STEP2 brief J-E; tune from validation (docs/development/TUNABLES.md).
 */
export const FLAT_TORSO_MAX_DEG = 20;

/**
 * Flat on the back: hip angle at least this (K-9.2; margin for pose noise). Own design from the first pilot;
 * tune from validation.
 */
export const FLAT_HIP_MIN_DEG = 104;

/**
 * Top of the curl: torso at least this many degrees (K-9.7: head and elbows forward, elbows to the knees). Own
 * design; tune from validation.
 */
export const TOP_TORSO_MIN_DEG = 46;

/** Top of the curl: hip angle at most this. Starting value from the STEP2 brief J-E; tune from validation. */
export const TOP_HIP_MAX_DEG = 75;

/**
 * A rep needs a curl of at least this many degrees from its lowest to its highest torso angle (K-9.7). Own
 * design; tune from validation. (With the starting values the gates above already ask for 26, so this is a
 * backstop.)
 */
export const MIN_CURL_RANGE_DEG = 24;

/**
 * The nearest elbow-to-knee distance, as a share of the thigh length, at which the elbows count as touching the
 * knees (K-9.7). Own design; tune from validation.
 */
export const ELBOW_KNEE_MAX_RATIO = 0.68;

/**
 * The 80th percentile of the wrist-to-ear distance in a rep, as a share of the torso length, above which the
 * hands are off the neck (2a, K-9.13). Starting value from the STEP2 brief J-E; tune from validation.
 */
export const WRIST_EAR_MAX_RATIO = 0.45;

/**
 * Which percentile of a rep's wrist-to-ear distances is used for 2a: the 80th, so a hand off the neck for a
 * fifth of the rep is seen (STEP2 brief J-E, not the median).
 */
export const WRIST_EAR_PERCENTILE = 0.8;

/**
 * 2b push-off, K-9.15 "without pushing off the floor with the elbow". The torso has risen this many degrees
 * above that rep's OWN flat angle (the median of its flat frames), not above a fixed angle. Owner decision of 8
 * Dec (STEP2 J-E2): the push-off is the elbow staying within ELBOW_FLAT_TOLERANCE_RATIO of the heel line after
 * the torso has risen this far. Starting value 15 degrees, our own choice: from a flat angle of 8 degrees it is
 * a torso of 23 degrees, where the shoulder is about 0.25 of the torso length (sin 23 minus sin 8) off the
 * floor, the same height as the elbow tolerance, so an elbow still at floor level then is carrying the weight;
 * and it is above the 3 to 4 degrees of pose noise on the torso angle. Tune from validation.
 */
export const PUSHOFF_TORSO_RISE_DEG = 15;

/**
 * The review's PUSHOFF_DROP_RATIO (0.35). Its meaning is TO BE CONFIRMED by the teammate who wrote it ("drop"
 * of what, as a share of what). Until then nothing reads it: it is defined here and listed in
 * docs/development/TUNABLES.md,
 * and is not in SITUP_THRESHOLDS. Do not use it as a torso rise (owner decision of 8 Dec).
 */
export const PUSHOFF_DROP_RATIO = 0.35;

/**
 * A push-off needs this many frames in a row with the elbow planted while the torso is risen (about 0.1 s at 30
 * fps; one noisy frame is not a push-off). Own design; tune from validation.
 */
export const PUSHOFF_MIN_FRAMES = 3;

/**
 * The elbow counts as "at floor level" when it is at most this share of the torso length above the floor line
 * (the heel or ankle line). Used for the 2b push-off (planted) and for 2c (K-9.14, back flat on the surface).
 * Starting value from the STEP2 brief J-E; tune from validation.
 */
export const ELBOW_FLAT_TOLERANCE_RATIO = 0.25;

/**
 * 2b "bring both elbows forward": at some point in the rise the elbow is at least this share of the torso
 * length ahead of the shoulder, toward the knees. Own design; tune from validation.
 */
export const ELBOW_FORWARD_MIN_RATIO = 0.1;

/**
 * How long after the back is flat the elbows may still be on their way down (ms) before "elbows not on the
 * floor" (2c) is said. The back counts as flat at 20 degrees, a moment before the elbows land, so a slow,
 * correct sit-up was called a foul (virtual tests, 27 Dec 2026: 10 to 15 lost per set). The next rise ends the
 * wait too. Own design; tune from validation.
 */
export const ELBOW_LAND_WAIT_MS = 700;

/**
 * A push-off is only said when the torso went on rising by this much (degrees) while the elbow stayed planted.
 * A number of frames alone meant 0.07 s at 30 pictures a second and 0.3 s at 10, so a slow rise was a foul on a
 * fast phone and not on a slow one. Own design; tune from validation.
 */
export const PUSHOFF_SPAN_DEG = 3;

/**
 * A planted elbow stays where it is; an elbow that leaves with the body rises with the shoulder. Up to this
 * share of the rise of the shoulder is planted. Own design; tune from validation.
 */
export const PUSHOFF_ELBOW_SHARE = 0.35;

/**
 * Lying flat needs the hip open too (FLAT_HIP_MIN_DEG), but not when the back is this flat (degrees): with the
 * heels pulled in close the hip never opens that far, and good sit-ups were lost. Own design.
 */
export const FLAT_TORSO_SURE_DEG = 12;

/** Nobody seen for this long (ms) in the set: sit-ups may be missing, amber. A sit-up takes 1 to 2 s. Own design. */
export const OUT_OF_VIEW_MS = 2500;

/**
 * How far back from the end of a rep (ms) the elbow height is read for 2c: the lowest reading in this window.
 * Own design; tune from validation.
 */
export const END_ELBOW_WINDOW_MS = 400;

/**
 * A rule check needs the landmark in at least this share of the frames it looks at (the wrist in the rep's
 * frames, the elbow in its moving frames, the heel in the frames before the first rise). Under it the check is
 * "could not be done": amber with a reason. 30% for the wrist is from the STEP2 brief J-E; the same share is
 * used for the elbow and the heel (not in the handbook). Tune from validation.
 */
export const MIN_LANDMARK_SHARE = 0.3;

/**
 * The buttocks must be read in at least this many frames of the first reps (the rear of the body outline is
 * read only while the athlete is curled up): fewer is "not found", amber. Own design; tune from validation.
 */
export const MIN_BUTTOCK_SAMPLES = 3;

/**
 * The heel-to-buttocks distance is read in the frames of the first GAP_REPS reps (the heel and the buttocks do
 * not move during a set). Own design; tune from validation.
 */
export const GAP_REPS = 3;

/**
 * Share of the frames after "go" that must have a usable pose; under it the set is amber (reps or fouls may
 * have been missed). Own design; tune from validation.
 */
export const MIN_USABLE_FRAME_SHARE = 0.7;

/**
 * KHOJ Test 9 "heels not more than 30cms (12 inches) from the buttocks" (K-9.3). Measured to the buttocks: the
 * rear of the body outline (see heelCheck and src/vision/bodyOutline.js).
 */
export const HEEL_BUTTOCK_MAX_CM = 30;

/**
 * Hip-to-ankle (thigh plus shin) as a share of standing height, for a scale from the athlete's measured height:
 * the value the broad jump already uses in the old page (Winter 2009, as cited there).
 */
export const LEG_SEGMENT_SHARE = 0.475;

/**
 * Smallest torso length in pixels used to scale the elbow checks, so a tiny or missing torso cannot make them
 * hair-triggers.
 */
export const MIN_TORSO_PX = 40;

/**
 * Every threshold of the counter, under its constant's name. A counter takes these from its state, so a
 * recorded trace can be scored again with other values (tools/validation/situp_replay.mjs); the live count and
 * the final score use the same ones.
 */
export const SITUP_THRESHOLDS = Object.freeze({
  FLAT_TORSO_MAX_DEG,
  FLAT_HIP_MIN_DEG,
  TOP_TORSO_MIN_DEG,
  TOP_HIP_MAX_DEG,
  MIN_CURL_RANGE_DEG,
  ELBOW_KNEE_MAX_RATIO,
  WRIST_EAR_MAX_RATIO,
  WRIST_EAR_PERCENTILE,
  PUSHOFF_TORSO_RISE_DEG,
  PUSHOFF_MIN_FRAMES,
  ELBOW_FLAT_TOLERANCE_RATIO,
  ELBOW_FORWARD_MIN_RATIO,
  END_ELBOW_WINDOW_MS,
  ELBOW_LAND_WAIT_MS,
  PUSHOFF_SPAN_DEG,
  PUSHOFF_ELBOW_SHARE,
  FLAT_TORSO_SURE_DEG,
  OUT_OF_VIEW_MS,
  MIN_LANDMARK_SHARE,
  MIN_BUTTOCK_SAMPLES,
  GAP_REPS,
  MIN_USABLE_FRAME_SHARE,
  HEEL_BUTTOCK_MAX_CM,
  KNEE_AMBER_DEG,
});

/**
 * The default thresholds with some replaced. An unknown name or a value that is not a finite number is an error
 * (fail closed: a typo must not leave a threshold unchanged).
 * @param {Record<string, number>} [overrides]
 * @returns {SitUpThresholds}
 */
export function resolveThresholds(overrides = {}) {
  const out = { ...SITUP_THRESHOLDS };
  for (const [k, v] of Object.entries(overrides)) {
    if (!(k in SITUP_THRESHOLDS)) throw new Error(`unknown sit-up threshold ${k}`);
    if (!finite(v)) throw new Error(`sit-up threshold ${k} must be a finite number`);
    /** @type {Record<string, number>} */ (out)[k] = v;
  }
  return out;
}
