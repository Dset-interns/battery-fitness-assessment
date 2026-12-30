// Broad jump: the take-off line and the toe over it.
import { CAMERA_MOVE_MAX_FRACTION, cameraMoved } from "../../vision/calibration.js";
import { sprBands, sprShift } from "../../vision/frameMotion.js";

/** @typedef {import("./measure.js").TakeOffLine} TakeOffLine */

/**
 * A lead toe at take-off over the line by more than this (cm) is a foul. The handbook gives no tolerance; this
 * is the allowance for the pose model's own error at the toe (about the size of the landmark's jitter), so that
 * a toe on the line is not rejected on a reading error. Between 0 and this the result is amber
 * (BJ_TOE_NEAR_LINE). Invented, tune from validation (docs/development/TUNABLES.md).
 */
export const BJ_TOE_OVER_LINE_REJECT_CM = 3.0;

/**
 * A tapped line further than this (cm) from the athlete's lead toe, either side, is not this athlete's take-off
 * line (a wrong tap, or a phone that has moved by more than the picture comparison could see): the line is not
 * trusted, never a foul. Invented, tune from validation.
 */
export const BJ_LINE_MAX_OFFSET_CM = 60;

/**
 * The camera-side toe is a foul only when at least this share of the frames before take-off (the pre-window)
 * has it more than BJ_TOE_OVER_LINE_REJECT_CM over the line; frames where the toe was not read count as not
 * over. A median over the limit with a smaller share is amber BJ_TOE_OVER_UNSURE, not a foul (rule 2a, reject
 * audit B5). Own design, invented, tune from calibration (docs/development/TUNABLES.md).
 */
export const BJ_TOE_OVER_SHARE = 0.75;

/**
 * The share of the take-off frames the toes (and of the landing frames the heels) must have been seen in.
 * Invented, tune from validation.
 */
export const BJ_MIN_FOOT_SEEN_SHARE = 0.5;

/**
 * Two feet whose depths (pose z, smaller = nearer the camera) differ by less than this cannot be told apart by
 * depth: the better-seen foot is then taken as the camera-side one. Pose z is in the units of the image width,
 * hip-relative and noisy. Invented, tune from validation (docs/development/TUNABLES.md).
 */
export const BJ_NEAR_FOOT_MIN_Z_GAP = 0.03;

/** @param {number[]} v @returns {number|null} the median, null when empty */
export const medianOf = v => {
  if (!v.length) return null;
  const s = [...v].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : 0.5 * (s[m - 1] + s[m]);
};

/**
 * @param {Array<Record<string, unknown>>} frames
 * @param {string} key
 * @returns {number[]} the finite numbers of that field
 */
const finiteOf = (frames, key) =>
  frames.map(f => f[key]).filter(/** @returns {v is number} */ v => typeof v === "number" && Number.isFinite(v));

/**
 * The toe of the foot nearer the camera at take-off. The foot is chosen ONCE for the attempt, from all the
 * frames before take-off: the one with the smaller median depth (`footZL`, `footZR`, pose z) when the two
 * differ by at least BJ_NEAR_FOOT_MIN_Z_GAP; otherwise the one with the higher mean visibility (`footVisL`,
 * `footVisR`); otherwise the left. It is never chosen frame by frame, so it cannot switch between the feet in
 * the window. Its toe is the median of that foot's toe x over the frames in which it was read
 * (`toeLSeen`/`toeRSeen`), and only when that is at least BJ_MIN_FOOT_SEEN_SHARE of the frames. The far foot is
 * further from the lens, so its toe is displaced along the picture unless the camera is square to the line:
 * only the camera-side toe is trusted for a foul.
 * @param {Array<Record<string, unknown>>} frames the frames before take-off (each with toeLX, toeRX, toeLSeen,
 *   toeRSeen, footZL, footZR, footVisL, footVisR)
 * @returns {{x: number|null, seen: boolean, side: "L"|"R"|null, xs: number[], frames: number}} side: the foot
 *   chosen (null with no frames); xs: that foot's toe x in every frame it was read in (empty when not seen);
 *   frames: the number of frames given
 */
