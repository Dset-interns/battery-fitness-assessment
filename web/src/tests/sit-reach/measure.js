// Sit and Reach (KHOJ Test 3): the geometry of each rule check and the scorer of one attempt. Pure: no page, no
// clock, no state.
//
// The rule of this module (STEP2 brief, common rule 2): a rule check that cannot be done is never passed silently.
// The result is capped at AMBER with a reason code of src/scoring/reasons.js; a clear violation is rejected with a
// reason; the number is never taken from another landmark without saying so. Every threshold is a named constant
// with its source. The numbers that come from the governing document (the 53 cm scale, the 23 cm heel line, the 2
// s hold, the 30 cm heel gap) are in src/protocol/sitReach.js; the ones below are our own ("invented, tune from
// validation", docs/TUNABLES.md, section "Sit and Reach") unless a comment names a handbook sentence.
import { median } from "../../shared/numeric.js";
import { SITREACH_HOLD_SPREAD_CM } from "./checks.js";

/**
 * One analysed frame, as evalSitReach in the page makes it. A reading that is `null` (or missing) could not be
 * read in that frame: a landmark was not seen. A check is only "verified" when enough frames of the hold carry
 * a reading.
 * @typedef {Object} SitReachFrame
 * @property {number} t ms
 * @property {number} reachCm fingertip past the toes, along the leg
 * @property {number} kneeDeg the smaller knee angle
 * @property {number} [trunkDeg]
 * @property {number} [handLegRatio]
 * @property {boolean} [kneeUp]
 * @property {number} [heelOffsetCm] toe past the heel, along the leg
 * @property {string} [tipSource] "mask": the fingertip was seen on the body outline; "estimated": worked out
 *   from the hand (src/tests/sit-reach/fingertip.js)
 * @property {string} [scaleMode]
 * @property {number|null} [handAsymmetryCm] the two wrists along the leg axis (null: not both seen)
 * @property {number|null} [fingertipOffsetCm] the two index fingertips along the leg axis (null: not both seen)
 * @property {number|null} [palmTiltRatio] thumb-to-little-finger height over hand length (null: not seen)
 * @property {number|null} [footElevationDeg] the foot above the floor line, 90 = toes straight up (null: heel
 *   or toe not seen)
 * @property {number|null} [heelGapCm] the two heels in the picture, in cm (null: the second heel is not seen)
 * @property {boolean} [otherKneeSeen] the knee of the far leg was seen
 * @property {boolean} [heelLineSeen] the heel and the toe landmarks were seen (the zero reference is not the
 *   ankle)
 */

// ---- Limits of the existing checks, moved unchanged from the old page (they were inline numbers). All invented:
// TUNABLES.md "Sit and Reach". ----
/** A frame counts as a reach when the fingertip is past this share of the hip-to-ankle line. */
export const SITREACH_REACH_MIN_LEG_RATIO = 0.68;

/** ... the trunk is bent to at most this many degrees. */
export const SITREACH_REACH_MAX_TRUNK_DEG = 78;

/** ... and the reach is at least this many cm past the toes. */
export const SITREACH_REACH_MIN_CM = -18.0;

/** Fewer reaching frames than this is "no reach". */
export const SITREACH_MIN_REACH_FRAMES = 5;

/**
 * The live loop (auto-stop) finds the hold with a spread this much looser than the scorer, because live values
 * are not smoothed.
 */
export const SITREACH_LIVE_HOLD_SPREAD_CM = SITREACH_HOLD_SPREAD_CM + 1.0;

/** Knees: the held window must stay at or above this angle (straight). */
export const SITREACH_KNEE_STRAIGHT_DEG = 165;

/** Knees: no reaching frame may go under this angle. */
export const SITREACH_KNEE_REACH_MIN_DEG = 162;

/** Knees: at most this share of the held window may be "knee up" or bent. */
export const SITREACH_KNEE_FOUL_SHARE = 0.15;

/**
 * Knees: at most this share of the reaching frames may be under SITREACH_KNEE_REACH_MIN_DEG. Sustained
 * evidence: a bend rejects only when it lasts for this share of the reach, never on one noisy frame (owner
 * decision 11 Dec, rule 2a: a straight leg read about 150 degrees once and the attempt was rejected). A dip
 * that does not last is amber SITREACH_KNEE_DIP. Invented, tune from the calibration day (docs/TUNABLES.md).
 */
export const SITREACH_KNEE_REACH_FOUL_SHARE = 0.15;

/** Hands: the two wrists may be at most this many cm apart along the leg (a one-arm reach is a foul). */
export const SITREACH_WRIST_MAX_CM = 5.0;

