// Height, one camera frame: is the athlete standing right, and if so how tall are they on this frame.
// The A4 sheet on the wall is the only scale (owner decision 23 Dec 2026). With no sheet set there is no reading: the assessor sets the sheet,
// or enters the height by hand. The old ways (150 cm sticky note, wall mark, tape, a guess from a fixed 2.5 m distance) are gone.
//
// Moved from evalHeight in ios/iphone-pwa/index.html (its A4 path, "Mode B"), with the same checks and limits. Every limit below is the value
// that function used; none is measured (docs/TUNABLES.md, Height).
// Pure: landmarks, mask and numbers in, a frame out. The page gives the previous frame (for "stand still") and the floor row; nothing here
// reads a clock, a sensor or the page.
import { P, vis, dist2D, angleDeg } from "../../core/geometry.js";
import { fail } from "../../core/result.js";
import { renderReason } from "../../core/reasons.js";
import { vertexSearchWindow, selectVertex, maskTopInBand } from "../../measure/heightVertex.js";
import { heightCue } from "./heightText.js";

/** Landmarks that must be seen: nose, shoulders, hips, knees, ankles (MediaPipe pose numbering). */
export const REQUIRED_LANDMARKS = [0, 11, 12, 23, 24, 25, 26, 27, 28];
/** Shoulders narrower than this share of the torso: the athlete is turned sideways. Provisional (from evalHeight). */
export const FACE_CAMERA_MIN = 0.25;
/** Standing straight: knee angle, hip angle (degrees) and hip-to-ankle drop (times the torso). Provisional (from evalHeight). */
export const UPRIGHT_KNEE_DEG = 155, UPRIGHT_HIP_DEG = 152, UPRIGHT_LEG_TORSO = 1.2;
/** Head top this close to the top edge (share of the picture height): cut off. Provisional (from evalHeight). */
export const HEAD_EDGE = 0.008;
/** Moved between two frames: the head top by more than this share of the height, or the shoulders by more than this share of the width. Provisional. */
export const STILL_DY = 0.012, STILL_DX = 0.015;
/** Feet on the bottom edge (share of the picture height). Provisional (from evalHeight). */
export const FEET_EDGE = 0.992;
/** Body shorter than this share of the picture: too far. Provisional (from evalHeight). */
export const MIN_BODY_SHARE = 0.28;
/** Shoulders off the ankles sideways by more than this share of the body: leaning. Provisional (from evalHeight). */
export const LEAN_MAX = 0.14;
/** The mask's foot end is followed at most this far below the heel landmark (share of the picture height). Provisional (from evalHeight). */
export const SOLE_MASK_BELOW = 0.08;
/** A floor row is taken as the ground when it lies from this far above to this far below the heel landmark (shares of the height). Provisional. */
export const FLOOR_ABOVE = 0.04, FLOOR_BELOW = 0.10;
/** The typical phone lens across the long side: 34.61 mm sensor over 25.4 mm (35 mm equivalent), as levelScale.js. */
export const VFOV_PORTRAIT = 34.61 / 25.4, VFOV_LANDSCAPE = 25.96 / 25.4;

/** @typedef {{x: number, y: number}} Pt */
/** @typedef {{data: ArrayLike<number>, w: number, h: number, thr: number}} Mask */
/** @typedef {{cmPerPx: number}} Scale */
/** @typedef {{vertexY: number, shX: number}} Prev */

/** @param {Pt} a @param {Pt} b @returns {Pt} */
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

/**
 * The lowest row of the person mask between two columns, searched upward from yTo to yFrom (picture px): where the feet end on the floor.
 * A row counts when 2 or more of its pixels are person. Null with no mask or no such row. (Moved from index.html.)
 * @param {Mask|null} mask @param {number} W @param {number} H @param {number} x0 @param {number} x1 @param {number} yFrom @param {number} yTo
 * @returns {number|null}
 */
export function maskFeetBottomY(mask, W, H, x0, x1, yFrom, yTo) {
  if (!mask) return null;
  const sx = mask.w / W, sy = mask.h / H;
  const c0 = Math.max(0, Math.floor(x0 * sx)), c1 = Math.min(mask.w - 1, Math.ceil(x1 * sx));
  const r0 = Math.max(0, Math.floor(yFrom * sy)), r1 = Math.min(mask.h - 1, Math.ceil(yTo * sy));
  for (let r = r1; r >= r0; r--) {
    let n = 0;
    for (let c = c0; c <= c1; c++) if (mask.data[r * mask.w + c] >= mask.thr && ++n >= 2) return (r + 1) / sy;
  }
  return null;
}