export function nearToeAtTakeOff(frames) {
  if (!frames.length) return { x: null, seen: false, side: null, xs: [], frames: 0 };
  // A depth is only trusted in frames where that foot's toe was read: an occluded foot has a guessed depth.
  const zL = medianOf(
    finiteOf(
      frames.filter(f => f.toeLSeen === true),
      "footZL",
    ),
  );
  const zR = medianOf(
    finiteOf(
      frames.filter(f => f.toeRSeen === true),
      "footZR",
    ),
  );
  const meanL =
    finiteOf(frames, "footVisL").reduce((a, b) => a + b, 0) / Math.max(1, finiteOf(frames, "footVisL").length);
  const meanR =
    finiteOf(frames, "footVisR").reduce((a, b) => a + b, 0) / Math.max(1, finiteOf(frames, "footVisR").length);
  /** @type {"L"|"R"} */
  let side = "L";
  if (zL !== null && zR !== null && Math.abs(zL - zR) >= BJ_NEAR_FOOT_MIN_Z_GAP) side = zR < zL ? "R" : "L";
  else if (meanR > meanL) side = "R";
  const seenKey = side === "L" ? "toeLSeen" : "toeRSeen";
  const xKey = side === "L" ? "toeLX" : "toeRX";
  const xs = frames
    .filter(f => f[seenKey] === true)
    .map(f => f[xKey])
    .filter(/** @returns {v is number} */ v => typeof v === "number" && Number.isFinite(v));
  if (xs.length / frames.length < BJ_MIN_FOOT_SEEN_SHARE)
    return { x: null, seen: false, side, xs: [], frames: frames.length };
  return { x: /** @type {number} */ (medianOf(xs)), seen: true, side, xs, frames: frames.length };
}

/**
 * A band of the picture shows that the phone did not move when every shift larger than the camera-moved limit
 * fits it worse than no shift by more than this (mean brightness levels, 0 to 255). The same step a shift needs
 * in sprShift to be believed (frameMotion.js).
 */
export const BJ_STILL_MIN_STEP = 0.25;

/** So many of the eight bands must show it, as sprShift asks of a shift. */
export const BJ_STILL_MIN_BANDS = 3;

/**
 * The sideways shift of a picture against the one the take-off line was set on. sprShift believes a shift only
 * when it fits better than none, so it reports a phone that stands perfectly still as "not measured" (okx
 * false), the same as a picture too plain to measure. Here the two are told apart: no shift counts as measured
 * when a move would have been seen in the picture (found 26 Dec 2026: every line set with a phone on a stand
 * was unverified).
 * @param {import("../../shared/types.js").GrayFrame} ref the picture saved with the line
 * @param {import("../../shared/types.js").GrayFrame} cur
 * @returns {{x: number, y: number, okx: boolean, oky: boolean}} in analysis pixels
 */
export function takeOffShift(ref, cur) {
  const sh = sprShift(ref, cur);
  if (sh.okx) return sh;
  const A = sprBands(ref).hz;
  const B = sprBands(cur).hz;
  const n = cur.w;
  const limit = Math.ceil(n * CAMERA_MOVE_MAX_FRACTION);
  const far = Math.round(n * 0.09); // as far as sprShift looks
  const misfit = (/** @type {Float32Array} */ a, /** @type {Float32Array} */ b, /** @type {number} */ s) => {
    const lo = Math.max(0, s);
    const hi = Math.min(n, n + s);
    let c = 0;
    for (let x = lo; x < hi; x++) c += Math.abs(b[x] - a[x - s]);
    return c / (hi - lo);
  };
  let still = 0;
  for (let k = 0; k < A.length; k++) {
    const at0 = misfit(A[k], B[k], 0);
    let seen = true;
    for (let s = limit; s <= far && seen; s++)
      seen = Math.min(misfit(A[k], B[k], s), misfit(A[k], B[k], -s)) - at0 > BJ_STILL_MIN_STEP;
    if (seen) still++;
  }
  return still >= BJ_STILL_MIN_BANDS ? { ...sh, x: 0, okx: true } : sh;
}

/**
 * Where the tapped line is on the first recorded frame's picture. The line was tapped on a picture (saved with
 * it, as the sprint lines are); the first recorded frame is compared with that picture and the line moves with
 * the shift found (the same sign as the sprint lines: a feature at x in the saved picture is at x + shift in
 * the new one).
 * @param {{xFrac: number|null|undefined, shift: {x:number, y:number, okx?:boolean,
 *   oky?:boolean}|null|undefined, w: number, h: number, frameW: number}} a xFrac: the tapped x as a share of the
 *   frame width; shift: of the first frame against the saved picture, in analysis pixels; w, h: the analysis
 *   picture; frameW: the frame width in pixels
 * @returns {TakeOffLine}
 */