/** A check needs at least this many readings in the hold before it counts at all (the old two-hand check used 3). */
export const SITREACH_MIN_CHECK_FRAMES = 3;

/** A check is "verified" when at least this share of the frames of the hold carry a reading of it. */
export const SITREACH_MIN_CHECK_SHARE = 0.5;

/** Toes: the foot must stand at least this many degrees above the floor line to be read as "pointing upwards". */
export const TOES_UP_MIN_DEG = 55;

/**
 * Toes: a foot lower than this many degrees above the floor (flat or pointing down) is clearly not "toes
 * pointing upwards": rejected.
 */
export const TOES_NOT_UP_BELOW_DEG = 35;

/**
 * Heels: the gap seen in the picture may exceed the handbook's 30 cm by this share before it is rejected. A
 * side view can only under-read the gap, so this rejects only a clear case.
 */
export const HEEL_GAP_TOLERANCE_RATIO = 0.5;

/**
 * Fingertips: the two index fingertips may be at most this many cm apart along the leg ("fingertips aligned").
 * Same number as the old wrist rule.
 */
export const SITREACH_FINGERTIP_MAX_CM = 5.0;

/** Palms: a thumb-to-little-finger height of up to this share of the hand length reads as "palms downwards". */
export const PALM_TILT_OK_MAX = 0.15;

/**
 * Palms: from this share a hand on its edge would be rejected. Off (never reached) until validation numbers
 * exist: the thumb and little-finger points are noisy and a false reject costs the athlete an attempt (owner
 * decision 8 Dec, senior review m1). Above the OK limit the reading is amber, never red. A flat hand palm down
 * and palm up both read about 0 from the side, so palm up is not separable (docs/Known_Issues.md KI-013). Tune
 * from validation.
 */
export const PALM_TILT_REJECT_AT = Infinity;

/** Bounce: this many swings is "bouncing"; one hesitation is not. */
export const BOUNCE_MIN_CYCLES = 2;

/**
 * Sudden movement: forward speed over a window of SUDDEN_WINDOW_MS above this is a jerk. A slow reach of 27 cm
 * in 3 s is 9 cm/s.
 */
export const SUDDEN_MAX_SPEED_CM_S = 75;

/**
 * Bounce and jerk can only be told apart at this frame rate or above. For the older reading from the side only;
 * the reading from pictures measures no motion.
 */
/**
 * With more than this between two pictures (ms) the reach is smoothed over 3 of them, not 5, so that a bounce
 * is not smoothed away (virtual tests, 27 Dec 2026). Own design.
 */
export const SITREACH_SMOOTH_SLOW_MS = 45;

/** The fingertip must be seen (not estimated) in this share of the hold for green. Own design. */
export const SITREACH_TIP_MIN_SHARE = 0.5;

export const MOTION_MIN_FPS = 8;

/** @typedef {{x: number, y: number}} Pt */

/**
 * @typedef {Object} SitReachContext
 * @property {boolean} hasReference the scale was set from a tapped reference of known length (not assumed from
 *   the athlete's height)
 * @property {number} zeroMarkCm the tape mark the page says lies on the heel line (the handbook's 23)
 * @property {import("../../protocol/sitReach.js").SitReachRules} rules
 * @property {boolean} [setupConfirmed] the assessor confirmed the V position and the heel gap, which a side
 *   view cannot see
 */

/**
 * @typedef {{reject: {code: string, params?: Record<string, unknown>}}} SitReachRejected
 * @typedef {{value: number, confidence: "GREEN"|"AMBER", reasons: import("../../scoring/reasons.js").Reason[],
 *   method: import("../../scoring/reasons.js").Reason, audit: Array<import("../../scoring/reasons.js").Reason &
 *   {valid: boolean}>, proof?: import("../../scoring/confidenceMeter.js").Proof[]}} SitReachScored
 */

/** @param {unknown} x @returns {x is number} */
const num = x => typeof x === "number" && Number.isFinite(x);

/**
 * The readings of one check over the frames of the hold.
 * @param {SitReachFrame[]} frames the frames of the hold @param {(f: SitReachFrame) => number|null|undefined} get
 * @returns {{values: number[], share: number, enough: boolean, median: number|null}}
 */
export function readings(frames, get) {
  const values = frames.map(get).filter(num);
  const share = frames.length ? values.length / frames.length : 0;
  return {
    values,
    share,
    enough: values.length >= SITREACH_MIN_CHECK_FRAMES && share >= SITREACH_MIN_CHECK_SHARE,
    median: values.length ? median(values) : null,
  };
}
