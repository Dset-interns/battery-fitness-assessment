// Height: the floor under the heels, worked out from the toes. The body model's heel point is hidden behind the foot from the front, and it is not at one fixed height above the floor:
// in 80 logged frames of four sessions of one student (23 and 24 Dec 2026, A001) it lay 3.3 and 2.0 cm above the floor with the camera looking down at the feet by 18 degrees, 0.2 cm at 25
// and 3.5 cm BELOW it at 29. A fixed 3 cm then adds about 6 cm to the height. The toes are in plain sight and touch the floor a foot's length from the wall.
// Saved with each attempt only; the result still uses the fixed 3 cm. Put back into those frames, this floor took the 29 degree session from 161.7 to 157.4 cm and the 25 degree one
// from 147.9 to 145.8 (height given as 152), so it is part of the error and not proven as a correction.
// Pure: numbers in, numbers out.
import { focalPx } from "../../core/levelScale.js";
import { HEAD_FRONT_CM, HEEL_FRONT_CM, heelPoint } from "./heightFrame.js";

/** A foot is about this share of the body's height; the height from the heel to the nose times NOSE_TO_BODY stands for the body here. Estimates, not measured on our students. */
export const FOOT_SHARE = 0.15, NOSE_TO_BODY = 1.1;
/** The heel point may be this far below or above the floor (cm); outside it the outline of the feet is not trusted. Own design: the logged frames ran from -4.5 to about 5. */
export const HEEL_GAP_MIN_CM = -8, HEEL_GAP_MAX_CM = 8;
/** The middle of this many frames is saved (about 3 s). Own design. */
export const HEEL_GAP_FRAMES = 45;

/**
 * The heel point's height above the floor (cm, below = -), for a student whose heels touch the wall. Null when it cannot be worked out.
 * @param {{lm: any[], toeY: number|null, pitchUp: number|null, cmPerPx: number, W: number, H: number}} a  toeY: the row where the feet's outline ends
 * @returns {number|null}
 */
export function heelGapCm({ lm, toeY, pitchUp, cmPerPx, W, H }) {
  const heel = heelPoint(lm, W, H);
  if (!heel || !lm[0] || toeY === null || pitchUp === null || !Number.isFinite(toeY) || !Number.isFinite(pitchUp) || !(cmPerPx > 0)) return null;
  const f = focalPx(W, H), wall = f * cmPerPx + (HEAD_FRONT_CM + HEEL_FRONT_CM) / 2, foot = FOOT_SHARE * NOSE_TO_BODY * (heel.y - lm[0].y * H) * cmPerPx, a = pitchUp * Math.PI / 180;
  const toe = Math.tan(Math.atan((toeY - H / 2) / f) - a);      // how far down the toes are seen from the level, per cm away
  if (!(toe > 0) || !(foot > 0) || !(wall > 2 * foot)) return null;
  const floorY = H / 2 + f * Math.tan(Math.atan(toe * (wall - foot) / (wall - HEEL_FRONT_CM)) + a), gap = (floorY - heel.y) * cmPerPx;
  return gap >= HEEL_GAP_MIN_CM && gap <= HEEL_GAP_MAX_CM ? gap : null;
}

/** Keeps the last frames' gaps and gives their middle value; null until there are three. @returns {{add: (gap: number|null) => number|null}} */
export function createHeelGap() {
  /** @type {number[]} */ let last = [];
  return {
    add(gap) { if (gap !== null) last = [...last, gap].slice(-HEEL_GAP_FRAMES); return last.length < 3 ? null : [...last].sort((x, y) => x - y)[last.length >> 1]; },
  };
}
