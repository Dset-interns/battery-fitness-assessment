// Broad jump: from the pictures read after the recording (bjumpRead.js) to the result. The live pass has already
// looked for the fouls (walk-up, one foot, a step back) and its doubts are kept; its distance is not: it knows
// nothing of how far from the phone each foot stood (first recording, 28 Dec 2026: 78.6 cm live, 63.8 cm from the
// pictures). No pictures, no result: nothing is guessed. Pure: numbers in, a result out.
import { reason } from "../../scoring/reasons.js";
import { ROLL_MOST_DEG, TILT_MOST_DEG } from "../shared/phoneLean.js";

/**
 * The second opinion: the body model knows nothing of the edges of the shoes. A line belongs a little outside
 * the model's own toe or heel point: LINE_OUT_CM, give or take LINE_AGREE_CM. Further away, the line may lie on
 * a shadow or on something else. Own design; first recording, 28 Dec 2026: line 1 lies 1.3 cm outside, line 2
 * 7.5 cm.
 */
export const LINE_OUT_CM = 4.5;
export const LINE_AGREE_CM = 7.5;

/** All pairs of pictures must give the same jump within this (cm). Own design. */
export const PICTURES_AGREE_CM = 3;

/**
 * How far the phone may have moved between the two pictures, as a share of the picture's width, and turned
 * (degrees). The move is taken out; more than this and the floor itself is no longer the same. Own design.
 */
export const PHONE_MOVE_SHARE = 0.03;
export const PHONE_TURN_DEG = 2;

/**
 * The phone's height over the floor (cm): from lower down the floor is seen too flat to place the feet on it.
 * Own design.
 */
export const PHONE_LOW_CM = 60;

/**
 * The athlete cannot be taller at the landing than at the start: more than this (cm) too tall means the lean of
 * the phone was read wrongly, and with it the floor (about 3 cm of the jump for each degree). Own design; 28
 * Dec 2026: six recordings at most 3.5 cm too tall, the same with the lean wrong on purpose by 3.4 and 5
 * degrees 14 and 17 cm. Shorter says nothing: they may still crouch.
 */
export const TOO_TALL_CM = 8;

/** What the live pass may still say about the result: doubts about the fouls. */
export const LIVE_DOUBTS = Object.freeze([
  "BJ_WALKUP_UNSURE",
  "BJ_FEET_APART_UNSURE",
  "BJ_LANDING_SPREAD_UNSURE",
  "BJ_STEPBACK_UNSURE",
]);

/** Why the pictures gave nothing, as a reason. @type {Readonly<Record<string, string>>} */
export const NOT_READ = Object.freeze({
  still: "BJ_STILL_NOT_READ",
  feet: "BJ_FEET_NOT_READ",
  size: "BJ_SIZE_NOT_READ",
  moved: "BJ_ROOM_NOT_READ",
});

/**
 * @typedef {{cm: number, spreadCm: number, footFromCm: number|null, footToCm: number|null, toeGapCm: number,
 *   heelGapCm: number, camHeightCm: number, tallLandCm: number|null, movedShare: number, turnedDeg: number, fell:
 *   boolean}} Read
 */

/**
 * @param {{valid?: boolean, reasons?: Array<import("../../scoring/reasons.js").Reason>, [k: string]: any}|null}
 *   live
 * @param {{ok: true, read: Read}|{ok: false, why: string}} pic
 * @param {{heightCm: number, heightMeasured: boolean, tiltKnown: boolean, pitchUpDeg: number, rollDeg: number}}
 *   o
 * @returns {{reject: string}|{keep: true}|{result: Record<string, any>}} keep: the live pass found a foul or no
 *   jump, and that stands
 */
export function broadResult(live, pic, { heightCm, heightMeasured, tiltKnown, pitchUpDeg, rollDeg }) {
  if (!live || !live.valid) return { keep: true };
  if (!pic.ok) return { reject: NOT_READ[pic.why] || "BJ_CLIP_NOT_READ" };
  const r = pic.read;
  const r1 = (/** @type {number} */ v) => Math.round(v * 10) / 10;
  const cm = r1(r.cm);
  const reasons = [];
  const proof = /** @type {import("../../scoring/confidenceMeter.js").Proof[]} */ ([]);
  if (!(r.cm > 0)) return { reject: "BJ_FEET_NOT_READ" };
  if (!heightMeasured) reasons.push(reason("NO_TAPE_REFERENCE_AGE", { cm: Math.round(heightCm) }));
  if (!tiltKnown) reasons.push(reason("PHONE_TILT_UNKNOWN"));
  if (Math.abs(pitchUpDeg) > TILT_MOST_DEG)
    reasons.push(reason("BJ_CAMERA_TILTED", { deg: r1(Math.abs(pitchUpDeg)), maxDeg: TILT_MOST_DEG }));
  if (Math.abs(rollDeg) > ROLL_MOST_DEG)
    reasons.push(reason("BJ_CAMERA_ROLLED", { deg: r1(Math.abs(rollDeg)), maxDeg: ROLL_MOST_DEG }));
  if (r.camHeightCm < PHONE_LOW_CM) reasons.push(reason("BJ_PHONE_LOW", { cm: Math.round(r.camHeightCm) }));
  if (r.movedShare > PHONE_MOVE_SHARE || Math.abs(r.turnedDeg) > PHONE_TURN_DEG) reasons.push(reason("BJ_PHONE_MOVED"));
  if (r.tallLandCm !== null && r.tallLandCm - heightCm > TOO_TALL_CM)
    reasons.push(reason("BJ_LEAN_WRONG", { cm: Math.round(r.tallLandCm - heightCm) }));
  if (r.spreadCm > PICTURES_AGREE_CM) reasons.push(reason("BJ_PICTURES_DIFFER", { cm: r1(r.spreadCm) }));
  if (r.fell) reasons.push(reason("BJ_FELL_BACK"));
  for (const x of live.reasons || []) if (LIVE_DOUBTS.includes(x.code)) reasons.push(x);
  for (const [gap, far, near] of /** @type {Array<[number, string, string]>} */ ([
    [r.toeGapCm, "BJ_LINE1_FAR", "BJ_LINE1_NEAR"],
    [r.heelGapCm, "BJ_LINE2_FAR", "BJ_LINE2_NEAR"],
  ])) {
    const used = Math.abs(gap - LINE_OUT_CM) / LINE_AGREE_CM;
    const params = { cm: r1(Math.abs(gap)) };
    if (!(used <= 1)) reasons.push(reason(far, params));
    proof.push({ row: "second", used, why: reason(near, params) });
  }
  return {
    result: {
      valid: true,
      value: cm,
      unit: "cm",
      confidence: reasons.length ? "AMBER" : "GREEN",
      reasons,
      proof,
      method: reason("METHOD_BJUMP_FLOOR", { jumpCm: cm, heightCm: r1(heightCm) }),
      audit: [],
    },
  };
}
