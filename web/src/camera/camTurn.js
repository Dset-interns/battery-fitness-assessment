// The app never turns its screen: it stays upright (portrait) on every page. A phone laid on its side on the stand
// still shows the picture the right way up to the person looking at it (the camera turns with the screen), but the
// camera's frames then hold the world on its side. Everything that measures (the A4 finder, the line finders, the
// pose model) wants the world upright, so each frame is turned by a quarter turn first. Which quarter comes from
// the tilt sensor: the direction of "up" across the screen. Pure: numbers in, numbers out. q is the number of
// clockwise quarter turns that make the camera frame upright (0, 1, 2 or 3).

/**
 * The phone must lie this close to the middle of a new quarter (degrees) before the turn changes, so a phone
 * near 45 degrees does not flip back and forth. Own design; provisional (docs/development/TUNABLES.md).
 */
export const TURN_SWITCH_DEG = 30;

/**
 * Below this share of gravity across the screen the phone lies nearly flat, the direction of up across the
 * screen means nothing, and the last turn is kept. Own design; provisional.
 */
export const TURN_FLAT_MIN = 0.5;

const R = Math.PI / 180;

/** @param {number} a */
const wrap180 = a => {
  a = ((((a + 180) % 360) + 360) % 360) - 180;
  return a === -180 ? 180 : a;
};

/**
 * Up across the screen, from the tilt sensor's beta and gamma (degrees). The earth's up in the phone's own axes
 * is (-cos b sin g, sin b, cos b cos g) (x to the right of the screen, y to its top, z out of the glass); its
 * part across the screen gives the angle.
 * @param {number} beta @param {number} gamma
 * @returns {{ang: number, mag: number}} ang: degrees clockwise from the top of the screen to where up points;
 *   mag: how much of gravity lies across the screen (0..1)
 */
export function screenUp(beta, gamma) {
  const ux = -Math.cos(beta * R) * Math.sin(gamma * R);
  const uy = Math.sin(beta * R);
  return { ang: Math.atan2(ux, uy) / R, mag: Math.hypot(ux, uy) };
}

/**
 * The quarter turn that makes the frame upright, with a margin around the 45 degree borders so it does not flicker.
 * @param {number} beta @param {number} gamma @param {number} prevQ the turn in use now
 * @returns {number} 0..3
 */
export function nextQuarter(beta, gamma, prevQ = 0) {
  if (!Number.isFinite(beta) || !Number.isFinite(gamma)) return prevQ;
  const { ang, mag } = screenUp(beta, gamma);
  if (mag < TURN_FLAT_MIN) return prevQ;
  const need = -ang; // the frame is turned back by the angle up is away from the top of the screen
  const c = ((Math.round(need / 90) % 4) + 4) % 4;
  if (c === prevQ) return prevQ;
  return Math.abs(wrap180(need - 90 * c)) <= TURN_SWITCH_DEG ? c : prevQ;
}

/**
 * The camera's pitch (up = +) and its roll (the turn left over after the quarter turn) in degrees, for any way
 * the phone stands. With the phone upright (q = 0, gamma = 0) the pitch is beta - 90: a phone lying on its back
 * (beta 0) has its back camera looking straight down. Until 23 Dec 2026 the sign was the other way (taken from
 * one check on a rod, which was likely not flat on the wall). Two logs of the A001 settled it: as the phone
 * tilted, the body moved in the picture 12 px a degree the wrong way for the old sign (correlation -0.95, 20
 * frames), and heights read at 6 to 16 degrees spread 8.1 cm with it, 5.5 cm now.
 * @param {number} beta @param {number} gamma @param {number} q
 * @returns {{pitchUp: number, roll: number}}
 */
export function tiltIn(beta, gamma, q = 0) {
  const s = Math.max(-1, Math.min(1, Math.cos(beta * R) * Math.cos(gamma * R)));
  const { ang } = screenUp(beta, gamma);
  return { pitchUp: -Math.asin(s) / R, roll: wrap180(-ang - 90 * q) };
}

/**
 * The same for the camera in use: the front camera looks the other way, so when the back one looks up it looks
 * down, and a lean turns its picture the other way.
 * @param {{pitchUp: number, roll: number}} tilt tiltIn(), for the back camera @param {boolean} front
 */
export const tiltFor = (tilt, front) => (front ? { pitchUp: -tilt.pitchUp, roll: -tilt.roll } : tilt);

/**
 * The size of the upright frame.
 * @param {number} w @param {number} h the camera frame @param {number} q
 */
export const worldSize = (w, h, q) => (q % 2 ? { w: h, h: w } : { w, h });

/**
 * A point of the camera frame (pixels, w x h) in the upright frame.
 * @param {{x: number, y: number}} p @param {number} w @param {number} h @param {number} q
 */
export function toWorld(p, w, h, q) {
  switch (((q % 4) + 4) % 4) {
    case 1:
      return { x: h - p.y, y: p.x };
    case 2:
      return { x: w - p.x, y: h - p.y };
    case 3:
      return { x: p.y, y: w - p.x };
    default:
      return { x: p.x, y: p.y };
  }
}

/**
 * A movement on the screen (dx, dy, pixels) as a movement in the upright picture, which is shown turned back by
 * q quarter turns.
 * @param {number} dx @param {number} dy @param {number} q
 */
export function screenToWorldVec(dx, dy, q) {
  switch (((q % 4) + 4) % 4) {
    case 1:
      return { x: -dy, y: dx };
    case 2:
      return { x: -dx, y: -dy };
    case 3:
      return { x: dy, y: -dx };
    default:
      return { x: dx, y: dy };
  }
}

/**
 * A movement in the upright picture as a movement on the screen (the inverse of screenToWorldVec).
 * @param {number} dx @param {number} dy @param {number} q
 */
export const worldToScreenVec = (dx, dy, q) => screenToWorldVec(dx, dy, (4 - (((q % 4) + 4) % 4)) % 4);
