// Standing Broad Jump, KHOJ Test 5: "The athlete stands behind a line marked on the ground with feet slightly
// apart." and "The measurement is taken from take- off line to the nearest point of contact on the landing (back
// of the heels)."
//
// The assessor taps the take-off line on the screen (the same tap as the 30 m lines). These are the pure parts:
// where that line is on the first recorded frame, and what the take-off line, the lead toe at take-off and the
// rear heel at landing say together. A check that cannot be done is amber with a reason; only a toe clearly over
// the line is a rejection (a foul). Nothing is silently replaced.
//
// Pure: no DOM, no clock.
import { pct } from "../../shared/numeric.js";
import { CAMERA_MOVE_MAX_FRACTION, cameraMoved } from "../../vision/calibration.js";
import { sprBands, sprShift } from "../../vision/frameMotion.js";

/**
 * A lead toe at take-off over the line by more than this (cm) is a foul. The handbook gives no tolerance; this
 * is the allowance for the pose model's own error at the toe (about the size of the landmark's jitter), so that
 * a toe on the line is not rejected on a reading error. Between 0 and this the result is amber
 * (BJ_TOE_NEAR_LINE). Invented, tune from validation (docs/TUNABLES.md).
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
 * audit B5). Own design, invented, tune from calibration (docs/TUNABLES.md).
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
 * hip-relative and noisy. Invented, tune from validation (docs/TUNABLES.md).
 */
export const BJ_NEAR_FOOT_MIN_Z_GAP = 0.03;

