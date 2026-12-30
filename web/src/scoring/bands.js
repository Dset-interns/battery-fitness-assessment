// The limits that decide green or amber for the height and the timed tests, in one place.
//
// Each limit is used three times: by the band (green or amber), by the reason that says why a result is amber, and
// by the migration of results stored by an earlier version (core/migrate.js). They must be the same number, so
// they are named here and nowhere else. Changing a value changes the band, the reason and the migration together;
// tests/screens/pages/resultReasons.test.js pins each limit on its edge.
//
// Every number is our own design (the rulings, the handbook and the Concept Note give none): a first guess that
// keeps a result from being claimed more precise than the measurement could make it. Source for each:
// docs/development/TUNABLES.md, section "Result bands". All "tune from pilot".
//
// Pure: constants only.

/**
 * Green needs the readings of the steadiest window to spread no more than this many cm (Height). Owner decision
 * of 8 Dec 2026: 2.0 cm (was 3.5), proposed in docs/history/reviews/height/01-developer.md against the +-1 cm target
 * (Concept Note 2). Green says repeatability only, not accuracy: the validation report must show whether green
 * heights are within +-1 cm of the tape, and the green rate. TUNABLES.md: HEIGHT_GREEN_SPREAD_CM (tune from
 * validation).
 */
export const HEIGHT_GREEN_SPREAD_CM = 2.0;

/**
 * The limit the builds before the owner decision of 8 Dec 2026 used (3.5 cm). Used ONLY by core/migrate.js to
 * explain a record stored by those builds by the rule it was made under; the scorer never reads it.
 * TUNABLES.md: HEIGHT_GREEN_SPREAD_CM_LEGACY.
 */
export const HEIGHT_GREEN_SPREAD_CM_LEGACY = 3.5;

/**
 * A height whose readings spread more than this many cm is rejected as not steady. TUNABLES.md:
 * HEIGHT_VALID_SPREAD_CM.
 */
export const HEIGHT_VALID_SPREAD_CM = 5.0;

/** Green needs the median head tilt to be at most this many degrees (Height). TUNABLES.md: HEIGHT_GREEN_ROLL_DEG. */
export const HEIGHT_GREEN_ROLL_DEG = 10;

/**
 * Green needs the analysis time per frame to be at most this many ms (30 m sprint and 800 m run). TUNABLES.md:
 * GREEN_FRAME_MS.
 */
export const GREEN_FRAME_MS = 40;

/**
 * Green needs at most this many tracking gaps between the start and the finish (30 m sprint). TUNABLES.md:
 * GREEN_MAX_GAPS.
 */
export const GREEN_MAX_GAPS = 6;

/**
 * Green needs the start signal to be at least this many times the noise (30 m sprint and 800 m run).
 * TUNABLES.md: GREEN_MIN_START_RATIO.
 */
export const GREEN_MIN_START_RATIO = 1.5;

/** The ball throw is amber when the analysis time per frame is over this many ms. TUNABLES.md: BALL_GREEN_FRAME_MS. */
export const BALL_GREEN_FRAME_MS = 45;

/**
 * A forward reach of less than this many cm over the start reading is "sitting still": the attempt is rejected
 * (Sit and Reach). TUNABLES.md: SITREACH_MIN_EXCURSION_CM.
 */
export const SITREACH_MIN_EXCURSION_CM = 5.0;

/**
 * Vertical jump: the jump reach minus the ankle lift may be at most this many cm before the fingertip and ankle
 * readings are called different. TUNABLES.md: VJ_CROSS_MAX_CM.
 */
export const VJ_CROSS_MAX_CM = 25;

/**
 * Vertical jump: the same difference may be at most this many cm below zero (the fingertip reading shorter than
 * the ankles'). TUNABLES.md: VJ_CROSS_MIN_CM.
 */
export const VJ_CROSS_MIN_CM = -12;

/**
 * Broad jump: the toe-to-heel distance must be at least this share of the distance the body travelled.
 * TUNABLES.md: BJ_TRAVEL_MIN_RATIO.
 */
export const BJ_TRAVEL_MIN_RATIO = 0.65;

/**
 * Broad jump: the toe-to-heel distance must be at most this share of the distance the body travelled.
 * TUNABLES.md: BJ_TRAVEL_MAX_RATIO.
 */
export const BJ_TRAVEL_MAX_RATIO = 1.05;

/**
 * Do the fingertip and the ankle readings of a vertical jump agree? The band and the reason
 * CROSS_CHECK_DISAGREE both use this one rule. A number that is not a number does not agree.
 * @param {number} diffCm jump reach minus ankle lift
 * @returns {boolean}
 */
export const crossCheckAgrees = diffCm => diffCm <= VJ_CROSS_MAX_CM && diffCm >= VJ_CROSS_MIN_CM;

/**
 * Does the toe-to-heel distance of a broad jump agree with how far the body travelled? The band and the reason
 * TRAVEL_DISAGREE both use it.
 * @param {number} toeToHeelCm
 * @param {number} travelCm
 * @returns {boolean}
 */
export const travelAgrees = (toeToHeelCm, travelCm) =>
  toeToHeelCm >= BJ_TRAVEL_MIN_RATIO * travelCm && toeToHeelCm <= BJ_TRAVEL_MAX_RATIO * travelCm;
