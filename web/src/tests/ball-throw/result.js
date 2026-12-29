// Ball throw: from what was read in the recording (throwRead.js) to the result. The score is the distance from the
// heels to the first touch; the distance from the point of release is kept beside it (user, 28 Dec 2026). Pure:
// numbers in, a result out.
import { reason } from "../../scoring/reasons.js";
import { ROLL_MOST_DEG, TILT_MOST_DEG } from "../shared/phoneLean.js";

/**
 * The fall of the ball gives a metre of its own; it and the one from the athlete's height may differ by this
 * share. The time the sensor takes from its top to its bottom row, not known, is worth about 0.03. Own design.
 */
export const GRAVITY_AGREE = 0.08;

/**
 * The spread of the landing that follows from everything not known exactly (cm), the misfit of the path (px)
 * and the pictures in the air a green result needs. Own design.
 */
export const SPREAD_CM = 15;
export const PATH_PX = 2;
export const AIR_GOOD = 12;

/**
 * The ground at the landing may lie this far (cm) over or under the ground at the heels as far as the phone can
 * tell; one degree of lean is 14 cm over 8 m. Own design.
 */
export const GROUND_CM = 35;

/** The heels in the pictures of the stand agree within this (cm). Own design. */
export const HEEL_AGREE_CM = 5;

/**
 * Handbook Test 6: both hands, let go over the head, heels at the line. Wrists further apart than this (cm);
 * the ball lower than this over the nose (cm); the heels moved towards the throw more than this (cm) before the
 * release. Own design.
 */
export const HANDS_APART_CM = 50;
export const OVER_NOSE_CM = -5;
export const STEP_CM = 20;

/** A throw shorter or longer than this (cm) is a wrong reading; the same bounds as the reading before. */
export const THROW_CM = Object.freeze([120, 2500]);

/** Why nothing was read, as a reason. @type {Readonly<Record<string, string>>} */
export const NOT_READ = Object.freeze({
  clip: "BALL_CLIP_NOT_READ",
  guide: "BALL_THROW_NOT_SEEN",
  stand: "BALL_STAND_NOT_READ",
  flight: "BALL_FLIGHT_NOT_READ",
  left: "BALL_LEFT_PICTURE",
  landing: "BALL_LANDING_NOT_READ",
});

/**
 * @typedef {{cm: number, sdCm: number, releaseCm: number|null, gravityShare: number, errPx: number, ballCm:
 *   number, air: number, by: string, floorOffCm: number, facesThrow: boolean, heelsByEdge: boolean, heelSpreadCm:
 *   number, handsApartCm: number|null, overHeadCm: number|null, stepCm: number|null}} Read
 */
/**
 * @param {{ok: true, read: Read}|{ok: false, why: string}} pic @param {{heightCm: number, heightMeasured:
 *   boolean, tiltKnown: boolean, pitchUpDeg: number, rollDeg: number}} o
 * @returns {{reject: string, params?: Record<string, number>}|{result: Record<string, any>}}
 */
export function throwResult(pic, { heightCm, heightMeasured, tiltKnown, pitchUpDeg, rollDeg }) {
  if (!pic.ok) return { reject: NOT_READ[pic.why] || "BALL_CLIP_NOT_READ" };
  const r = pic.read;
  const r1 = (/** @type {number} */ v) => Math.round(v * 10) / 10;
  const cm = Math.round(r.cm);
  if (!(r.cm >= THROW_CM[0] && r.cm <= THROW_CM[1]))
    return { reject: "BALL_DISTANCE_NOT_REALISTIC", params: { m: r.cm / 100 } };
  const out = /** @type {any[]} */ ([]);
  const say = (/** @type {boolean} */ on, /** @type {string} */ code, /** @type {Record<string, number>} */ p = {}) => {
    if (on) out.push(reason(code, p));
  };
  const off = Math.abs(r.gravityShare) / GRAVITY_AGREE;
  const pct = { pct: r1(100 * Math.abs(r.gravityShare)) };
  say(!heightMeasured, "NO_TAPE_REFERENCE_AGE", { cm: Math.round(heightCm) });
  say(!tiltKnown, "PHONE_TILT_UNKNOWN");
  say(Math.abs(pitchUpDeg) > TILT_MOST_DEG, "BJ_CAMERA_TILTED", {
    deg: r1(Math.abs(pitchUpDeg)),
    maxDeg: TILT_MOST_DEG,
  });
  say(Math.abs(rollDeg) > ROLL_MOST_DEG, "BJ_CAMERA_ROLLED", { deg: r1(Math.abs(rollDeg)), maxDeg: ROLL_MOST_DEG });
  say(!(off <= 1), "BALL_GRAVITY_DIFFERS", pct);
  say(r.sdCm > SPREAD_CM || r.errPx > PATH_PX || r.air < AIR_GOOD, "BALL_PATH_UNSURE", {
    cm: Math.max(1, Math.round(r.sdCm)),
  });
  say(r.by !== "bounce", "BALL_TOUCH_FROM_FLOOR");
  say(Math.abs(r.floorOffCm) > GROUND_CM, "BALL_GROUND_UNEVEN", { cm: Math.round(Math.abs(r.floorOffCm)) });
  say(!r.heelsByEdge || r.heelSpreadCm > HEEL_AGREE_CM, "BALL_HEELS_UNSURE");
  say(r.facesThrow, "BALL_FACED_THROW");
  say(r.releaseCm === null, "BALL_RELEASE_NOT_SEEN");
  say(r.handsApartCm !== null && r.handsApartCm > HANDS_APART_CM, "BALL_ONE_HAND", {
    cm: Math.round(r.handsApartCm || 0),
  });
  say(r.overHeadCm !== null && r.overHeadCm < OVER_NOSE_CM, "BALL_LOW_RELEASE");
  say(r.stepCm !== null && r.stepCm > STEP_CM, "BALL_STEPPED", { cm: Math.round(r.stepCm || 0) });
  return {
    result: {
      valid: true,
      value: cm,
      unit: "cm",
      confidence: out.length ? "AMBER" : "GREEN",
      reasons: out,
      proof: [{ row: "second", used: off, why: reason("BALL_GRAVITY_NEAR", pct) }],
      method:
        r.releaseCm === null
          ? reason("METHOD_BALL_HEELS", { m: r.cm / 100, heightCm: r1(heightCm) })
          : reason("METHOD_BALL_FLIGHT", { m: r.cm / 100, releaseM: r.releaseCm / 100, heightCm: r1(heightCm) }),
      audit: [],
    },
  };
}
