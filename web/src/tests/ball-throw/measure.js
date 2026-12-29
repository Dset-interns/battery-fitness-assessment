// The flight of the medicine ball, read from the ball itself. Everything falls at the same rate, so how fast the
// ball falls in the picture gives the size of a metre AT THE BALL, without any marker. The marker on the tape
// gives the size of a metre on the tape. When the two differ, the ball flew nearer to or further from the phone
// than the tape, and a distance read on the tape line is wrong (virtual tests, 27 Dec 2026: 32 cm too long at 75
// cm beside it, green). A medicine ball is heavy and slow, so the air hardly slows it.
//
// Pure: no DOM, no clock.

/** The pull of the earth, m/s². */
const G = 9.81;

/** At least this many points in the air for the fit. Own design. */
export const FLIGHT_MIN_POINTS = 8;

/**
 * The metre at the ball and the metre on the tape may differ by this share; more, and the ball flew beside the
 * tape. The spread on virtual throws along the tape is the reason for the value
 * (tools/validation/virtual/t6_ball.mjs).
 */
export const FLIGHT_SCALE_MAX_OFF = 0.04;

/**
 * The ball must have come down this far (m on the tape) before its touch is looked for: it is released at about
 * 2 m. Own design.
 */
export const FLIGHT_MIN_FALL_M = 0.5;

/**
 * A metre at the ball outside this range of the metre on the tape is a bad reading, not a ball beside the tape:
 * the lane would have to be metres away. Own design.
 */
export const FLIGHT_SCALE_RANGE = Object.freeze([0.7, 1.5]);

/** @typedef {{t: number, x: number, y: number}} Pt  t in ms; x, y in frame widths (y down) */

/** Least squares y = c0 + c1 s + c2 s². @param {Array<[number, number]>} p @returns {[number, number, number]|null} */
function parabola(p) {
  let n = 0;
  let a = 0;
  let b = 0;
  let c = 0;
  let d = 0;
  let y0 = 0;
  let y1 = 0;
  let y2 = 0;
  for (const [s, y] of p) {
    n++;
    a += s;
    b += s * s;
    c += s ** 3;
    d += s ** 4;
    y0 += y;
    y1 += s * y;
    y2 += s * s * y;
  }
  const det = n * (b * d - c * c) - a * (a * d - c * b) + b * (a * c - b * b);
  if (!(Math.abs(det) > 1e-14)) return null;
  return [
    (y0 * (b * d - c * c) - a * (y1 * d - c * y2) + b * (y1 * c - b * y2)) / det,
    (n * (y1 * d - y2 * c) - y0 * (a * d - c * b) + b * (a * y2 - b * y1)) / det,
    (n * (b * y2 - c * y1) - a * (a * y2 - b * y1) + y0 * (a * c - b * b)) / det,
  ];
}

/**
 * The first touch of the ground and the size of a metre at the ball.
 * @param {Pt[]} track the ball's points in time order, the bounce or the roll after it included
 * @param {number} minFall how far (frame widths) the ball must have come down from its top before a stop counts
 *   as the ground: near the top a fast phone sees it stand still
 * @returns {{t: number, x: number, perM: number, points: number, i: number}|null} t, x: where the falling curve
 *   meets the path after the touch; perM: frame widths in a metre at the ball; i: the last point in the air. Null
 *   when no touch or too few points
 */
export function readFlight(track, minFall = 0) {
  let top = 0;
  for (let i = 1; i < track.length; i++) if (track[i].y < track[top].y) top = i;
  // the touch: the first point, far enough under the top, where the ball stops falling (the next one is not lower)
  let k = -1;
  for (let i = top + 1; i < track.length - 1; i++)
    if (track[i].y - track[top].y >= minFall && track[i + 1].y <= track[i].y) {
      k = i;
      break;
    }
  if (k < 0) return null;
  // The touch lies between two points; the lowest seen point may already be after it. The curve is fitted without it.
  const air = track.slice(0, k);
  if (air.length < FLIGHT_MIN_POINTS) return null;
  const t0 = air[air.length - 1].t;
  const sec = (/** @type {number} */ t) => (t - t0) / 1000;
  const f = parabola(air.map(p => [sec(p.t), p.y]));
  if (!f || !(f[2] > 0)) return null;
  // After the touch the ball falls at the same rate: a curve with the same bend through the next points
  const post = track.slice(k + 1, k + 6);
  const g = f[2];
  if (post.length < 2) return null;
  let n = 0;
  let a = 0;
  let b = 0;
  let y0 = 0;
  let y1 = 0;
  for (const p of post) {
    const s = sec(p.t);
    const y = p.y - g * s * s;
    n++;
    a += s;
    b += s * s;
    y0 += y;
    y1 += s * y;
  }
  const m = (n * y1 - a * y0) / (n * b - a * a || 1e-12);
  const c = (y0 - m * a) / n;
  const s = (c - f[0]) / (f[1] - m || 1e-12);
  const lo = sec(track[k - 1].t);
  const hi = sec(track[k + 1].t);
  if (!(s >= lo - 0.02 && s <= hi + 0.02)) return null;
  // along the lane the ball moves at one speed in the air
  let sn = 0;
  let sa = 0;
  let sb = 0;
  let sx = 0;
  let sxs = 0;
  for (const p of air) {
    const q = sec(p.t);
    sn++;
    sa += q;
    sb += q * q;
    sx += p.x;
    sxs += q * p.x;
  }
  const vx = (sn * sxs - sa * sx) / (sn * sb - sa * sa || 1e-12);
  const x = (sx - vx * sa) / sn + vx * s;
  return { t: t0 + 1000 * s, x, perM: (2 * f[2]) / G, points: air.length, i: k - 1 };
}

/**
 * A point of the picture moved from the ball's distance to the tape's: the picture grows from its middle.
 * @param {number} x frame widths @param {number} ratio the metre at the ball over the metre on the tape
 *   @returns {number}
 */
export const ontoTape = (x, ratio) => 0.5 + (x - 0.5) / ratio;
