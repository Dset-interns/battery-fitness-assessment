// Where the middle fingertip is in the Sit and Reach, from the hand's two points and the body outline.
//
// The outline also holds the athlete's own legs and feet. The old search took the farthest outline point in a
// circle around the hand, so a short reach got the shin (8 to 9 cm too long) and a reach near the foot fell back
// to the knuckle (9 cm too short), both green (virtual tests of 27 Dec 2026). Here the outline is followed from
// the knuckle straight on in the hand's own direction to where it ends. When it ends on the foot or leg, or runs
// on past any finger, the outline cannot tell the finger from the leg: the tip is then worked out from the size of
// the hand and marked "estimated" (the scorer makes that amber).
//
// Pure: no DOM, no clock.
import { distToSegment } from "../../shared/geometry.js";

/**
 * Knuckle to fingertip as a share of wrist to knuckle, in the picture. The pose model's "index" point is a
 * knuckle (MediaPipe names it so). Own design, to be tuned against a tape on real hands.
 */
export const FINGER_SHARE = 0.9;

/** The outline may run on for this many finger lengths; further it is not a finger any more. Own design. */
export const FINGER_MAX_RUN = 1.6;

/** How far sideways the path may move in all, as a share of the finger length: about 15 degrees. Own design. */
export const FINGER_SIDE = 0.27;

/**
 * Closer to the heel-toe or ankle-toe line than this share of the foot length is "on the foot" (the zone the
 * old search left out).
 */
export const FOOT_ZONE = 0.35;

/**
 * Closer to the thigh or shin line than this share of the hip-to-ankle length is "on the leg" (a shin seen from
 * the side is about 10 cm thick on a 75 cm leg). Own design.
 */
export const LEG_ZONE = 0.07;

/** @typedef {{x: number, y: number}} Pt */
/** @typedef {{data: ArrayLike<number>, w: number, h: number, thr: number}} Mask */

/**
 * @param {Mask|null|undefined} mask @param {number} W @param {number} H
 * @param {{wrist: Pt, knuckle: Pt, hip: Pt, knee: Pt, ankle: Pt, heel: Pt, toe: Pt, u: Pt}} p picture px; u:
 *   the unit vector from the hip to the ankle
 * @returns {{x: number, y: number, source: "mask"|"estimated"}}
 */
export function findFingertip(mask, W, H, { wrist, knuckle, hip, knee, ankle, heel, toe, u }) {
  let dx = knuckle.x - wrist.x;
  let dy = knuckle.y - wrist.y;
  const hand = Math.hypot(dx, dy);
  if (hand < 1 || dx * u.x + dy * u.y <= 0) {
    dx = u.x;
    dy = u.y;
  } else {
    dx /= hand;
    dy /= hand;
  } // a hand that points back at the body says nothing: along the leg
  const finger = Math.max(hand * FINGER_SHARE, 1);
  const guess = { x: knuckle.x + dx * finger, y: knuckle.y + dy * finger, source: /** @type {const} */ ("estimated") };
  if (!mask) return guess;
  const on = (/** @type {number} */ x, /** @type {number} */ y) => {
    const c = Math.floor((x * mask.w) / W);
    const r = Math.floor((y * mask.h) / H);
    return c >= 0 && r >= 0 && c < mask.w && r < mask.h && mask.data[r * mask.w + c] > mask.thr;
  };
  if (!on(knuckle.x, knuckle.y)) return guess;
  const step = (0.5 * W) / mask.w;
  const most = finger * FINGER_MAX_RUN;
  // Followed step by step. A finger is not exactly in line with the back of the hand, so the path may move
  // sideways a little to stay on it (FINGER_SIDE of the finger length in all).
  const side = FINGER_SIDE * finger;
  const px = (/** @type {number} */ d, /** @type {number} */ o) => ({
    x: knuckle.x + dx * d - dy * o,
    y: knuckle.y + dy * d + dx * o,
  });
  const isOn = (/** @type {number} */ d, /** @type {number} */ o) => {
    const q = px(d, o);
    return on(q.x, q.y);
  };
  let s = 0;
  let off = 0;
  while (s <= most) {
    const d = s + step;
    let next = /** @type {number|null} */ (null);
    for (let k = 0; k * step <= 2 * side && next === null; k++)
      for (const o of [off + k * step, off - k * step])
        if (Math.abs(o) <= side && isOn(d, o)) {
          next = o;
          break;
        }
    if (next === null) break;
    off = next;
    s = d;
  }
  if (s > most) return guess;
  const { x, y } = px(s, off);
  const foot = FOOT_ZONE * Math.max(Math.hypot(toe.x - heel.x, toe.y - heel.y), 1);
  const leg = LEG_ZONE * Math.hypot(ankle.x - hip.x, ankle.y - hip.y);
  const covered =
    distToSegment(x, y, heel, toe) < foot ||
    distToSegment(x, y, ankle, toe) < foot ||
    distToSegment(x, y, hip, knee) < leg ||
    distToSegment(x, y, knee, ankle) < leg;
  return covered ? guess : { x, y, source: "mask" };
}
