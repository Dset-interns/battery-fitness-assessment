// The confidence meter: how much of a result was really checked, in points from 0 to 100, and what that makes it:
// green, amber or not saved.
//
// Why: a result used to be green when nothing spoke against it, so a check that was never done looked the same as
// one that passed (virtual tests of 27 Dec 2026). Here green has to be earned. The same six rows for every camera
// test: the ruler, the athlete seen, the phone, the rules, a second way of measuring, one unbroken recording. A
// row gets its points only for what was checked:
// - a reason stored with the result (core/reasons.js) takes a share of the points of its row (COST);
// - a scorer hands over `proof`: how much of a limit was used (0 none, 1 right at the limit). Up to half the limit
// costs nothing, at the limit half the row;
// - a row a test NEEDS that has no proof gets no points and the reason CHECK_NOT_DONE: not checked is never
// "passed". Green: nothing speaks against it and at least METER_GREEN_MIN points. Under METER_AMBER_MIN points
// nothing is saved (technical: no attempt is used). The meter never makes a result better than the scorer did.
//
// The points say how much was checked. They are NOT the chance that the result is right and not an accuracy:
// nobody has measured that yet. Every number is our own design (docs/TUNABLES.md, "Confidence meter"), to be tuned
// on real recordings with a tape and a stopwatch.
//
// Pure: no DOM, no clock.
import { reason } from "./reasons.js";

/** Green needs at least this many points. Own design. */
export const METER_GREEN_MIN = 85;

/** Under this many points the result is not saved. Own design. */
export const METER_AMBER_MIN = 50;

/**
 * Up to this share of a limit a proof costs nothing; from there to the limit it slides down to PROOF_AT_LIMIT.
 * Own design.
 */
export const PROOF_FREE = 0.5;

export const PROOF_AT_LIMIT = 0.5;

/** @typedef {"scale"|"seen"|"phone"|"rules"|"second"|"take"} RowId */
/**
 * @typedef {{row: RowId, used: number, why?: import("./reasons.js").Reason}} Proof used: the share of a limit
 *   that was used; 0 is best, 1 is right at the limit; why: what happened and what to do next time, said when it
 *   costs points
 */
/**
 * @typedef {{id: RowId, got: number, of: number, codes: string[], near?: import("./reasons.js").Reason}}
 *   MeterRow codes: the stored reasons that took points; near: no reason, but this came close to its limit
 */
/**
 * @typedef {{v: 1, score: number, rows: MeterRow[], value?: number}} Meter value: what was read when the result
 *   was not saved for lack of points
 */

/** @type {ReadonlyArray<RowId>} */
export const ROWS = Object.freeze(/** @type {RowId[]} */ (["scale", "seen", "phone", "rules", "second", "take"]));

/**
 * The points of each row, per test (each line adds up to 100). What can spoil a test most weighs most in it.
 * Own design.
 */
/** @type {Readonly<Record<string, Readonly<Record<RowId, number>>>>} */
export const POINTS = Object.freeze({
  height: { scale: 25, seen: 20, phone: 20, rules: 10, second: 20, take: 5 },
  sit_and_reach: { scale: 20, seen: 25, phone: 10, rules: 20, second: 20, take: 5 },
  vertical_jump: { scale: 20, seen: 15, phone: 10, rules: 25, second: 25, take: 5 },
  broad_jump: { scale: 25, seen: 15, phone: 10, rules: 25, second: 20, take: 5 },
  medicine_ball_throw: { scale: 20, seen: 20, phone: 10, rules: 10, second: 35, take: 5 },
  sprint_30m: { scale: 10, seen: 30, phone: 20, rules: 10, second: 25, take: 5 },
  shuttle_run: { scale: 10, seen: 25, phone: 15, rules: 20, second: 25, take: 5 },
  sit_ups: { scale: 5, seen: 25, phone: 10, rules: 35, second: 20, take: 5 },
  endurance_run: { scale: 10, seen: 25, phone: 15, rules: 10, second: 35, take: 5 },
});

