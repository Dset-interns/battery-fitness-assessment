// Vertical jump: what the guide needs to know of one frame.
import { angleDeg } from "../../shared/geometry.js";
import { SIDE_ON_MAX_SHOULDER_RATIO } from "../shared/sideOn.js";

/**
 * Head and feet are inside the picture when the nose is under this share of it and the feet over that one. Own
 * design.
 */
export const HEAD_ROOM = 0.03;

export const FEET_EDGE = 0.985;

/** Room needed over the head for the raised hand (share of the height) and a jump (cm). Only a hint. Own design. */
export const ROOM_ARM = 0.3;

export const ROOM_JUMP_CM = 50;

/**
 * Nose to sole in the picture as a share of head to sole, side-on: 0.854, 0.863 and 0.874 in three recordings
 * of one person (28 Dec 2026). Only for the lines on the screen; the result is read from the outline.
 */
export const NOSE_TO_SOLE = 0.86;

const vis = (/** @type {any} */ lm, /** @type {number} */ i, m = 0.4) => !!lm[i] && (lm[i].visibility ?? 0) >= m;

/**
 * One reading of the body for the guide, from the raw pose points (normalised x, y) of the athlete. The side
 * nearer to the camera is the one with the clearer points; the far side is hidden behind it when the athlete
 * stands side-on, so nothing here needs both.
 * @param {Array<{x: number, y: number, visibility?: number}>} lm
 * @param {number} W picture width in px @param {number} H picture height in px
 * @returns {{present: boolean, sideOn: boolean|null, sideRatio: number|null, armUp: boolean, tipY: number|null,
 *   wristY?: number|null, heelRaisePx: number|null, footY: number|null, bodyPx: number|null, hipX?: number|null,
 *   hipY?: number|null, elbowDeg?: number|null, armPx?: number|null, handNear?: boolean|null, whole?: boolean,
 *   noseY?: number|null, soleY?: number|null}}
 */
export function jumpSample(lm, W, H) {
  const none = {
    present: false,
    sideOn: null,
    sideRatio: null,
    armUp: false,
    tipY: null,
    wristY: null,
    heelRaisePx: null,
    footY: null,
    bodyPx: null,
    hipX: null,
    hipY: null,
    elbowDeg: null,
    armPx: null,
    handNear: null,
    whole: false,
    noseY: null,
    soleY: null,
  };
  if (!lm || lm.length < 33) return none;
  const side = [
    [11, 13, 15, 19, 23, 27, 29, 31],
    [12, 14, 16, 20, 24, 28, 30, 32],
  ];
  const score = (/** @type {number[]} */ ids) => ids.reduce((s, i) => s + (lm[i]?.visibility ?? 0), 0) / ids.length;
  const near = score([11, 23, 25, 27]) >= score([12, 24, 26, 28]) ? side[0] : side[1];
  const [sh, , , , hip, ankI, heel, toe] = near;
  if (!vis(lm, sh, 0.45) || !vis(lm, hip, 0.45) || !vis(lm, ankI, 0.45)) return none;
  const Y = (/** @type {number} */ i) => lm[i].y * H;
  const bodyPx = Math.max(H * 0.22, Y(ankI) - Y(sh));
  const dx = Math.abs(lm[11].x - lm[12].x) * W;
  const shMidY = ((lm[11].y + lm[12].y) / 2) * H;
  const hipMidY = ((lm[23].y + lm[24].y) / 2) * H;
  const dy = Math.abs(hipMidY - shMidY);
  const torso = Math.hypot(((lm[11].x + lm[12].x) / 2 - (lm[23].x + lm[24].x) / 2) * W, dy);
  const sideRatio = torso > 1 ? dx / torso : null;
  const sideOn = sideRatio === null ? null : sideRatio <= SIDE_ON_MAX_SHOULDER_RATIO;
  // The raised arm may be either: side-on to the wall the dominant arm is usually the one nearer the wall, behind
  // the body from the camera, so its points are less clear (visibility from 0.3). The higher raised fingertip is
  // the one used.
  // is the raised hand on the side of the body nearer to the phone? It looks bigger there
  // (src/tests/shared/standingSize.js)
  let handNear = /** @type {boolean|null} */ (null);
  let tipY = /** @type {number|null} */ (null);
  let wristY = /** @type {number|null} */ (null);
  let elbowDeg = /** @type {number|null} */ (null);
  // wristY: the wrist of the same arm, a bigger and steadier point than the fingertip, used only to tell whether
  // the hand is still
  let armPx = /** @type {number|null} */ (null);
  for (const [shI, wrI, ixI, elI] of [
    [11, 15, 19, 13],
    [12, 16, 20, 14],
  ]) {
    if (!vis(lm, wrI, 0.3) || !vis(lm, ixI, 0.3)) continue;
    if (Y(wrI) < Y(shI) - 0.22 * bodyPx && (tipY === null || Y(ixI) < tipY)) {
      tipY = Y(ixI);
      wristY = Y(wrI);
      handNear = shI === sh;
      armPx = Y(shI) - Y(ixI); // the raised arm from the shoulder to the fingertip, up the picture
      const q = (/** @type {number} */ i) => ({ x: lm[i].x * W, y: lm[i].y * H });
      // is this arm stretched? null: its elbow was not seen
      elbowDeg = vis(lm, elI, 0.3) ? angleDeg(q(shI), q(elI), q(wrI)) : null;
    }
  }
  const heelRaisePx = vis(lm, heel, 0.4) && vis(lm, toe, 0.4) ? Y(toe) - Y(heel) : null;
  const noseY = vis(lm, 0, 0.3) ? Y(0) : null;
  const soleY = Math.max(...[29, 30, 31, 32].map(Y));
  // head and feet both inside the picture
  const whole = noseY !== null && noseY > HEAD_ROOM * H && soleY < FEET_EDGE * H;
  return {
    present: true,
    handNear,
    whole,
    noseY,
    soleY,
    sideOn,
    sideRatio,
    armUp: tipY !== null,
    tipY,
    wristY,
    heelRaisePx,
    footY: Y(ankI),
    bodyPx,
    hipX: ((lm[23].x + lm[24].x) / 2) * W,
    hipY: Y(hip),
    elbowDeg,
    armPx,
  };
}
