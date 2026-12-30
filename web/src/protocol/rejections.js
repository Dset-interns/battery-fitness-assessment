// Which rejections use up an attempt. A protocol rule, so it lives here and nowhere else. Pure data and two small
// functions.
//
// Owner decision of 8 Dec 2026 (job attempts, round 2), on KHOJ Test 9 ("Only one trial shall be allowed unless
// the tester believes the athlete has not had a fair opportunity to perform") and ruling C23:
// - a TECHNICAL rejection (phone moved, athlete not in frame, too dark or bright, lines not set, recording
// interrupted, model failure) does NOT use
// an attempt: the athlete had no fair opportunity, so the next recording is the same attempt again;
// - an ATHLETE FOUL (knees bent, stepped back, run-up, no hold, ...) DOES. The class is decided HERE, by the
// reason code, never by the assessor. (The assessor's own "retake: not a fair opportunity", ruling C23, is a
// separate act: src/protocol/retake.js.)
//
// A rejecting code (kind "reject" in core/reasons.js) that is not in this table is a code nobody has classified:
// it USES an attempt (fail closed: an unclassified rejection must not give an athlete unlimited tries), and
// tests/rules/protocol/rejections.test.js fails until the code is added here. The same happens for a rejection with no
// reason code, and for an old record whose reason could not be read (LEGACY_TEXT).

/** @typedef {"technical"|"athlete_foul"} RejectionClass */

/**
 * The class of a code in neither list: it uses an attempt (fail closed). Owner decision pending:
 * docs/history/reviews/attempts/01-developer.md.
 */
export const UNKNOWN_REJECTION_CLASS = /** @type {RejectionClass} */ ("athlete_foul");