/** The rows that must have a proof, per test. */
/** @type {Readonly<Record<string, ReadonlyArray<RowId>>>} */
export const NEEDS = Object.freeze({
  height: ["phone", "second"],
  sit_and_reach: ["seen", "second"],
  vertical_jump: ["rules", "second"],
  broad_jump: ["second"],
  medicine_ball_throw: ["second"],
  sprint_30m: ["seen", "second"],
  shuttle_run: ["second"],
  sit_ups: ["seen", "second"],
  endurance_run: ["second"],
});

/**
 * What each reason takes: its row, and the share of the points of that row. A reason that is not listed takes
 * all points of the rules row (fail closed); a test keeps the list complete.
 */
/** @type {Readonly<Record<string, readonly [RowId, number]>>} */
export const COST = Object.freeze({
  NO_TAPE_REFERENCE: ["scale", 0.6],
  NO_TAPE_REFERENCE_AGE: ["scale", 1],
  HEIGHT_NO_REFERENCE: ["scale", 1],
  HEIGHT_SCALE_FROM_ATHLETE: ["scale", 1],
  SITREACH_NO_REFERENCE: ["scale", 1],
  SITREACH_ZERO_MARK_CHANGED: ["scale", 0.5],
  SITREACH_HEEL_LINE_UNVERIFIED: ["scale", 1],
  TAKEOFF_LINE_NOT_SET: ["scale", 1],
  TAKEOFF_LINE_UNVERIFIED: ["scale", 1],
  BJ_SCALE_HEIGHT_MISSING: ["scale", 0.5],
  BJ_SCALE_HEIGHT_AMBER: ["scale", 0.3],
  BJ_GROUND_DISAGREE: ["scale", 0.7],
  BJ_SCALE_BODY_DISAGREE: ["second", 1],
  VJ_SCALE_BODY_DISAGREE: ["scale", 1],
  VJ_SIZE_UNSURE: ["scale", 0.7],
  BALL_BEYOND_MARKER: ["scale", 0.6],
  BALL_GRAVITY_DIFFERS: ["second", 1],
  BALL_PATH_UNSURE: ["second", 0.7],
  BALL_TOUCH_FROM_FLOOR: ["seen", 0.7],
  BALL_GROUND_UNEVEN: ["phone", 1],
  BALL_HEELS_UNSURE: ["seen", 0.7],
  BALL_RELEASE_NOT_SEEN: ["rules", 0.6], // the throw from the recording, 28 Dec 2026
  BALL_FACED_THROW: ["rules", 1],
  BALL_ONE_HAND: ["rules", 0.8],
  BALL_LOW_RELEASE: ["rules", 0.8],
  BALL_STEPPED: ["rules", 0.8],
  HEIGHT_VERTEX_ESTIMATED: ["seen", 1],
  HEIGHT_EYES_NOT_SEEN: ["seen", 0.6],
  HEIGHT_HEAD_ROLL_UNVERIFIED: ["seen", 0.6],
  SITREACH_TIP_ESTIMATED: ["seen", 1],
  SITREACH_KNEE_UNVERIFIED: ["rules", 0.4],
  SITREACH_HANDS_UNVERIFIED: ["rules", 0.4],
  BJ_TOE_NOT_SEEN: ["seen", 0.7],
  BJ_HEEL_NOT_SEEN: ["seen", 0.7],
  VJ_STANDING_REACH_UNSURE: ["seen", 1],
  SHORT_CLIP: ["seen", 0.3],
  FINISH_FROM_MOTION_CENTRE: ["second", 0.6],
  START_SIGNAL_WEAK: ["seen", 0.6],
  TRACKING_GAPS: ["seen", 0.6],
  BALL_SPARSE_TRACKING: ["seen", 0.8],
  SITUP_FRAMES_MISSING: ["seen", 1],
  SITUP_OUT_OF_VIEW: ["seen", 1],
  FRAME_RATE_LOW: ["phone", 0.7],
  POSE_ON_CPU: ["phone", 0.7],
  VIDEO_BELOW_REQUIRED: ["phone", 0.5],
  HAND_HELD: ["phone", 1],
  FRAME_TIME_HIGH: ["phone", 0.7],
  VJ_SHAKE_CORRECTED: ["phone", 0.7],
  BJ_PHONE_LOW: ["phone", 0.7],
  BJ_PHONE_MOVED: ["phone", 1],
  BJ_LEAN_WRONG: ["phone", 1],
  BJ_PICTURES_DIFFER: ["second", 0.7],
  BJ_LINE1_FAR: ["second", 1],
  BJ_LINE2_FAR: ["second", 1],
  BJ_FELL_BACK: ["rules", 0.8],
  BJ_CAMERA_TILTED: ["phone", 1],
  BJ_CAMERA_ROLLED: ["phone", 1],
  BJ_CAMERA_NOT_SQUARE: ["phone", 1],
  TIMING_PICTURE_FROZE: ["phone", 1],
  PHONE_TILT_UNKNOWN: ["phone", 1],
  PHONE_LEANS: ["phone", 1],
  HEIGHT_CLIP_NOT_READ: ["second", 1],
  HEIGHT_SHEET_NOT_SEEN: ["scale", 0.8],
  HEIGHT_SHEET_VARIES: ["scale", 0.7],
  HEIGHT_GROUND_UNSURE: ["seen", 0.6],
  HEIGHT_REREAD_DIFFERS: ["second", 0.7],
  HEIGHT_PHONE_TURNED_LITTLE: ["phone", 0.5],
  HEIGHT_TURN_UNKNOWN: ["phone", 0.5],
  HEIGHT_NEAR_EDGE: ["phone", 0.3],
  HEIGHT_HEAD_ROLL: ["rules", 0.7],
  HEIGHT_POSTURE_UNVERIFIED: ["rules", 1],
  NOT_SIDE_ON: ["rules", 0.5],
  KNEE_OVER: ["rules", 0.4],
  SITREACH_PALMS_UNVERIFIED: ["rules", 0.2],
  SITREACH_TOES_UNVERIFIED: ["rules", 0.3],
  SITREACH_KNEE_DIP: ["rules", 0.5],
  SITREACH_V_HEEL_GAP_UNVERIFIED: ["rules", 0.3],
  SITREACH_MOTION_UNVERIFIED: ["rules", 0.5],
  SITREACH_PICTURES_DIFFER: ["second", 1],
  SITREACH_FEET_MOVED: ["second", 0.7],
  SITREACH_HANDS_UNEVEN: ["rules", 0.4],
  SITREACH_HEELS_WIDE: ["rules", 0.3],
  SITREACH_NOT_WATCHED: ["rules", 0.5],
  SITREACH_ABOVE_TAPE_END: ["second", 0.5],
  SITREACH_BELOW_TAPE_START: ["second", 0.5],
  BJ_TOE_NEAR_LINE: ["rules", 0.3],
  BJ_TOE_OVER_UNSURE: ["rules", 0.6],
  BJ_FAR_TOE_OVER_LINE: ["rules", 0.3],
  BJ_STEPBACK_UNSURE: ["rules", 0.6],
  BJ_WALKUP_UNSURE: ["rules", 0.6],
  BJ_LANDING_SPREAD_UNSURE: ["rules", 0.6],
  BJ_FEET_APART_UNSURE: ["rules", 0.6],
  VJ_HEELS_NOT_SEEN: ["rules", 0.4],
  VJ_ARM_NOT_VERIFIED: ["rules", 0.5],
  VJ_NO_DIP_SEEN: ["rules", 0.2],
  VJ_SIZE_CHANGED_UNSURE: ["rules", 0.7],
  VJ_MOVED_UNSURE: ["rules", 0.8],
  VJ_ARM_LENGTH: ["rules", 0.8],
  VJ_SHAKE_UNKNOWN: ["phone", 1],
  VJ_CLIP_NOT_READ: ["seen", 1],
  SHUTTLE_LINES_UNVERIFIED: ["rules", 0.5],
  SITUP_2A_UNVERIFIED: ["rules", 0.3],
  SITUP_2B_UNVERIFIED: ["rules", 0.3],
  SITUP_2C_UNVERIFIED: ["rules", 0.3],
  SITUP_INCOMPLETE_UNVERIFIED: ["rules", 0.3],
  SITUP_HANDS_UNSURE: ["rules", 0.3],
  SITUP_PUSH_UNSURE: ["rules", 0.3],
  SITUP_REACH_UNSURE: ["rules", 0.3],
  SITUP_BACK_UNSURE: ["rules", 0.3],
  SITUP_ELBOWS_UNSURE: ["rules", 0.3],
  SITUP_HEEL_GAP: ["rules", 0.2],
  SITUP_HEEL_GAP_UNVERIFIED: ["rules", 0.2],
  CROSS_CHECK_DISAGREE: ["second", 1],
  SITUP_COUNT_DIFFERS: ["second", 1],
  SITUP_COUNT_NOT_READ: ["second", 1],
  SITUP_CLIP_NOT_READ: ["second", 1],
  VJ_AIR_DISAGREE: ["second", 1],
  TRAVEL_DISAGREE: ["second", 1],
  HEIGHT_VERTEX_DISAGREE: ["second", 0.7],
  HEIGHT_SPREAD: ["second", 0.7],
  LAPS_UNEVEN: ["second", 1],
  RUN_IDENTITY_UNVERIFIED: ["second", 0.6],
  BALL_BESIDE_TAPE: ["second", 1],
  TAKE_APP_IN_BACKGROUND: ["take", 1],
  TAKE_CAMERA_INTERRUPTED: ["take", 1],
  TAKE_RECORDER_PAUSED: ["take", 1],
  TAKE_CAMERA_LOST: ["take", 1],
  TAKE_RECORDER_FAILED: ["take", 1],
  CAMERA_SOURCE_SUSPECT: ["take", 1],
});