/**
 * One frame of the Height test.
 * @param {{lm: any[], mask: Mask|null, W: number, H: number, scale: Scale|null, prev: Prev|null, floorY: number|null, lang: string, still?: {dy: number, dx: number}}} a
 *   scale: the A4 sheet's scale on the wall (cm per picture px), null when no sheet is set;
 *   prev:  the head top and shoulder column of the previous frame that got that far, null at the start;
 *   floorY: a floor row found in the picture recently, or null;
 *   still: the stand-still limits when field tuning (src/core/tuning.js) changed them, else STILL_DY and STILL_DX.
 * @returns {{ev: Record<string, any>, prev: Prev|null}}  the frame, and what to pass as `prev` next time
 */
export function evalHeightFrame({ lm, mask, W, H, scale, prev, floorY, lang, still }) {
  const p = (/** @type {number} */ i) => P(lm, i, W, H);
  const say = (/** @type {string} */ code, /** @type {Record<string, any>} */ extra = {}) =>
    fail(heightCue(code, lang), renderReason({ code }, lang === "hi" ? "hi" : "en"), { gate: code, ...extra });

  if (!scale || !(scale.cmPerPx > 0)) return { ev: say("GATE_A4_MARKER"), prev };
  for (const i of REQUIRED_LANDMARKS) if (!vis(lm, i, 0.40)) return { ev: say("GATE_STEP_INTO_VIEW_BODY"), prev };

  const shMid = mid(p(11), p(12));
  const hasHips = vis(lm, 23, 0.35) && vis(lm, 24, 0.35);
  const hipMid = hasHips ? mid(p(23), p(24)) : { x: shMid.x, y: shMid.y + Math.abs(p(11).x - p(12).x) * 1.32 };
  const hasAnkles = vis(lm, 27, 0.38) && vis(lm, 28, 0.38);
  const anMid = hasAnkles ? mid(p(27), p(28)) : { x: shMid.x, y: Math.min(H - 5, hipMid.y + (hipMid.y - shMid.y) * 1.48) };
  const torsoPx = Math.max(H * 0.08, dist2D(shMid, hipMid));

  if (Math.abs(p(11).x - p(12).x) < FACE_CAMERA_MIN * torsoPx) return { ev: say("GATE_FACE_CAMERA"), prev };

  if (hasAnkles) {
    const kneeMin = Math.min(angleDeg(p(23), p(25), p(27)), angleDeg(p(24), p(26), p(28)));
    const hipAng = angleDeg(shMid, hipMid, mid(p(25), p(26)));
    const legDropPx = hasHips ? (anMid.y - hipMid.y) : Infinity;
    if (kneeMin < UPRIGHT_KNEE_DEG || hipAng < UPRIGHT_HIP_DEG || legDropPx < UPRIGHT_LEG_TORSO * torsoPx) return { ev: say("GATE_NOT_UPRIGHT", { gateParams: { kneeDeg: kneeMin } }), prev };
  }

  // Head top: the top of the person mask above the head (measured), else the estimate above the eyes (src/measure/heightVertex.js)
  const eyesSeen = vis(lm, 2, 0.35) && vis(lm, 5, 0.35);
  const eyeY = eyesSeen ? (p(2).y + p(5).y) / 2 : p(0).y;
  const headNeckPx = Math.max(H * 0.025, shMid.y - eyeY);
  const rawLegTorsoPx = hasAnkles ? (anMid.y - shMid.y) : (torsoPx * 2.48);
  const anatomicalLegTorsoPx = Math.max(rawLegTorsoPx, headNeckPx * 7.35, torsoPx * 2.42);
  const crownOffsetPx = 0.50 * (0.62 * headNeckPx) + 0.50 * (0.075 * anatomicalLegTorsoPx);
  let maskTopY = null;
  if (mask) {
    const headIds = [0, 2, 5, 7, 8].filter(i => vis(lm, i, 0.35));
    const cx = headIds.reduce((s, i) => s + p(i).x, 0) / headIds.length;
    const earW = (vis(lm, 7, 0.35) && vis(lm, 8, 0.35)) ? Math.abs(p(7).x - p(8).x) : Math.abs(p(11).x - p(12).x) * 0.42;
    const halfBand = Math.max(earW * 0.55, W * 0.022);
    const win = vertexSearchWindow(eyeY, crownOffsetPx);
    maskTopY = maskTopInBand(mask, W, H, cx, halfBand, win.yStart, win.yEnd);
  }
  const { vertexY, vertexSource, estimateY: vertexEstimateY } = selectVertex({ eyeY, crownOffsetPx, maskTopY });
  if (vertexY <= H * HEAD_EDGE) return { ev: say("GATE_HEAD_CUT_OFF", { vertexY }), prev };

  const headRoll = (vis(lm, 7, 0.35) && vis(lm, 8, 0.35))
    ? Math.abs(Math.atan2(p(8).y - p(7).y, Math.abs(p(8).x - p(7).x) + 1e-6) * 180 / Math.PI)
    : null;      // ears not seen: the roll is unknown (HEIGHT_HEAD_ROLL_UNVERIFIED)

  const next = { vertexY, shX: shMid.x };
  const sdy = still ? still.dy : STILL_DY, sdx = still ? still.dx : STILL_DX;
  if (prev && (Math.abs(vertexY - prev.vertexY) > H * sdy || Math.abs(shMid.x - prev.shX) > W * sdx)) return { ev: say("GATE_HOLD_STILL", { vertexY }), prev: next };

  // Sole: the heels (plus 2 % of the head and neck), then the mask's foot end below them, then a floor row near them
  let rawSoleY;
  if (vis(lm, 29, 0.35) && vis(lm, 30, 0.35)) rawSoleY = Math.min(H - 1, 0.5 * (p(29).y + p(30).y) + 0.02 * headNeckPx);
  else if (vis(lm, 29, 0.35) || vis(lm, 30, 0.35)) rawSoleY = Math.min(H - 1, (vis(lm, 29, 0.35) ? p(29).y : p(30).y) + 0.02 * headNeckPx);
  else rawSoleY = Math.min(H - 1, anMid.y + 0.10 * headNeckPx);
  const soleLmY = rawSoleY;
  const fx = [29, 30, 27, 28].filter(i => vis(lm, i, 0.35)).map(i => p(i).x);
  const soleMaskY = fx.length ? maskFeetBottomY(mask, W, H, Math.min(...fx) - 0.06 * W, Math.max(...fx) + 0.06 * W, rawSoleY - 0.01 * H, rawSoleY + SOLE_MASK_BELOW * H) : null;
  if (soleMaskY !== null && soleMaskY > rawSoleY) rawSoleY = Math.min(H - 1, soleMaskY);
  let soleFloorY = null;
  if (floorY !== null && Number.isFinite(floorY) && floorY >= soleLmY - FLOOR_ABOVE * H && floorY <= soleLmY + FLOOR_BELOW * H) { soleFloorY = floorY; rawSoleY = Math.min(H - 1, floorY); }

  // Feet hidden by a table: the legs too short for the torso, or (feet not plainly seen) the soles far above where the body says they are
  const visibleLegPx = anMid.y - hipMid.y;
  const soleFromHips = vertexY + (hipMid.y - vertexY) / 0.470;
  const soleFromTorso = shMid.y + anatomicalLegTorsoPx + 0.08 * headNeckPx;
  const anatomicalSoleY = hasHips ? (0.55 * soleFromHips + 0.45 * soleFromTorso) : soleFromTorso;
  const feetPlainlySeen = vis(lm, 27, 0.7) && vis(lm, 28, 0.7) && vis(lm, 29, 0.35) && vis(lm, 30, 0.35);
  if (visibleLegPx < 1.28 * torsoPx || (!feetPlainlySeen && (anatomicalSoleY - rawSoleY) > 0.30 * torsoPx)) return { ev: say("GATE_FEET_BLOCKED", { soleY: rawSoleY, vertexY }), prev: next };
  if (rawSoleY >= H * FEET_EDGE) return { ev: say("GATE_FEET_CUT_OFF", { soleY: rawSoleY, vertexY }), prev: next };

  const soleY = rawSoleY, bodyPx = soleY - vertexY;
  const fPx = H / (H >= W ? VFOV_PORTRAIT : VFOV_LANDSCAPE);
  const estDistM = (fPx * scale.cmPerPx) / 100;
  if (bodyPx < H * MIN_BODY_SHARE) return { ev: say("TOO_FAR", { soleY, vertexY, estDistM, distanceError: "TOO_FAR" }), prev: next };
  if (Math.abs(shMid.x - anMid.x) > LEAN_MAX * bodyPx) return { ev: say("GATE_LEANING", { soleY, vertexY, estDistM }), prev: next };

  const cm = bodyPx * scale.cmPerPx;
  return {
    ev: {
      postureOk: true, bodyPx: Math.round(bodyPx), vertexY, soleY: Math.min(H - 4, soleY), estDistM, vertexSource, vertexEstimateY, eyesSeen,
      cm, cmPerPx: scale.cmPerPx, calibMethod: "a4", soleLmY, soleFloorY, soleMaskY, noseY: p(0).y, headRoll, postureVerified: hasAnkles && hasHips,
      liveMetric: `${cm.toFixed(1)} cm`, reason: heightCue("MEASURING", lang),
    },
    prev: next,
  };
}
