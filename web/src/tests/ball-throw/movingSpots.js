// Finds small things that move in a picture: the ball in flight.

/** @typedef {import("../shared/sidePicture.js").Pic} Pic */

// The moving things of about a ball's size in one picture of a recording: what differs from the picture a little
// before AND from the one a little after is there only now. A ball in the air has moved on by more than its own
// size by then; the room, a slow shadow and a person standing still have not. Pure: pictures are {data: RGBA
// bytes, w, h}.

/**
 * A colour has to differ by this much (0 to 255); a spot fills at least this share of its box, and is at most
 * so many times longer than wide (a fast ball smears); so many spots at most are kept. Own design.
 */
export const MOVES = 24;
export const FILLS = 0.4;
export const LONG = 3;
export const SPOTS_MOST = 14;

/**
 * @param {Pic} cur @param {Pic} before @param {Pic|null} after null: against one picture only
 * @param {{least: number, most: number, box?: {x0: number, x1: number, y0: number, y1: number}}} o least, most:
 *   the ball's width, px; box: where to look
 * @returns {Array<{x: number, y: number, size: number}>} the middle and the width (of a round spot of the same
 *   area), px; the likeliest size first
 */
export function movingSpots(cur, before, after, { least, most, box }) {
  const W = cur.w;
  const x0 = Math.max(0, Math.floor(box ? box.x0 : 0));
  const x1 = Math.min(W, Math.ceil(box ? box.x1 : W));
  const y0 = Math.max(0, Math.floor(box ? box.y0 : 0));
  const y1 = Math.min(cur.h, Math.ceil(box ? box.y1 : cur.h));
  const w = x1 - x0;
  const h = y1 - y0;
  if (w < 3 || h < 3) return [];
  const on = new Uint8Array(w * h);
  const a = cur.data;
  const b = before.data;
  const c = after && after.data;
  const off = (/** @type {Uint8ClampedArray|Uint8Array} */ q, /** @type {number} */ i) =>
    Math.max(Math.abs(a[i] - q[i]), Math.abs(a[i + 1] - q[i + 1]), Math.abs(a[i + 2] - q[i + 2])) > MOVES;
  for (let y = 0; y < h; y++)
    for (let x = 0, i = 4 * ((y + y0) * W + x0); x < w; x++, i += 4)
      if (off(b, i) && (!c || off(c, i))) on[y * w + x] = 1;
  const out = /** @type {Array<{x: number, y: number, size: number}>} */ ([]);
  const todo = [];
  const lo = ((0.4 * Math.PI) / 4) * least * least;
  const hi = ((2.5 * Math.PI) / 4) * most * most;
  for (let s = 0; s < w * h; s++) {
    if (on[s] !== 1) continue;
    on[s] = 2;
    todo.push(s);
    let n = 0;
    let sx = 0;
    let sy = 0;
    let l = w;
    let r = 0;
    let t = h;
    let u = 0;
    while (todo.length) {
      const k = /** @type {number} */ (todo.pop());
      const x = k % w;
      const y = (k - x) / w;
      n++;
      sx += x;
      sy += y;
      if (x < l) l = x;
      if (x > r) r = x;
      if (y < t) t = y;
      if (y > u) u = y;
      for (let j = Math.max(0, y - 1); j <= Math.min(h - 1, y + 1); j++)
        for (let i = Math.max(0, x - 1); i <= Math.min(w - 1, x + 1); i++) {
          const q = j * w + i;
          if (on[q] === 1) {
            on[q] = 2;
            todo.push(q);
          }
        }
    }
    const bw = r - l + 1;
    const bh = u - t + 1;
    if (
      n < lo ||
      n > hi ||
      n < FILLS * bw * bh ||
      Math.max(bw, bh) > LONG * Math.min(bw, bh) ||
      Math.min(bw, bh) > most * 1.3
    )
      continue;
    out.push({ x: x0 + sx / n + 0.5, y: y0 + sy / n + 0.5, size: Math.sqrt((4 * n) / Math.PI) });
  }
  const like = Math.sqrt(least * most);
  return out.sort((p, q) => Math.abs(Math.log(p.size / like)) - Math.abs(Math.log(q.size / like))).slice(0, SPOTS_MOST);
}
