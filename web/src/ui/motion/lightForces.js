// What the finger does to the light on the home page, as numbers only: it pulls the ribbon, and sends a wave out.
// The ribbon follows late and swings a little when let go, like cloth. Pure: no page, no clock. Own design.

/** At most this many waves at the same time; the oldest makes room. */
export const MAX_WAVES = 4;
/** A wave is gone after this long, s. */
export const WAVE_LIFE_S = 1.6;
/** While the finger moves, it leaves a new wave behind every so many px. */
export const TRAIL_PX = 70;
/** How the pull answers: the higher the first, the quicker; the lower the second, the longer it swings. */
const PULL = Object.freeze({ stiff: 90, damp: 9 });
/** How the ribbon runs after the finger. */
const FOLLOW = Object.freeze({ stiff: 120, damp: 17 });
/** Nothing moves any more below this. */
const REST = 0.004;
/** One step is never longer than this, s: a phone that stops for a moment must not throw the ribbon away. */
const MAX_STEP_S = 1 / 30;

/**
 * @typedef {{x: number, y: number, age: number, power: number}} Wave
 * @typedef {{x: number, y: number, vx: number, vy: number, toX: number, toY: number, pull: number, vPull: number,
 *   down: boolean, waves: Wave[], left: {x: number, y: number}}} Forces x, y: where the ribbon is pulled to, px;
 *   toX, toY: where the finger is; pull: 0 nothing to about 1, a little below 0 while it swings back; left: where
 *   the last wave was left
 */

/** @returns {Forces} */
export const atRest = () => ({
  x: 0,
  y: 0,
  vx: 0,
  vy: 0,
  toX: 0,
  toY: 0,
  pull: 0,
  vPull: 0,
  down: false,
  waves: [],
  left: { x: 0, y: 0 },
});

/** @param {Forces} f @param {number} x @param {number} y @param {number} power */
function wave(f, x, y, power) {
  f.waves.push({ x, y, age: 0, power });
  if (f.waves.length > MAX_WAVES) f.waves.shift();
  f.left = { x, y };
}

/** The finger comes down. @param {Forces} f @param {number} x @param {number} y */
export function touch(f, x, y) {
  if (Math.abs(f.pull) < 0.05) Object.assign(f, { x, y, vx: 0, vy: 0 }); // at rest: it starts under the finger
  Object.assign(f, { toX: x, toY: y, down: true });
  wave(f, x, y, 1);
}

/** The finger moves. @param {Forces} f @param {number} x @param {number} y */
export function drag(f, x, y) {
  if (!f.down) return;
  f.toX = x;
  f.toY = y;
  if (Math.hypot(x - f.left.x, y - f.left.y) > TRAIL_PX) wave(f, x, y, 0.45);
}

/** The finger goes up. @param {Forces} f */
export function letGo(f) {
  f.down = false;
}

/** @param {Forces} f @param {number} seconds since the last picture @returns {boolean} still moving */
export function step(f, seconds) {
  let left = Math.min(Math.max(seconds, 0), 0.1);
  while (left > 0) {
    const s = Math.min(left, MAX_STEP_S / 2);
    left -= s;
    f.vPull += ((f.down ? 1 : 0) - f.pull) * PULL.stiff * s - f.vPull * PULL.damp * s;
    f.pull += f.vPull * s;
    f.vx += (f.toX - f.x) * FOLLOW.stiff * s - f.vx * FOLLOW.damp * s;
    f.vy += (f.toY - f.y) * FOLLOW.stiff * s - f.vy * FOLLOW.damp * s;
    f.x += f.vx * s;
    f.y += f.vy * s;
  }
  for (const w of f.waves) w.age += Math.max(seconds, 0);
  f.waves = f.waves.filter(w => w.age < WAVE_LIFE_S);
  const quiet =
    Math.abs(f.pull) < REST && Math.abs(f.vPull) < REST * 5 && !f.waves.length && Math.hypot(f.vx, f.vy) < 1;
  if (quiet && !f.down) f.pull = f.vPull = f.vx = f.vy = 0;
  return f.down || !quiet;
}