/** Reasons that are the meter's own words, or belong to typed, old or set-aside results: they take no points. */
export const NOT_COSTED = Object.freeze([
  "CONFIDENCE_SCORE",
  "CHECK_NOT_DONE",
  "VJ_NEAR_FEET_MORE",
  "VJ_NEAR_HAND_MORE",
  "VJ_NEAR_ARM",
  "VJ_NEAR_SPOT",
  "VJ_AIR_MORE",
  "VJ_AIR_LESS",
  "VJ_AIR_NOT_READ",
  "BJ_LINE1_NEAR",
  "BJ_LINE2_NEAR",
  "BALL_GRAVITY_NEAR",
  "MANUAL_OVERRIDE",
  "LEGACY_TEXT",
  "ATTEMPT_RETAKEN",
  "ATTEMPT_SUPERSEDED",
  "ATTEMPT_EARLIER",
  "ATTEMPT_NOT_COUNTED",
  "ATTEMPTS_LEGACY_RECOUNT",
]);

/** The words of a row in a sentence (CHECK_NOT_DONE). */
/** @type {Readonly<Record<RowId, string>>} */
const ROW_PART = Object.freeze({
  scale: "CHECK_SCALE",
  seen: "CHECK_SEEN",
  phone: "CHECK_PHONE",
  rules: "CHECK_RULES",
  second: "CHECK_SECOND",
  take: "CHECK_TAKE",
});