export function resolveTakeOffLine({ xFrac, shift, w, h, frameW }) {
  if (typeof xFrac !== "number" || !Number.isFinite(xFrac)) return { status: "not_set", xPx: null };
  // No saved picture, or a picture with too little texture to measure a sideways shift: the line cannot be placed,
  // so it is not trusted.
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
 * @param {{line: TakeOffLine|null|undefined, dir: 1|-1, startToeX: number, nearToeX?: number|null, nearToeXs?:
 *   number[], nearToeFrames?: number, landHeelX: number, cmPerPx: number, toesSeen: boolean, heelsSeen: boolean}}
 *   a dir: the direction of the jump along x; startToeX: the lead toe of the two feet at take-off; nearToeX: the
 *   toe of the foot nearer the camera (null or absent when it was not read: no foul is then possible); nearToeXs,
 *   nearToeFrames: that toe in each frame it was read in, and the number of frames before take-off (absent: the
 *   one value nearToeX stands for the whole window); landHeelX: the rear heel at landing (frame pixels)
 * @returns {{measuredFrom: "line"|"toe", distanceCm: number, toeOverLineCm: number|null, foul: {code: string,
 *   params: {cm: number}}|null, reasons: Array<{code: string, params?: Record<string, number>}>}} reasons: the
 *   amber reasons, in order; foul: set when the toe was clearly over the line
 */
export function assessTakeOffLine({
  line,
  dir,
  startToeX,
  nearToeX,
  nearToeXs,
  nearToeFrames,
  landHeelX,
  cmPerPx,
  toesSeen,
  heelsSeen,
}) {
  /** @type {Array<{code: string, params?: Record<string, number>}>} */
  const reasons = [];
  const fromToe = Math.max(0, (landHeelX - startToeX) * dir * cmPerPx);
  const status =
    line && line.status === "ok" && typeof line.xPx === "number" && Number.isFinite(line.xPx)
      ? "ok"
      : line && line.status === "unverified"
        ? "unverified"
        : "not_set";
  let measuredFrom = /** @type {"line"|"toe"} */ ("toe");
  let distanceCm = fromToe;
  let toeOverLineCm = /** @type {number|null} */ (null);
  let foul = null;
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
      // Only the camera-side toe can cost the attempt. The far foot's toe reads further along the picture when the
      // camera is not square to the line, so a far toe over the line is amber with a reason, never a foul (owner
      // decision 9 Dec).
      const nearOver =
        toesSeen && typeof nearToeX === "number" && Number.isFinite(nearToeX)
          ? (nearToeX - lineX) * dir * cmPerPx
          : null;
      if (nearOver !== null) {
        toeOverLineCm = nearOver;
        const xs = nearToeXs ?? [/** @type {number} */ (nearToeX)];
        const nFrames = Math.max(nearToeFrames ?? xs.length, xs.length, 1);
        const overShare = xs.filter(x => (x - lineX) * dir * cmPerPx > BJ_TOE_OVER_LINE_REJECT_CM).length / nFrames;
        if (nearOver > BJ_TOE_OVER_LINE_REJECT_CM) {
          if (overShare >= BJ_TOE_OVER_SHARE)
            foul = { code: "BJ_TOE_OVER_LINE", params: { cm: Number(nearOver.toFixed(1)) } };
          else
            reasons.push({
              code: "BJ_TOE_OVER_UNSURE",
              params: { cm: Number(nearOver.toFixed(1)), tolCm: BJ_TOE_OVER_LINE_REJECT_CM },
            });
        } else if (nearOver > 0)
          reasons.push({
            code: "BJ_TOE_NEAR_LINE",
            params: { cm: Number(nearOver.toFixed(1)), tolCm: BJ_TOE_OVER_LINE_REJECT_CM },
          });
      }
      if (!foul && toesSeen && over > 0 && (nearOver === null || nearOver <= 0))
        reasons.push({ code: "BJ_FAR_TOE_OVER_LINE", params: { cm: Number(over.toFixed(1)) } });
    }
  }
  if (!toesSeen || typeof nearToeX !== "number" || !Number.isFinite(nearToeX))
    reasons.push({ code: "BJ_TOE_NOT_SEEN" });
  if (!heelsSeen) reasons.push({ code: "BJ_HEEL_NOT_SEEN" });
  return { measuredFrom, distanceCm, toeOverLineCm, foul, reasons };
}
