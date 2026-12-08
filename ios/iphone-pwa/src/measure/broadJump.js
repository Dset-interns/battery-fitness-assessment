// Standing Broad Jump, KHOJ Test 5: "The athlete stands behind a line marked on the ground with feet slightly apart." and "The measurement is
// taken from take- off line to the nearest point of contact on the landing (back of the heels)."
//
// The assessor taps the take-off line on the screen (the same tap as the 30 m lines). These are the pure parts: where that line is on the first
// recorded frame, and what the take-off line, the lead toe at take-off and the rear heel at landing say together. A check that cannot be done is
// amber with a reason; only a toe clearly over the line is a rejection (a foul). Nothing is silently replaced.
//
// Pure: no DOM, no clock.
import { cameraMoved } from "./calibration.js";

/**
 * A lead toe at take-off over the line by more than this (cm) is a foul. The handbook gives no tolerance; this is the allowance for the pose
 * model's own error at the toe (about the size of the landmark's jitter), so that a toe on the line is not rejected on a reading error.
 * Between 0 and this the result is amber (BJ_TOE_NEAR_LINE). Invented, tune from validation (docs/TUNABLES.md).
 */
export const BJ_TOE_OVER_LINE_REJECT_CM = 3.0;
/**
 * A tapped line further than this (cm) from the athlete's lead toe, either side, is not this athlete's take-off line (a wrong tap, or a phone that
 * has moved by more than the picture comparison could see): the line is not trusted, never a foul. Invented, tune from validation.
 */
export const BJ_LINE_MAX_OFFSET_CM = 60;
/** The share of the take-off frames the toes (and of the landing frames the heels) must have been seen in. Invented, tune from validation. */
export const BJ_MIN_FOOT_SEEN_SHARE = 0.5;

/** @typedef {{status: "ok"|"not_set"|"unverified", xPx: number|null}} TakeOffLine the line on the first recorded frame, in frame pixels */

/**
 * Where the tapped line is on the first recorded frame's picture.
 * The line was tapped on a picture (saved with it, as the sprint lines are); the first recorded frame is compared with that picture and the
 * line moves with the shift found (the same sign as the sprint lines: a feature at x in the saved picture is at x + shift in the new one).
 * @param {{xFrac: number|null|undefined, shift: {x:number, y:number, okx?:boolean, oky?:boolean}|null|undefined, w: number, h: number, frameW: number}} a
 *   xFrac: the tapped x as a share of the frame width; shift: of the first frame against the saved picture, in analysis pixels; w, h: the analysis picture; frameW: the frame width in pixels
 * @returns {TakeOffLine}
 */
export function resolveTakeOffLine({ xFrac, shift, w, h, frameW }) {
  if (typeof xFrac !== "number" || !Number.isFinite(xFrac)) return { status: "not_set", xPx: null };
  // No saved picture, or a picture with too little texture to measure a sideways shift: the line cannot be placed, so it is not trusted.
  if (!shift || !shift.okx || !Number.isFinite(shift.x)) return { status: "unverified", xPx: null };
  if (cameraMoved(shift, w, h)) return { status: "unverified", xPx: null };
  return { status: "ok", xPx: (xFrac + shift.x / w) * frameW };
}

/**
 * The share of frames in which a flag is true.
 * @param {Array<Record<string, unknown>>} frames
 * @param {string} key
 * @returns {number|null} null with no frames
 */
export function seenShare(frames, key) {
  if (!frames.length) return null;
  return frames.filter(f => f[key] === true).length / frames.length;
}

/**
 * The broad jump distance and what can and cannot be said about the take-off line.
 * @param {{line: TakeOffLine|null|undefined, dir: 1|-1, startToeX: number, landHeelX: number, cmPerPx: number, toesSeen: boolean, heelsSeen: boolean}} a
 *   dir: the direction of the jump along x; startToeX: the lead toe at take-off; landHeelX: the rear heel at landing (frame pixels)
 * @returns {{measuredFrom: "line"|"toe", distanceCm: number, toeOverLineCm: number|null, foul: {code: string, params: {cm: number}}|null, reasons: Array<{code: string, params?: Record<string, number>}>}}
 *   reasons: the amber reasons, in order; foul: set when the toe was clearly over the line
 */
export function assessTakeOffLine({ line, dir, startToeX, landHeelX, cmPerPx, toesSeen, heelsSeen }) {
  /** @type {Array<{code: string, params?: Record<string, number>}>} */
  const reasons = [];
  const fromToe = Math.max(0, (landHeelX - startToeX) * dir * cmPerPx);
  const status = line && line.status === "ok" && typeof line.xPx === "number" && Number.isFinite(line.xPx) ? "ok" : (line && line.status === "unverified" ? "unverified" : "not_set");
  let measuredFrom = /** @type {"line"|"toe"} */ ("toe"), distanceCm = fromToe, toeOverLineCm = /** @type {number|null} */ (null), foul = null;
  if (status === "not_set") reasons.push({ code: "TAKEOFF_LINE_NOT_SET" });
  else if (status === "unverified") reasons.push({ code: "TAKEOFF_LINE_UNVERIFIED" });
  else {
    const lineX = /** @type {number} */ (line && line.xPx);
    const over = (startToeX - lineX) * dir * cmPerPx;
    const lineFar = toesSeen && Math.abs(over) > BJ_LINE_MAX_OFFSET_CM;
    if (lineFar) reasons.push({ code: "TAKEOFF_LINE_UNVERIFIED" });
    else {
      measuredFrom = "line";
      distanceCm = Math.max(0, (landHeelX - lineX) * dir * cmPerPx);
      if (toesSeen) {
        toeOverLineCm = over;
        if (over > BJ_TOE_OVER_LINE_REJECT_CM) foul = { code: "BJ_TOE_OVER_LINE", params: { cm: Number(over.toFixed(1)) } };
        else if (over > 0) reasons.push({ code: "BJ_TOE_NEAR_LINE", params: { cm: Number(over.toFixed(1)), tolCm: BJ_TOE_OVER_LINE_REJECT_CM } });
      }
    }
  }
  if (!toesSeen) reasons.push({ code: "BJ_TOE_NOT_SEEN" });
  if (!heelsSeen) reasons.push({ code: "BJ_HEEL_NOT_SEEN" });
  return { measuredFrom, distanceCm, toeOverLineCm, foul, reasons };
}