/**
 * The share of a row's points a proof leaves.
 * @param {number} used @returns {number} 1 up to half the limit, PROOF_AT_LIMIT at the limit and beyond it; 0
 *   when it is not a number
 */
export function proofShare(used) {
  if (!Number.isFinite(used)) return 0;
  const over = Math.min(1, Math.max(0, (Math.abs(used) - PROOF_FREE) / (1 - PROOF_FREE)));
  return 1 - over * (1 - PROOF_AT_LIMIT);
}

/**
 * The rows and the points of one result.
 * @param {string} testKey
 * @param {{reasons?: Array<{code: string}>, proof?: Proof[]}} result
 * @returns {{score: number, rows: MeterRow[], missing: RowId[]}|null} missing: the rows this test needs a proof
 *   for and has none; null for a test the camera does not measure
 */
export function readMeter(testKey, result) {
  const points = POINTS[testKey];
  if (!points) return null;
  const proof = result.proof || [];
  const codes = [...new Set((result.reasons || []).map(r => r.code))].filter(c => !NOT_COSTED.includes(c));
  /** @type {RowId[]} */ const missing = [];
  const rows = ROWS.map(id => {
    const mine = codes.filter(c => (COST[c] || ["rules", 1])[0] === id);
    const proofs = proof.filter(p => p.row === id);
    let share = proofs.length ? Math.min(...proofs.map(p => proofShare(p.used))) : 1;
    if (!proofs.length && NEEDS[testKey].includes(id)) {
      share = 0;
      missing.push(id);
    }
    for (const c of mine) share *= 1 - (COST[c] || ["rules", 1])[1];
    const got = Math.round(points[id] * share);
    const most =
      got < points[id] && !mine.length && proofs.length
        ? proofs.reduce((a, b) => (proofShare(b.used) < proofShare(a.used) ? b : a))
        : null;
    return { id, got, of: points[id], codes: mine, ...(most && most.why ? { near: most.why } : {}) };
  });
  return { score: rows.reduce((s, r) => s + r.got, 0), rows, missing };
}

