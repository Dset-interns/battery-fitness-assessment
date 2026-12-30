// Vertical jump: every limit of the reading after the recording.
import { STANDING_REACH_MAX_BEFORE_JUMP_MS, STANDING_REACH_MAX_DRIFT_CM } from "./standingReach.js";

/** Both feet must be off the floor at least this long to count as a jump (handbook audit V4.6: 0.06 s). */
export const JA_MIN_AIR_MS = 60;

/**
 * The ankles must rise this far above the running floor (cm) to be in the air, or 2.6 % of the shoulder-to-foot
 * size, as the live scoring does.
 */
export const JA_LIFT_CM = 3.2;

/** The running floor is the 75th percentile of the ankle height over this window on each side (ms). */
export const JA_FLOOR_WINDOW_MS = 700;

/**
 * The standing reach is read from the fingertip heights in this long before take-off. Provisional (the live
 * scoring pairs a hold with a jump at most 6 s later).
 */
export const JA_REACH_LOOKBACK_MS = STANDING_REACH_MAX_BEFORE_JUMP_MS;

/**
 * Fingertip heights within this band (cm, total width) are the same height. Provisional: the live scoring's 3
 * cm drift limit.
 */
export const JA_REACH_BAND_CM = STANDING_REACH_MAX_DRIFT_CM;

/** At least this many frames in the busiest band, or there is no standing reach. Provisional. */
export const JA_REACH_MIN_FRAMES = 5;

/**
 * The heel raise is measured against the athlete's own flat stance when at least this many frames with the arm
 * down came before the arm went up. Provisional.
 */
export const JA_HEEL_BASE_MIN_FRAMES = 3;

/**
 * The busiest band must hold at least this share of the arm-up frames, or the standing reach is called unsure
 * (amber). Provisional.
 */
export const JA_REACH_SURE_SHARE = 0.5;

/**
 * The shake of the picture (p5 to p95 of its vertical shift) in the standing reach second and in the jump, up
 * to which nothing is said. Provisional: to be set from the still-person shake test.
 */
export const JA_SHAKE_OK_PX = 8;

/**
 * Up to this shake (with the alignment trusted on most of those frames) the jump is scored with the shake taken
 * out, amber (VJ_SHAKE_CORRECTED); above it the take is VJ_PHONE_MOVED. Provisional.
 */
export const JA_SHAKE_AMBER_PX = 60;

/**
 * The image alignment must have been trusted on at least this share of the frames of the standing reach and the
 * jump, or a shake over JA_SHAKE_OK_PX cannot be corrected. Provisional.
 */
export const JA_ALIGN_MIN_SHARE = 0.6;

/** Of the standing-reach frames, only those in this long before take-off count for the shake (ms). Provisional. */
export const JA_SHAKE_REACH_MS = 1500;

/** The jump window used for the shake: from this long before take-off to this long after landing (ms). */
export const JA_SHAKE_JUMP_PAD_MS = 150;

// ---- Was it a jump on the spot, with a stretched arm? The live reading always asked this; the reading of the
// saved clip, which replaces it, did not, so a step, a box and a bent arm came out green (virtual tests, 27 Dec
// 2026). Limits marked "live" are the ones of src/tests/vertical-jump/result.js; the others are our own design
// (docs/development/TUNABLES.md).
/**
 * Nobody stays in the air longer than this (ms, live: 0.75 s, a jump of about 70 cm by the ankles). Longer is a
 * box, a step or a phone that moved.
 */
export const JA_MAX_AIR_MS = 750;

/**
 * The feet must come back to the row they left (cm, live: 6). A box, or a big step toward or away from the
 * phone, changes it.
 */
export const JA_FLOOR_REJECT_CM = 6;

/**
 * From this change of the foot row (cm) the result is amber: a phone at 1 m height and 3.3 m away sees 2 cm
 * when the athlete comes about 7 cm nearer, and that adds about 2 to 3 cm.
 */
export const JA_FLOOR_AMBER_CM = 2;

/**
 * Sideways from the standing reach to the take-off, or from the take-off to the landing (cm, live: 30): over
 * it, a step or a run-up.
 */
export const JA_STEP_REJECT_CM = 30;

/** From this (half the limit) the result is amber. */
export const JA_STEP_AMBER_CM = 15;

/**
 * The elbow of the raised arm at the standing reach (degrees, live: 145): under it the arm is bent, the
 * standing reach is too low and the jump too high.
 */
export const JA_ARM_STRAIGHT_DEG = 145;

/** The elbow must be seen in this share of the frames of the standing reach (live: VJ_MIN_STANDING_SEEN_SHARE). */
export const JA_ELBOW_MIN_SHARE = 0.5;

/**
 * Where the athlete stands before the take-off is read from this long to this long before it (ms), so the push
 * off the toes is not in it; after the landing, over the same length.
 */
export const JA_STAND_FROM_MS = 900;

export const JA_STAND_TO_MS = 300;

/**
 * Shoulder to ankle as a share of the height (Winter 2009: 0.818 - 0.039), and how much bigger or smaller than
 * that the body may read with the sheet. Bigger says the athlete stood away from the wall with the sheet. Wide
 * on purpose (own design): bodies differ, and the joints the model gives are not exactly the anatomical ones,
 * so only a clear case is named (about 50 cm from the wall).
 */
export const JA_BODY_SHARE = 0.78;

export const JA_BODY_BIGGER_MAX = 0.05;

export const JA_BODY_SMALLER_MAX = 0.12;

/**
 * The raised arm (shoulder to fingertip) may be this much shorter at the standing reach than in the jump (cm);
 * more, and the standing reach was not fully stretched. Own design.
 */
export const JA_ARM_STRETCH_CM = 5;

/**
 * The phone may be tilted this far (degrees) for green: at 5 degrees the virtual tests read 1.3 cm wrong, at 10
 * degrees 2.7 cm (target 2 cm). Own design.
 */
export const JA_TILT_MAX_DEG = 6;

/**
 * A landing nearer to or further from the phone is not the feet on another level (a box) when the feet's row
 * and the body's size say the same distance, within this share. A 10 cm box differs by about 0.08; a landing 16
 * cm nearer, from a real recording (27 Dec 2026), by about 0.01. Own design. Only then the drift is judged in
 * cm on the floor, with the same limits as sideways (JA_STEP_*), and taken out of the height.
 */
export const JA_DEPTH_AGREE = 0.04;

/**
 * The body's size after the landing is read as its upright size over this long (ms), because it is still bent
 * just after it.
 */
export const JA_UPRIGHT_MS = 1500;