/** @type {Record<string, RejectionClass>} */
const TABLE = {
  // ---- Athlete fouls: the athlete broke a rule of the handbook. These are the codes marked `foul` in
  // core/reasons.js (a test keeps the two in step). ----
  SITREACH_HOLD_NOT_HELD: "athlete_foul", // Test 3: hold the farthest reach steady for 2 s
  SITREACH_KNEES: "athlete_foul", // Test 3: knees flat
  SITREACH_UNEVEN_REACH: "athlete_foul", // Test 3: hands one over the other or side by side
  SITREACH_FINGERTIPS_NOT_ALIGNED: "athlete_foul", // Test 3 step 4: fingertips aligned
  SITREACH_PALMS_NOT_DOWN: "athlete_foul", // Test 3 step 4: palms down (not raised while palms are amber-only, KI-013)
  SITREACH_TOES_NOT_UP: "athlete_foul", // Test 3 step 3: toes pointing upwards
  SITREACH_HEELS_TOO_WIDE: "athlete_foul", // Test 3 step 1: heels about 30 cm apart
  SITREACH_BOUNCING: "athlete_foul", // Test 3 step 6: no bouncing
  SITREACH_JERKY: "athlete_foul", // Test 3 step 6: no sudden forward movement
  VJ_RUNUP: "athlete_foul", // Test 4: from the spot, no approach steps
  BJ_WALKUP: "athlete_foul", // Test 5: from behind the line, no run-up
  BJ_TWO_FOOT: "athlete_foul", // Test 5: two-foot take-off and landing
  BJ_STEPPED_BACK: "athlete_foul", // Test 5: no falling or stepping backward
  // Test 5: the lead toe over the take-off line by more than 3 cm (invented tolerance, TUNABLES)
  BJ_TOE_OVER_LINE: "athlete_foul",
  SITUP_NEVER_FLAT: "athlete_foul", // Test 9, rule 2c
  SITUP_ALL_FOULED: "athlete_foul",
  SITUP_ALL_INCOMPLETE: "athlete_foul", // Test 9, rule 2: every sit-up broke a rule

  // ---- Technical: the phone, the camera set-up, the lines, the lighting, the recording, the model. No attempt is
  // used. ----
  // not the code of an attempt: the cell's own mark that every attempt was set aside. Listed only so that every
  // rejecting code of the catalogue is in the table
  RETAKE_PENDING: "technical",
  // framing and the athlete's place in the picture (athlete not in frame, others in frame)
  TOO_CLOSE: "technical",
  TOO_FAR: "technical",
  POSTURE_NOT_DETECTED: "technical",
  GATE_STEP_INTO_VIEW_MARK: "technical",
  GATE_STEP_INTO_VIEW_BODY: "technical",
  GATE_HEAD_CUT_OFF: "technical",
  GATE_FEET_BLOCKED: "technical",
  GATE_FEET_CUT_OFF: "technical",
  GATE_HANDS_NOT_VISIBLE: "technical",
  GATE_FULL_BODY: "technical",
  GATE_FULL_BODY_SIDE: "technical",
  GATE_NO_PERSON: "technical",
  GATE_NO_PERSON_NOTE: "technical",
  GATE_MULTIPLE_PEOPLE: "technical",
  GATE_SITREACH_SIDE_PROFILE: "technical",
  GATE_SITUP_SIDE_PROFILE: "technical",
  GATE_TURN_SIDEWAYS: "technical",
  GATE_FACE_CAMERA: "technical",
  // the wall reference, the marker, the phone moved (my reading, to be confirmed: a posture or stance gate stops
  // the measurement before an attempt exists, so it is technical too)
  GATE_A4_MARKER: "technical",
  GATE_WALL_MARK_MOVED_PHOTO: "technical",
  GATE_WALL_MARK_MOVED: "technical",
  GATE_PHONE_MOVED_MARK: "technical",
  GATE_MARK_NOT_CONFIRMED: "technical",
  GATE_HEIGHT_OUT_OF_RANGE: "technical",
  PHONE_NOT_STEADY: "technical",
  VJ_PHONE_MOVED: "technical",
  // Test 4: a gross heel raise at the standing reach (owner decision 9 Dec: technical, no attempt used)
  VJ_HEELS_RAISED: "technical",
  SCENE_CHANGED: "technical", // the phone or the lighting changed
  GATE_NOT_UPRIGHT: "technical",
  GATE_HOLD_STILL: "technical",
  GATE_STAND_AT_MARK: "technical",
  GATE_LEANING: "technical",
  GATE_LOOK_AHEAD: "technical",
  GATE_NOT_SEATED: "technical",
  GATE_LYING_FLAT: "technical",
  GATE_BJ_NOT_UPRIGHT: "technical",
  GATE_SITUP_STANDING: "technical",
  HEIGHT_UNSTEADY: "technical",
  HEIGHT_NO_READING: "technical",
  HEIGHT_SHEET_WRONG: "technical",
  HEIGHT_REREAD_MISMATCH: "technical",
  HEIGHT_PHONE_TURNED: "technical", // no cm reading in any usable frame (reject audit, 11 Dec): never a valid NaN
  // lines not set, recording too short or without usable frames, age missing
  LINES_NOT_SET_SPRINT: "technical",
  LINES_NOT_SET_SHUTTLE: "technical",
  LINES_NOT_SET_BALL: "technical",
  LINES_NOT_SET_RUN: "technical",
  RECORDING_TOO_SHORT_SPRINT: "technical",
  RECORDING_TOO_SHORT_SHUTTLE: "technical",
  RECORDING_TOO_SHORT_BALL: "technical",
  RECORDING_TOO_SHORT_RUN: "technical",
  SITUP_NO_FRAMES: "technical",
  SITUP_NOT_READY: "technical",
  SITUP_NONE_SEEN: "technical",
  SITUP_AGE_NEEDED: "technical",
  // The app could not read the attempt, or nothing measurable happened: it cannot tell the athlete's
  // non-performance from a tracking failure, so it does not take an attempt from the athlete. Owner decision
  // pending (docs/history/reviews/attempts/01-developer.md): the alternative is "athlete_foul".
  NO_START: "technical",
  NO_FINISH: "technical",
  SHUTTLE_TURNS: "technical",
  RUN_LAPS_SEEN: "technical",
  TIME_NOT_REALISTIC: "technical",
  TIME_NOT_REALISTIC_RUN: "technical",
  BALL_NOT_SEEN: "technical",
  BALL_NO_LANDING: "technical",
  BALL_DISTANCE_NOT_REALISTIC: "technical",
  VJ_NO_TAKEOFF: "technical",
  VJ_TIP_NOT_VISIBLE: "technical",
  VJ_REACH_NOT_ABOVE: "technical",
  VJ_NO_JUMP: "technical",
  VJ_NO_STANDING_REACH: "technical",
  // owner decision 27 Dec 2026: the app's own reading of the video, not a foul somebody saw, so no attempt is
  // taken. The run-up (VJ_RUNUP) stays a foul
  VJ_MOVED_TOWARD_CAMERA: "technical",
  VJ_NOT_A_JUMP: "technical",
  VJ_ARM_BENT: "technical",
  BJ_LEFT_PICTURE: "technical",
  BJ_FEET_NOT_READ: "technical",
  BJ_STILL_NOT_READ: "technical",
  BJ_SIZE_NOT_READ: "technical",
  BJ_ROOM_NOT_READ: "technical",
  BJ_CLIP_NOT_READ: "technical",
  BALL_CLIP_NOT_READ: "technical",
  BALL_THROW_NOT_SEEN: "technical",
  BALL_STAND_NOT_READ: "technical",
  BALL_FLIGHT_NOT_READ: "technical",
  BALL_LEFT_PICTURE: "technical",
  BALL_LANDING_NOT_READ: "technical",
  CONFIDENCE_LOW: "technical", // 27 Dec 2026: the athlete may record again, like VJ_HEELS_RAISED
  BJ_NO_HORIZONTAL: "technical",
  SITREACH_NO_REACH: "technical",
  SITREACH_STAND_NOT_READ: "technical",
  SITREACH_SIT_NOT_READ: "technical",
  SITREACH_HEELS_NOT_READ: "technical",
  SITREACH_HAND_NOT_READ: "technical",
  SITREACH_PHONE_MOVED: "technical",
  SITREACH_TURNED: "technical",
  SITREACH_SITTING_STILL: "technical",
  SITUP_NO_CYCLE: "technical",
};

/** The class of every rejecting reason code that has been classified (frozen). */
export const REJECTION_CLASS = Object.freeze(TABLE);

/**
 * @param {string|undefined|null} code a reason code
 * @returns {{class: RejectionClass, known: boolean}} the class, and whether the code is in the table (an
 *   unknown code gets UNKNOWN_REJECTION_CLASS)
 */
export function rejectionClass(code) {
  const c =
    typeof code === "string" ? /** @type {Record<string, RejectionClass|undefined>} */ (TABLE)[code] : undefined;
  return c ? { class: c, known: true } : { class: UNKNOWN_REJECTION_CLASS, known: false };
}

/**
 * Does a recorded attempt use up one of the permitted attempts? (A set-aside attempt is a separate matter:
 * attempts.js.) A valid attempt does; a rejection does unless its reason code is technical; no reason code at
 * all, or a code not in the table, does (fail closed).
 * @param {{valid?: boolean, value?: number|null, reasons?: Array<{code: string}>}} attempt
 * @returns {boolean}
 */
export function attemptUsesSlot(attempt) {
  if (attempt && attempt.valid && typeof attempt.value === "number") return true;
  const first = attempt && Array.isArray(attempt.reasons) ? attempt.reasons[0] : undefined;
  return rejectionClass(first && first.code).class !== "technical";
}