/**
 * Judge a finished result by its points. Called once, after every other check has had its say.
 * @template {{valid?: boolean, value?: number|null, confidence?: string, reasons?:
 *   Array<import("./reasons.js").Reason>, proof?: Proof[], [k: string]: any}} R
 * @param {R|null|undefined} result
 * @param {string} testKey
 * @returns {R} a new object with `meter`; an attempt that was already refused, and a test without a meter, come
 *   back as they were
 */
export function applyMeter(result, testKey) {
  if (!result || !result.valid) return /** @type {R} */ (result);
  const m = readMeter(testKey, result);
  if (!m) return result;
  const rest = { ...result };
  delete rest.proof; // the points are kept, not what they were made from
  const reasons = [...(result.reasons || []), ...m.missing.map(id => reason("CHECK_NOT_DONE", { what: ROW_PART[id] }))];
  /** @type {Meter} */ const meter = { v: 1, score: m.score, rows: m.rows };
  if (m.score < METER_AMBER_MIN) {
    const why = reason("CONFIDENCE_LOW", { score: m.score, minScore: METER_AMBER_MIN });
    return /** @type {any} */ ({
      ...rest,
      valid: false,
      value: null,
      confidence: "RED",
      rejectKind: "nothing",
      reasons: [why, ...reasons],
      method: null,
      meter: { ...meter, value: result.value },
    });
  }
  if (result.confidence !== "GREEN") return /** @type {any} */ ({ ...rest, reasons, meter });
  if (m.score >= METER_GREEN_MIN && !m.missing.length) return /** @type {any} */ ({ ...rest, meter });
  // What cost the points comes first, in words, the biggest loss on top; the points alone tell an instructor
  // nothing (user, 28 Dec 2026)
  if (m.score < METER_GREEN_MIN)
    for (const r of m.rows.filter(x => x.near).sort((a, b) => b.of - b.got - (a.of - a.got)))
      reasons.push(/** @type {import("./reasons.js").Reason} */ (r.near));
  if (!reasons.length || m.score < METER_GREEN_MIN)
    reasons.push(reason("CONFIDENCE_SCORE", { score: m.score, minScore: METER_GREEN_MIN }));
  return /** @type {any} */ ({ ...rest, confidence: "AMBER", reasons, meter });
}
