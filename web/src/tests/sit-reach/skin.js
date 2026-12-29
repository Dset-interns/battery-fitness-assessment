// Sit and reach: which points of a picture are bare skin.

/** @typedef {import("./handAndHeels.js").Pt} Pt */
/** @typedef {import("./handAndHeels.js").Pic} Pic */
/** @typedef {import("./handAndHeels.js").Skin} Skin */

/**
 * Skin: red share over, green share under, brightness (r+g+b) over, and how much redder than the picture
 * without it. Own design, set on the first front recording (one person, one room, 12 pictures).
 */
export const SKIN_RED = 0.375;

export const SKIN_GREEN = 0.345;

export const SKIN_BRIGHT = 60;

export const SKIN_REDDER = 0.02;

/**
 * The colours of a part of the picture, each point the mean of 5 x 5. Outside the picture: its edge.
 * @param {Pic} p
 * @param {number} x0
 * @param {number} y0
 * @param {number} w
 * @param {number} h
 */
function soft(p, x0, y0, w, h) {
  const out = [0, 1, 2].map(() => new Float32Array(w * h));
  const row = new Float32Array(w * (h + 4));
  const X = (/** @type {number} */ x) => Math.min(p.w - 1, Math.max(0, x));
  const Y = (/** @type {number} */ y) => Math.min(p.h - 1, Math.max(0, y));
  for (let c = 0; c < 3; c++) {
    for (let y = 0; y < h + 4; y++) {
      const at = Y(y + y0 - 2) * p.w;
      let s = 0;
      for (let i = -2; i <= 2; i++) s += p.data[4 * (at + X(x0 + i)) + c];
      for (let x = 0; x < w; x++) {
        row[y * w + x] = s;
        s += p.data[4 * (at + X(x0 + x + 3)) + c] - p.data[4 * (at + X(x0 + x - 2)) + c];
      }
    }
    for (let x = 0; x < w; x++)
      for (let y = 0; y < h; y++)
        out[c][y * w + x] =
          (row[y * w + x] + row[(y + 1) * w + x] + row[(y + 2) * w + x] + row[(y + 3) * w + x] + row[(y + 4) * w + x]) /
          25;
  }
  return out;
}

/**
 * Every point becomes the largest (grow) or smallest value within `r`.
 * @param {Uint8Array} a
 * @param {number} w
 * @param {number} h
 * @param {number} r
 * @param {boolean} grow
 */
export function spread(a, w, h, r, grow) {
  const one = grow ? 1 : 0;
  const b = new Uint8Array(a.length);
  const o = new Uint8Array(a.length);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let v = 1 - one;
      for (let i = Math.max(0, x - r); i <= Math.min(w - 1, x + r); i++)
        if (a[y * w + i] === one) {
          v = one;
          break;
        }
      b[y * w + x] = v;
    }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let v = 1 - one;
      for (let j = Math.max(0, y - r); j <= Math.min(h - 1, y + r); j++)
        if (b[j * w + x] === one) {
          v = one;
          break;
        }
      o[y * w + x] = v;
    }
  return o;
}

/**
 * Skin in `pic` where `ref` is less red; `shift`: where a point of ref lies in pic (the phone moved a little).
 * Specks are taken away, small holes closed.
 * @param {Pic} pic @param {Pic} ref @param {import("./handAndHeels.js").Box} box @param {Pt} [shift] @returns {{on:
 * Uint8Array, box: import("./handAndHeels.js").Box,
 *   w: number, h: number}}
 */
export function newSkin(pic, ref, box, shift = { x: 0, y: 0 }) {
  const x0 = Math.max(0, Math.round(box.x0));
  const y0 = Math.max(0, Math.round(box.y0));
  const x1 = Math.min(pic.w, Math.round(box.x1));
  const y1 = Math.min(pic.h, Math.round(box.y1));
  const w = Math.max(0, x1 - x0);
  const h = Math.max(0, y1 - y0);
  const a = soft(pic, x0, y0, w, h);
  const b = soft(ref, x0 - Math.round(shift.x), y0 - Math.round(shift.y), w, h);
  const raw = new Uint8Array(w * h);
  for (let i = 0; i < raw.length; i++) {
    const s = a[0][i] + a[1][i] + a[2][i] + 12;
    const q = b[0][i] + b[1][i] + b[2][i] + 12;
    const r = (a[0][i] + 4) / s;
    if (s > SKIN_BRIGHT && r > SKIN_RED && (a[1][i] + 4) / s < SKIN_GREEN && r - (b[0][i] + 4) / q > SKIN_REDDER)
      raw[i] = 1;
  }
  const open = spread(spread(raw, w, h, 1, false), w, h, 1, true);
  return { on: spread(spread(open, w, h, 2, true), w, h, 2, false), box: { x0, y0, x1, y1 }, w, h };
}

/**
 * The connected pieces of the skin, each a list of points of the picture.
 * @param {Skin} m
 * @param {(x: number, y: number) => boolean} [use]
 * @returns {Pt[][]}
 */
export function pieces(m, use = () => true) {
  const seen = new Uint8Array(m.w * m.h);
  const all = /** @type {Pt[][]} */ ([]);
  const ok = (/** @type {number} */ i) =>
    !!m.on[i] && !seen[i] && use(m.box.x0 + (i % m.w), m.box.y0 + ((i / m.w) | 0));
  for (let s = 0; s < seen.length; s++) {
    if (!ok(s)) continue;
    const q = [s];
    seen[s] = 1;
    for (let k = 0; k < q.length; k++) {
      const x = q[k] % m.w;
      const y = (q[k] / m.w) | 0;
      for (const [i, j] of [
        [x - 1, y],
        [x + 1, y],
        [x, y - 1],
        [x, y + 1],
      ])
        if (i >= 0 && j >= 0 && i < m.w && j < m.h && ok(j * m.w + i)) {
          seen[j * m.w + i] = 1;
          q.push(j * m.w + i);
        }
    }
    all.push(q.map(i => ({ x: m.box.x0 + (i % m.w), y: m.box.y0 + ((i / m.w) | 0) })));
  }
  return all;
}
