// Points, distances and angles of the body landmarks.
// Pose-landmark geometry. Landmarks are normalised {x, y, visibility}; W and H turn them into pixels.

/**
 * A landmark in pixels.
 * @param {import("./types.js").Landmark[]} lm
 * @param {number} i  landmark index
 * @param {number} W  frame width in pixels
 * @param {number} H  frame height in pixels
 * @returns {import("./types.js").Point}
 */
export function P(lm, i, W, H) {
  return { x: lm[i].x * W, y: lm[i].y * H };
}

/**
 * Is landmark i present, visible enough and not on the very edge of the frame?
 * @param {import("./types.js").Landmark[]} lm
 * @param {number} i
 * @param {number} [min]  least visibility
 * @returns {boolean}
 */
export function vis(lm, i, min = 0.42) {
  const p = lm[i];
  return (
    !!p &&
    (p.visibility === undefined || p.visibility >= min) &&
    p.x > 0.003 &&
    p.x < 0.997 &&
    p.y > 0.003 &&
    p.y < 0.997
  );
}

/** @param {import("./types.js").Point} a @param {import("./types.js").Point} b @returns {number} */
export function dist2D(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * The angle at b between a and c, in degrees.
 * @param {import("./types.js").Point} a
 * @param {import("./types.js").Point} b
 * @param {import("./types.js").Point} c
 * @returns {number}
 */
export function angleDeg(a, b, c) {
  const v1x = a.x - b.x;
  const v1y = a.y - b.y;
  const v2x = c.x - b.x;
  const v2y = c.y - b.y;
  const n1 = Math.hypot(v1x, v1y);
  const n2 = Math.hypot(v2x, v2y);
  if (n1 < 1e-6 || n2 < 1e-6) return 180;
  const cos = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (n1 * n2)));
  return (Math.acos(cos) * 180) / Math.PI;
}

/**
 * The landmark indices of the side of the body that is better seen.
 * @param {import("./types.js").Landmark[]} lm
 * @returns {import("./types.js").SideChain}
 */
export function sideChain(lm) {
  /** @param {number[]} ids */
  const score = ids => ids.reduce((s, i) => s + (lm[i]?.visibility ?? 0), 0);
  const left = score([11, 13, 15, 23, 25, 27, 31]);
  const right = score([12, 14, 16, 24, 26, 28, 32]);
  return left >= right
    ? { sh: 11, el: 13, wr: 15, idx: 19, hip: 23, kn: 25, an: 27, heel: 29, ft: 31, ear: 7 }
    : { sh: 12, el: 14, wr: 16, idx: 20, hip: 24, kn: 26, an: 28, heel: 30, ft: 32, ear: 8 };
}

/**
 * The distance of a point from the line between a and b.
 * @param {number} x
 * @param {number} y
 * @param {{x: number, y: number}} a
 * @param {{x: number, y: number}} b
 * @returns {number}
 */
export function distToSegment(x, y, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  if (len2 < 1e-9) return Math.hypot(x - a.x, y - a.y);
  const tt = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / len2));
  return Math.hypot(x - (a.x + tt * dx), y - (a.y + tt * dy));
}
