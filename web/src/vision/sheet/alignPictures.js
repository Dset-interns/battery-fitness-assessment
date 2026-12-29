// Lays several pictures of one wall exactly on top of each other.

/** @typedef {import("./a4Faint.js").Planes} Planes */

/**
 * Hand shake between two pictures up to this many px (either way) is followed; a tile needs this much texture
 * (grey levels) to be used. Own design.
 */
export const ALIGN_MAX_PX = 28;

export const ALIGN_TEXTURE_MIN = 3;

/** A picture at a quarter of its size. @param {Uint8Array} g @param {number} w @param {number} h */
function quarter(g, w, h) {
  const W = w >> 2;
  const H = h >> 2;
  const o = new Uint8Array(W * H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      let t = 0;
      for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) t += g[(4 * y + b) * w + 4 * x + a];
      o[y * W + x] = t >> 4;
    }
  return { g: o, w: W, h: H };
}

const med = (/** @type {number[]} */ a) => a.slice().sort((x, y) => x - y)[a.length >> 1];

/**
 * How far `b` is shifted against `a` (px): the picture is cut in tiles, each finds its own best shift, and the
 * middle one counts, so a person who moves does not pull it. A phone held in the hand moves a few px between
 * pictures, which would smear a faint edge away.
 * @param {{g: Uint8Array, w: number, h: number}} a @param {{g: Uint8Array, w: number, h: number}} b @param {{x:
 *   number, y: number}} from a first guess
 * @param {number} r how far to look round it @param {number} size tile side
 * @returns {{x: number, y: number}|null} null when too little can be followed (a blank wall)
 */
export function tileShift(a, b, from, r, size) {
  const xs = /** @type {number[]} */ ([]);
  const ys = /** @type {number[]} */ ([]);
  const pad = r + Math.max(Math.abs(from.x), Math.abs(from.y)) + 1;
  for (let j = 0; j < 6; j++) {
    for (let i = 0; i < 4; i++) {
      const x0 = Math.round(pad + (i * (a.w - 2 * pad - size)) / 3);
      const y0 = Math.round(pad + (j * (a.h - 2 * pad - size)) / 5);
      if (x0 < pad || y0 < pad) continue;
      let s = 0;
      let q = 0;
      let n = 0;
      for (let y = 0; y < size; y += 2)
        for (let x = 0; x < size; x += 2) {
          const v = a.g[(y0 + y) * a.w + x0 + x];
          s += v;
          q += v * v;
          n++;
        }
      if (Math.sqrt(Math.max(0, q / n - (s / n) ** 2)) < ALIGN_TEXTURE_MIN) continue;
      let best = Infinity;
      let bx = 0;
      let by = 0;
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          let t = 0;
          for (let y = 0; y < size && t < best; y += 2)
            for (let x = 0; x < size; x += 2)
              t += Math.abs(a.g[(y0 + y) * a.w + x0 + x] - b.g[(y0 + y + from.y + dy) * b.w + x0 + x + from.x + dx]);
          if (t < best) {
            best = t;
            bx = dx;
            by = dy;
          }
        }
      }
      if (Math.abs(bx) === r || Math.abs(by) === r) continue; // the best is at the edge of the search: not found
      xs.push(from.x + bx);
      ys.push(from.y + by);
    }
  }
  return xs.length >= 3 ? { x: med(xs), y: med(ys) } : null;
}

/**
 * A plane moved back by a shift; what comes in from outside takes the nearest edge value.
 * @param {Uint8Array} g
 * @param {number} w
 * @param {number} h
 * @param {{x: number, y: number}} d
 */
export function movePlane(g, w, h, d) {
  if (!d.x && !d.y) return g;
  const o = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const sy = Math.max(0, Math.min(h - 1, y + d.y)) * w;
    for (let x = 0; x < w; x++) o[y * w + x] = g[sy + Math.max(0, Math.min(w - 1, x + d.x))];
  }
  return o;
}

/**
 * The pictures lined up with the last one, so what is found is where it is now.
 * @param {ReadonlyArray<Planes>} ring
 * @param {number} w
 * @param {number} h
 * @returns {Planes[]}
 */
export function alignRing(ring, w, h) {
  const ref = ring[ring.length - 1];
  const full = { g: ref.y, w, h };
  const small = quarter(ref.y, w, h);
  let guess = { x: 0, y: 0 };
  /** @type {Planes[]} */ const out = [ref];
  for (let k = ring.length - 2; k >= 0; k--) {
    // newest first: each starts from the shift of the one after it
    const p = ring[k];
    const c = tileShift(small, quarter(p.y, w, h), { x: guess.x >> 2, y: guess.y >> 2 }, ALIGN_MAX_PX >> 2, 28);
    const f = c && tileShift(full, { g: p.y, w, h }, { x: 4 * c.x, y: 4 * c.y }, 4, 56);
    const d = f || (c ? { x: 4 * c.x, y: 4 * c.y } : guess);
    guess = d;
    out.unshift({ y: movePlane(p.y, w, h, d), m: movePlane(p.m, w, h, d), c: movePlane(p.c, w, h, d) });
  }
  return out;
}
