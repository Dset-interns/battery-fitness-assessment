// The size of the vertical jump from the athlete's own measured height: no sheet, no wall. Standing side-on, the
// top of the head and the floor under the feet give, with the phone's tilt and the lens, how far the athlete is
// from the phone. The two lines (standing reach, jump reach) are then put at the distance of the raised hand. The
// near foot and the raised hand are not in the middle of the body: seen from about 2.3 m, 10 cm nearer reads about
// 4 % bigger, so both places are allowed for. Pure: rows of the picture (px, down is +) in, cm out.
import { median } from "../../shared/numeric.js";

/**
 * Standing side-on, as shares of the height, toward the phone from the middle of the body: the outer edge of
 * the near foot (where the outline ends on the floor), the middle of that foot (the model's heel and toe
 * points). Own design: feet a hand's breadth apart. First five recordings, one person, 28 Dec 2026: outline and
 * joints then give the same distance within 1 % (3 % apart without it).
 */
export const FOOT_EDGE = 0.076;
export const FOOT_MID = 0.049;

/** The heel and toe points lie this far over the floor (cm). Own design. */
export const JOINT_OVER_FLOOR_CM = 1.5;

/**
 * The raised hand is this share of the height beside the middle of the body, on the side of its shoulder (half
 * the distance of the shoulder joints is about 0.11; the arm leans in when it is stretched up). Own design, not
 * checked with a tape: 5 cm of it are 2 % of the jump.
 */
export const HAND_SIDE = 0.08;

/** Outline and joints may give distances this far apart (share); more, and the size is not sure. Own design. */
export const SIZE_AGREE = 0.04;

/**
 * A standing picture counts when the ankles are within this many cm of where they are at the standing reach,
 * and the knee is at least this straight (degrees). Own design.
 */
export const STAND_SPOT_CM = 3;
export const STAND_KNEE_DEG = 160;

/** At least so many standing pictures must be read; so many are looked at. Own design. */
export const STANDS_MIN = 3;
export const STANDS_LOOK = 8;

/**
 * How far down a row looks for each cm ahead, in a level camera.
 * @param {number} y
 * @param {{pitchUpDeg: number, fPx: number, H: number}} cam
 */
export const downAt = (y, { pitchUpDeg, fPx, H }) =>
  Math.tan(Math.atan((y - H / 2) / fPx) - (pitchUpDeg * Math.PI) / 180);

/**
 * @param {Array<{headY: number, soleY: number|null, jointY: number}>} stands the standing pictures: top of the
 *   head, lower end of the outline, lowest heel or toe point
 * @param {{heightCm: number, pitchUpDeg: number|null, fPx: number, H: number}} o
 * @returns {{distCm: number, camHeightCm: number, offPct: number|null, n: number, sure: boolean, cmPerPx:
 *   number, gapCm: (lowY: number, highY: number, handNear: boolean|null) => number}|null}
 */
export function sizeFromStands(stands, { heightCm, pitchUpDeg, fPx, H }) {
  if (stands.length < STANDS_MIN || !(heightCm > 0) || !(fPx > 0)) return null;
  const cam = { pitchUpDeg: pitchUpDeg ?? 0, fPx, H };
  const far = (
    /** @type {number} */ head,
    /** @type {number} */ foot,
    /** @type {number} */ side,
    /** @type {number} */ over,
  ) => {
    const a = downAt(head, cam);
    const b = downAt(foot, cam);
    return b > 0.02 && b > a ? (heightCm - over + side * heightCm * b) / (b - a) : null;
  }; // the foot stands `side` nearer than the head
  const num = (/** @type {Array<number|null>} */ v) => {
    const f = v.filter(/** @returns {x is number} */ x => x !== null);
    return f.length >= STANDS_MIN ? median(f) : null;
  };
  const edge = num(stands.map(s => (s.soleY === null ? null : far(s.headY, s.soleY, FOOT_EDGE, 0))));
  const joints = num(stands.map(s => far(s.headY, s.jointY, FOOT_MID, JOINT_OVER_FLOOR_CM)));
  const Z = edge ?? joints;
  if (Z === null) return null;
  const off = edge !== null && joints !== null ? joints / edge - 1 : null;
  const foot = median(stands.map(s => s.jointY));
  return {
    distCm: Z,
    camHeightCm: (Z - FOOT_MID * heightCm) * downAt(foot, cam),
    offPct: off === null ? null : Math.round(off * 1000) / 10,
    n: stands.length,
    sure: off !== null && Math.abs(off) <= SIZE_AGREE && pitchUpDeg !== null,
    cmPerPx: Z / fPx,
    gapCm: (lowY, highY, handNear) =>
      (Z - (handNear === null ? 0 : handNear ? 1 : -1) * HAND_SIDE * heightCm) *
      (downAt(lowY, cam) - downAt(highY, cam)),
  };
}
