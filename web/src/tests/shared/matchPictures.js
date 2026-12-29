// How far the background moved between two pictures.

/** @typedef {import("./sidePicture.js").Pic} Pic */
/** @typedef {import("./sidePicture.js").Box} Box */
/** @typedef {import("./sidePicture.js").Match} Match */

/**
 * Lining up two pictures, on a half-size grey copy: size of a patch, how far it may have moved (px of the half
 * picture), how many patches, how well they must agree (px). Own design.
 */
export const PATCH = 8;

export const MOVE_MOST = 24;

export const PATCHES = 140;

export const AGREE_PX = 1;

export const MATCH_MIN = 25;

/** Half-size brightness. @param {Pic} p */
function halfGrey(p) {
  const w = p.w >> 1;
  const h = p.h >> 1;
  const g = new Float32Array(w * h);
  const W = p.w * 4;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = 2 * y * W + 8 * x;
      let s = 0;
      for (const k of [i, i + 4, i + W, i + W + 4]) s += p.data[k] + 2 * p.data[k + 1] + p.data[k + 2];
      g[y * w + x] = s / 16;
    }
  return { g, w, h };
}

/**
 * How the phone moved between two pictures, from the room outside the boxes `skip` (px of the full picture).
 * Null when the room shows too little.
 * @param {Pic} a
 * @param {Pic} b
 * @param {Box[]} skip
 * @returns {Match|null}
 */
export function matchPictures(a, b, skip) {
  const A = halfGrey(a);
  const B = halfGrey(b);
  const { w, h } = A;
  const R = PATCH;
  const edge = R + MOVE_MOST + 1;
  const found = /** @type {Array<{x: number, y: number, k: number}>} */ ([]);
  for (let y = edge; y < h - edge; y += R) {
    for (let x = edge; x < w - edge; x += R) {
      if (skip.some(q => 2 * x > q.x0 - 2 * R && 2 * x < q.x1 + 2 * R && 2 * y > q.y0 - 2 * R && 2 * y < q.y1 + 2 * R))
        continue;
      let xx = 0;
      let yy = 0;
      let xy = 0;
      for (let j = -R; j <= R; j += 1)
        for (let i = -R; i <= R; i += 1) {
          const m = (y + j) * w + x + i;
          const gx = A.g[m + 1] - A.g[m - 1];
          const gy = A.g[m + w] - A.g[m - w];
          xx += gx * gx;
          yy += gy * gy;
          xy += gx * gy;
        }
      // a corner, not a plain edge along which a patch could slide
      found.push({ x, y, k: (xx + yy) / 2 - Math.sqrt(((xx - yy) / 2) ** 2 + xy * xy) });
    }
  }
  found.sort((p, q) => q.k - p.k);
  const at = /** @type {Array<{x: number, y: number, u: number, v: number}>} */ ([]);
  for (const p of found.slice(0, PATCHES)) {
    let best = Infinity;
    let bx = 0;
    let by = 0;
    const cost = (/** @type {number} */ dx, /** @type {number} */ dy) => {
      let m = 0;
      let s = 0;
      let n = 0;
      for (let j = -R; j <= R; j += 2)
        for (let i = -R; i <= R; i += 2) {
          m += B.g[(p.y + dy + j) * w + p.x + dx + i] - A.g[(p.y + j) * w + p.x + i];
          n++;
        }
      m /= n;
      for (let j = -R; j <= R; j += 2)
        for (let i = -R; i <= R; i += 2)
          s += Math.abs(B.g[(p.y + dy + j) * w + p.x + dx + i] - A.g[(p.y + j) * w + p.x + i] - m);
      return s / n;
    };
    for (let dy = -MOVE_MOST; dy <= MOVE_MOST; dy++)
      for (let dx = -MOVE_MOST; dx <= MOVE_MOST; dx++) {
        const s = cost(dx, dy);
        if (s < best) {
          best = s;
          bx = dx;
          by = dy;
        }
      }
    if (Math.abs(bx) === MOVE_MOST || Math.abs(by) === MOVE_MOST) continue;
    const sub = (/** @type {number} */ l, /** @type {number} */ r) =>
      l + r - 2 * best > 1e-6 ? (0.5 * (l - r)) / (l + r - 2 * best) : 0;
    at.push({
      x: p.x,
      y: p.y,
      u: p.x + bx + sub(cost(bx - 1, by), cost(bx + 1, by)),
      v: p.y + by + sub(cost(bx, by - 1), cost(bx, by + 1)),
    });
  }
  const fit = (/** @type {typeof at} */ q) => {
    // turn, size and shift by least squares
    const n = q.length;
    const mx = q.reduce((s, p) => s + p.x, 0) / n;
    const my = q.reduce((s, p) => s + p.y, 0) / n;
    const mu = q.reduce((s, p) => s + p.u, 0) / n;
    const mv = q.reduce((s, p) => s + p.v, 0) / n;
    let d = 0;
    let c = 0;
    let s = 0;
    for (const p of q) {
      const x = p.x - mx;
      const y = p.y - my;
      const u = p.u - mu;
      const v = p.v - mv;
      d += x * x + y * y;
      c += x * u + y * v;
      s += x * v - y * u;
    }
    if (!(d > 0)) return null;
    c /= d;
    s /= d;
    return { c, s, x: mu - c * mx + s * my, y: mv - s * mx - c * my };
  };
  const inside = (/** @type {NonNullable<ReturnType<typeof fit>>} */ m) =>
    at.filter(p => Math.hypot(m.c * p.x - m.s * p.y + m.x - p.u, m.s * p.x + m.c * p.y + m.y - p.v) <= AGREE_PX);
  let top = /** @type {typeof at} */ ([]);
  let seed = 1;
  const next = () => (seed = (seed * 48271) % 2147483647) / 2147483647; // the same picture always gives the same answer
  for (let i = 0; i < 400 && at.length >= MATCH_MIN; i++) {
    const p = at[Math.floor(next() * at.length)];
    const q = at[Math.floor(next() * at.length)];
    if (Math.hypot(p.x - q.x, p.y - q.y) < w / 8) continue;
    const m = fit([p, q]);
    if (!m || Math.abs(m.s) > 0.1 || Math.abs(m.c - 1) > 0.1) continue;
    const g = inside(m);
    if (g.length > top.length) top = g;
  }
  if (top.length < MATCH_MIN) return null;
  let m = /** @type {NonNullable<ReturnType<typeof fit>>} */ (fit(top));
  const again = inside(m);
  if (again.length >= MATCH_MIN) m = /** @type {typeof m} */ (fit(again));
  return { c: m.c, s: m.s, x: 2 * m.x, y: 2 * m.y, n: again.length, share: again.length / at.length };
}

/** A point of the second picture, seen in the first. @param {import("./sidePicture.js").Pt} p @param {Match} m */
export const toB = (p, m) => ({
  x: m.c * p.x - m.s * p.y + m.x,
  y: m.s * p.x + m.c * p.y + m.y,
});

/** The same move, the other way round. @param {Match} m @returns {Match} */
export const back = m => {
  const d = m.c * m.c + m.s * m.s;
  const c = m.c / d;
  const s = -m.s / d;
  return { ...m, c, s, x: -(c * m.x - s * m.y), y: -(s * m.x + c * m.y) };
};