/** @param {number[]} v @returns {number|null} the median, null when empty */
const medianOf = v => {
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
 * @typedef {{status: "ok"|"not_set"|"unverified", xPx: number|null}} TakeOffLine the line on the first recorded
 *   frame, in frame pixels
 */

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

/**
 * Stepping or falling backward after landing is judged only in the first BJ_STEPBACK_WINDOW_MS after the
 * landing frame: the walk back to the line after a jump is normal and must not cost the attempt (reject audit
 * B4). Own design, invented, tune from calibration (docs/TUNABLES.md).
 */
export const BJ_STEPBACK_WINDOW_MS = 1500;

/**
 * The rear ankle further back than this (cm) than where it landed, for a sustained share of the window, is the
 * foul BJ_STEPPED_BACK. The old fixed limit, kept; invented, tune from calibration.
 */
export const BJ_STEPBACK_REJECT_CM = 15;

/**
 * From this (cm) up to the reject limit the result is amber BJ_STEPBACK_UNSURE with the distance, never a foul.
 * Invented, tune from calibration.
 */
export const BJ_STEPBACK_AMBER_CM = 8;

/**
 * The window is judged on the rear ankle at this percentile in the direction of travel (the 10th: the ankle was
 * at least this far back in 10 % of the window, about 150 ms, so one noisy frame or a few cannot reject).
 * Invented, tune from calibration.
 */
export const BJ_STEPBACK_PCT = 0.1;

/**
 * A window with fewer frames than this (the clip ends too soon after landing) is not judged at all: no foul, no
 * reason. Invented, tune from calibration.
 */
export const BJ_STEPBACK_MIN_FRAMES = 10;

/**
 * The take-off place is the ankle in the last BJ_TAKEOFF_PLACE_MS before take-off, not a median over a fixed
 * number of frames: at a low analysis frame rate 12 frames span over a second of walking (CTO gate of the 13
 * Dec freeze, T1). Own design, invented, tune from calibration.
 */
export const BJ_TAKEOFF_PLACE_MS = 250;

/**
 * The landing place is the ankle in the first BJ_LANDING_PLACE_MS from the landing frame (at least 2 frames
 * when the recording has them): the position the athlete landed in, before any settling or balance step, so
 * that a forward step after landing is not read as a step back (CTO T2). Own design, invented, tune from
 * calibration.
 */
export const BJ_LANDING_PLACE_MS = 150;

/**
 * A place is the median of at least this many frames when the recording has them (a 2-frame median is a mean:
 * senior review of T1/T2). Own design.
 */
export const BJ_PLACE_MIN_FRAMES = 3;

/**
 * ... but never reaches further than this from the take-off or landing frame (a gap in the recording must not
 * pull in a far-away frame). Own design.
 */
export const BJ_PLACE_MAX_GAP_MS = 400;

/** @param {number[]} v @returns {number} the median (NaN when empty) */
const med = v => {
  const s = v.filter(Number.isFinite).sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length ? (s.length % 2 ? s[m] : 0.5 * (s[m - 1] + s[m])) : NaN;
};

/**
 * Where the athlete took off from: the median ankle x of the frames within BJ_TAKEOFF_PLACE_MS before the
 * take-off frame, at least BJ_PLACE_MIN_FRAMES of them when the recording has them (within
 * BJ_PLACE_MAX_GAP_MS), and at least the frame just before it.
 * @param {number[]} ankX the (smoothed) ankle x per frame (px) @param {number[]} tMs the frame times @param
 *   {number} takeIdx the take-off frame
 * @returns {number} px; the take-off frame's own value when there is no earlier frame
 */
export function takeOffPlace(ankX, tMs, takeIdx) {
  if (takeIdx <= 0) return ankX[Math.max(0, takeIdx)];
  /** @type {number[]} */ const v = [];
  for (
    let i = takeIdx - 1;
    i >= 0 &&
    (tMs[takeIdx] - tMs[i] <= BJ_TAKEOFF_PLACE_MS || v.length < BJ_PLACE_MIN_FRAMES) &&
    tMs[takeIdx] - tMs[i] <= BJ_PLACE_MAX_GAP_MS;
    i--
  )
    v.push(ankX[i]);
  return med(v);
}

/**
 * Where the athlete landed: the median ankle x of the frames within BJ_LANDING_PLACE_MS from the landing frame
 * (the landing frame included; at least BJ_PLACE_MIN_FRAMES if there are, within BJ_PLACE_MAX_GAP_MS).
 * @param {number[]} ankX @param {number[]} tMs @param {number} landIdx @returns {number}
 */
export function landingPlace(ankX, tMs, landIdx) {
  /** @type {number[]} */ const v = [];
  for (
    let i = landIdx;
    i < ankX.length &&
    (tMs[i] - tMs[landIdx] <= BJ_LANDING_PLACE_MS || v.length < BJ_PLACE_MIN_FRAMES) &&
    tMs[i] - tMs[landIdx] <= BJ_PLACE_MAX_GAP_MS;
    i++
  )
    v.push(ankX[i]);
  return med(v);
}

/**
 * Did the athlete step back after landing, judged on sustained evidence in a window after landing (rule 2a:
 * never one frame).
 * @param {{ankX: number[], tMs: number[], landIdx: number, dir: 1|-1, cmPerPx: number}} a ankX: the (smoothed)
 *   ankle x per frame (px); tMs: the frame times; landIdx: the landing frame; dir: the direction of travel. The
 *   reference is where the athlete landed (landingPlace: the first BJ_LANDING_PLACE_MS), not where the legs
 *   settled, so a forward balance step is not a step back (CTO T2)
 * @returns {{state: "none"|"unsure"|"foul", cm: number}} cm: how far back the BJ_STEPBACK_PCT-th percentile of
 *   the window was (0 when none)
 */
export function assessStepBack({ ankX, tMs, landIdx, dir, cmPerPx }) {
  const t0 = tMs[landIdx];
  const refX = landingPlace(ankX, tMs, landIdx);
  /** @type {number[]} */
  const back = [];
  for (let i = landIdx; i < ankX.length && tMs[i] - t0 <= BJ_STEPBACK_WINDOW_MS; i++) {
    const b = (refX - ankX[i]) * dir * cmPerPx;
    if (Number.isFinite(b)) back.push(b);
  }
  if (back.length < BJ_STEPBACK_MIN_FRAMES) return { state: "none", cm: 0 };
  const cm = pct(back, 1 - BJ_STEPBACK_PCT);
  if (cm > BJ_STEPBACK_REJECT_CM) return { state: "foul", cm };
  if (cm >= BJ_STEPBACK_AMBER_CM) return { state: "unsure", cm };
  return { state: "none", cm: Math.max(0, cm) };
}

/**
 * A preliminary walk-up or run-up is judged in the BJ_WALKUP_WINDOW_MS just before take-off, never against the
 * start of the clip (the athlete is often still stepping to the line or settling the feet when the recording
 * starts: reject audit B2). Own design, invented, tune from calibration.
 */
export const BJ_WALKUP_WINDOW_MS = 1500;

/**
 * The ankle moving forward more than this (cm) to its take-off place, for the share below of the window, is the
 * foul BJ_WALKUP. The old fixed limit, kept; invented, tune from calibration.
 */
export const BJ_WALKUP_REJECT_CM = 25;

/**
 * From this (half the limit, cm) up to the reject limit the result is amber BJ_WALKUP_UNSURE with the distance,
 * never a foul. Invented, tune from calibration.
 */
export const BJ_WALKUP_AMBER_CM = 12.5;

/**
 * The share of the window the move must last for, so that one noisy frame or a short shift cannot reject (the
 * audit's 60 %). Invented, tune from calibration.
 */
export const BJ_WALKUP_SHARE = 0.6;

/**
 * A window with fewer frames than this (the recording starts at the jump) is not judged: no foul, no reason.
 * The old rule needed 4; invented, tune from calibration.
 */
export const BJ_WALKUP_MIN_FRAMES = 5;

/**
 * Did the athlete walk or run up to the take-off place, judged on a sustained share of the window before
 * take-off (rule 2a: never one frame)? The move at a frame is how far forward the ankle then was behind its
 * take-off place; the move of the window is the one that at least BJ_WALKUP_SHARE of the frames reached.
 * @param {{ankX: number[], tMs: number[], takeIdx: number, startAnkX: number, dir: 1|-1, cmPerPx: number,
 *   fromMs?: number|null}} a ankX: the (smoothed) ankle x per frame (px); tMs: the frame times; takeIdx: the
 *   take-off frame; startAnkX: the ankle at take-off (px); dir: the direction of travel; fromMs: the end of the
 *   stand the guide saw (the athlete stood still 1.5 s there): the window runs from it to take-off, and walking
 *   into place before it is not judged. Without it, the BJ_WALKUP_WINDOW_MS before take-off.
 * @returns {{state: "none"|"unsure"|"foul", cm: number}}
 */
export function assessWalkUp({ ankX, tMs, takeIdx, startAnkX, dir, cmPerPx, fromMs = null }) {
  const t0 = tMs[takeIdx];
  const stand = typeof fromMs === "number" && Number.isFinite(fromMs) && fromMs < t0;
  /** @type {number[]} */
  const moved = [];
  for (
    let i = takeIdx - 1;
    i >= 0 && (stand ? tMs[i] >= /** @type {number} */ (fromMs) : t0 - tMs[i] <= BJ_WALKUP_WINDOW_MS);
    i--
  ) {
    const m = (startAnkX - ankX[i]) * dir * cmPerPx;
    if (Number.isFinite(m)) moved.push(m);
  }
  if (moved.length < BJ_WALKUP_MIN_FRAMES) return { state: "none", cm: 0 };
  const cm = pct(moved, 1 - BJ_WALKUP_SHARE);
  if (cm > BJ_WALKUP_REJECT_CM) return { state: "foul", cm };
  if (cm >= BJ_WALKUP_AMBER_CM) return { state: "unsure", cm };
  return { state: "none", cm: Math.max(0, cm) };
}

/**
 * The two feet are read for the landing spread only after the legs have settled: the BJ_LANDING_SETTLE_MS after
 * the landing frame, not from the landing frame itself (reject audit B3b). Own design, invented, tune from
 * calibration (docs/TUNABLES.md).
 */
export const BJ_LANDING_SETTLE_MS = 300;

/**
 * The landing spread is the median over this many frames from the end of the settle (the old window length).
 * Invented, tune from calibration.
 */
export const BJ_LANDING_SPREAD_FRAMES = 12;

/**
 * Fewer frames than this after the settle (the clip ends) and the landing spread is not read at all. Invented,
 * tune from calibration.
 */
export const BJ_LANDING_SPREAD_MIN_FRAMES = 3;

/**
 * A settled landing with the ankles further apart than this (cm) is amber BJ_LANDING_SPREAD_UNSURE, not a foul.
 * The old limit, kept; invented, tune from calibration.
 */
export const BJ_LANDING_SPREAD_LIMIT_CM = 28;

/**
 * The ankle spread at landing, after the settle.
 * @param {{spreadPx: number[], tMs: number[], landIdx: number, cmPerPx: number}} a spreadPx: the (smoothed)
 *   ankle spread per frame
 * @returns {{cm: number}|null} the median spread of the BJ_LANDING_SPREAD_FRAMES frames from the end of the
 *   settle; null when fewer than BJ_LANDING_SPREAD_MIN_FRAMES frames exist after it (not read)
 */
export function landingSpread({ spreadPx, tMs, landIdx, cmPerPx }) {
  let from = landIdx;
  while (from < spreadPx.length && tMs[from] - tMs[landIdx] < BJ_LANDING_SETTLE_MS) from++;
  const v = spreadPx.slice(from, from + BJ_LANDING_SPREAD_FRAMES).filter(x => Number.isFinite(x));
  if (v.length < BJ_LANDING_SPREAD_MIN_FRAMES) return null;
  return { cm: /** @type {number} */ (medianOf(v)) * cmPerPx };
}

// ---- Added after the virtual tests of 27 Dec 2026
// ---------------------------------------------------------------------------------------
/** The feet nearer to the edge of the picture than this share of its width: the landing may be outside. Own design. */
export const BJ_EDGE_SHARE = 0.03;

/**
 * The athlete lost for longer than this (ms) right after the move, or still moving at the last frame, on the
 * outer part of the picture (BJ_EDGE_ZONE): they jumped out of it. Own design.
 */
export const BJ_LOST_MS = 300;

export const BJ_EDGE_ZONE = 0.2;

/**
 * Did the jump leave the picture? Then the last place the feet were seen is not the landing (a 240 cm jump read
 * 71 cm too short, green).
 * @param {{footX: number[], tMs: number[], landIdx: number, dir: 1|-1, frameW: number, moving: boolean}} a
 *   footX: the foremost foot per frame (px); moving: still at jump speed at landIdx
 * @returns {boolean}
 */
export function leftPicture({ footX, tMs, landIdx, dir, frameW, moving }) {
  if (!(frameW > 0)) return false;
  const room = (/** @type {number} */ x) => (dir > 0 ? frameW - x : x) / frameW;
  const after = footX.slice(landIdx, landIdx + 12).filter(Number.isFinite);
  if (after.length && Math.min(...after.map(room)) < BJ_EDGE_SHARE) return true;
  const lost = landIdx >= tMs.length - 2 || tMs[landIdx + 1] - tMs[landIdx] > BJ_LOST_MS;
  return (lost || moving) && room(footX[landIdx]) < BJ_EDGE_ZONE;
}

/**
 * The lower foot this far (cm) above where it stands is in the air: the vertical lift the two-foot check
 * already asks for.
 */
export const BJ_AIR_CM = 2.2;

/**
 * The part of the flight that shows how the athlete took off; in the rest the legs reach for the landing. Own
 * design.
 */
export const BJ_EARLY_FLIGHT = 0.6;

/**
 * The flight inside the fast move, and how far the feet moved on the floor before it. In a run-up the fast move
 * starts with steps, one foot always down; in a jump both feet stay where they are until they leave.
 * @param {{footY: number[], ankX: number[], spreadPx: number[], takeIdx: number, landIdx: number, dir: 1|-1,
 *   cmPerPx: number, floorY: number}} a footY: the row of the lower foot (px, down is +)
 * @returns {{runCm: number, spreadCm: number|null, earlyCm: number}} runCm: along the floor before the flight;
 *   spreadCm: the feet apart in the flight, a median (null: no flight of 3 frames); earlyCm: the widest (90 %) in
 *   the first part of it, BJ_EARLY_FLIGHT: near the landing the legs may open
 */
export function flightOf({ footY, ankX, spreadPx, takeIdx, landIdx, dir, cmPerPx, floorY }) {
  let a = -1;
  let b = -1;
  for (let i = takeIdx; i <= landIdx; i++) {
    if ((floorY - footY[i]) * cmPerPx <= BJ_AIR_CM) continue;
    let j = i;
    while (j + 1 <= landIdx && (floorY - footY[j + 1]) * cmPerPx > BJ_AIR_CM) j++;
    if (j - i > b - a || a < 0) {
      a = i;
      b = j;
    }
    i = j;
  }
  if (a < 0) return { runCm: 0, spreadCm: null, earlyCm: 0 };
  const n = b - a + 1;
  return {
    runCm: Math.max(0, (ankX[Math.max(takeIdx, a - 1)] - ankX[takeIdx]) * dir * cmPerPx),
    spreadCm: n >= 3 ? /** @type {number} */ (medianOf(spreadPx.slice(a, b + 1))) * cmPerPx : null,
    earlyCm: n >= 3 ? pct(spreadPx.slice(a, a + Math.ceil(n * BJ_EARLY_FLIGHT)), 0.9) * cmPerPx : 0,
  };
}

/**
 * The feet this far apart (cm) for a moment in the flight is amber, for half of it a one-foot take-off: the
 * limit the two-foot check already used.
 */
export const BJ_FLIGHT_SPREAD_CM = 38;

/**
 * Falling back later than BJ_STEPBACK_WINDOW_MS, up to this long after the landing (ms), cannot be told from
 * walking back: amber, not a foul. Own design.
 */
export const BJ_LATE_BACK_MS = 3000;

/**
 * A walk back goes on; a fall back ends and the athlete stands there. The feet moving less than this (cm) in
 * the last BJ_LATE_STILL_MS of the time looked at is standing. Own design.
 */
export const BJ_LATE_STILL_CM = 4;

export const BJ_LATE_STILL_MS = 250;

/**
 * @param {{ankX: number[], tMs: number[], landIdx: number, dir: 1|-1, cmPerPx: number}} a
 * @returns {number} how far back the feet went in that time (cm; 0 when they did not, or are still walking)
 */
export function lateStepBack({ ankX, tMs, landIdx, dir, cmPerPx }) {
  const x0 = landingPlace(ankX, tMs, landIdx);
  const t0 = tMs[landIdx];
  const v = /** @type {number[]} */ ([]);
  const at = /** @type {number[]} */ ([]);
  for (let i = landIdx; i < ankX.length && tMs[i] - t0 <= BJ_LATE_BACK_MS; i++)
    if (tMs[i] - t0 > BJ_STEPBACK_WINDOW_MS) {
      v.push((x0 - ankX[i]) * dir * cmPerPx);
      at.push(tMs[i]);
    }
  const end = v.filter((_, k) => at[at.length - 1] - at[k] <= BJ_LATE_STILL_MS);
  const still = end.length > 1 && Math.max(...end) - Math.min(...end) <= BJ_LATE_STILL_CM;
  return !still || v.length < BJ_STEPBACK_MIN_FRAMES / 2 ? 0 : Math.max(0, pct(v, 0.9));
}
