// The A4 search: patches of the picture brighter than what is around them.
import { AREA_MAX, AREA_MIN, BORDER_PX, HOLES_MAX_GAIN, checkSheet } from "./a4Find.js";

/** @typedef {import("./a4Find.js").Candidate} Candidate */

/**
 * The outline search: the outlines (thickened by 1 px so a small gap does not join two pieces), and the pieces
 * between them.
 */
export function outlinePieces(
  /** @type {Float32Array} */ g,
  /** @type {number} */ w,
  /** @type {number} */ h,
  /** @type {{mag: Float32Array, T: number}} */ G,
  /** @type {any} */ dbg,
) {
  const n = w * h;
  const mag = G.mag;
  const T = G.T;
  const edge = new Uint8Array(n);
  for (let i = 0; i < n; i++) if (mag[i] >= T) edge[i] = 1;
  // thicken by one pixel: a row pass then a column pass
  const t1 = new Uint8Array(n);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      t1[i] = edge[i] | (x > 0 ? edge[i - 1] : 0) | (x < w - 1 ? edge[i + 1] : 0);
    }
  const free = new Uint8Array(n);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      free[i] = t1[i] | (y > 0 ? t1[i - w] : 0) | (y < h - 1 ? t1[i + w] : 0) ? 0 : 1;
    }
  return pieces(free, g, w, h, 0, 2, dbg);
}

/**
 * The connected pieces of a mask, each checked as a sheet.
 * @param {Uint8Array} mask @param {Float32Array} g @param {number} w @param {number} h @param {number} margin 0
 *   for the outline search
 * @param {number} inset how far (px) the piece's border lies inside the real edge (the outline is thickened)
 * @param {any} dbg @returns {Candidate[]}
 */
export function pieces(mask, g, w, h, margin, inset, dbg) {
  const rmin = new Int32Array(h).fill(1 << 30);
  const rmax = new Int32Array(h).fill(-1);
  const total = w * h;
  const seen = new Uint8Array(total);
  const stack = new Int32Array(total);
  /** @type {Candidate[]} */ const out = [];
  for (let s = 0; s < total; s++) {
    if (!mask[s] || seen[s]) continue;
    let sp = 0;
    let area = 0;
    let touches = false;
    let y0 = h;
    let y1 = -1;
    /** @type {number[]} */ const edge = [];
    stack[sp++] = s;
    seen[s] = 1;
    while (sp) {
      const p = stack[--sp];
      const x = p % w;
      const y = (p / w) | 0;
      area++;
      if (x < rmin[y]) rmin[y] = x;
      if (x > rmax[y]) rmax[y] = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      if (x < BORDER_PX || y < BORDER_PX || x >= w - BORDER_PX || y >= h - BORDER_PX) touches = true;
      let border = false;
      for (let k = 0; k < 4; k++) {
        const nx = x + (k === 0 ? 1 : k === 1 ? -1 : 0);
        const ny = y + (k === 2 ? 1 : k === 3 ? -1 : 0);
        if (nx < 0 || ny < 0 || nx >= w || ny >= h || !mask[ny * w + nx]) {
          border = true;
          continue;
        }
        const q = ny * w + nx;
        if (!seen[q]) {
          seen[q] = 1;
          stack[sp++] = q;
        }
      }
      if (border) edge.push(x, y);
    }
    let span = 0;
    for (let y = y0; y <= y1; y++) {
      if (rmax[y] >= 0) span += rmax[y] - rmin[y] + 1;
      rmin[y] = 1 << 30;
      rmax[y] = -1;
    }
    if (touches) {
      bump(dbg, "border");
      continue;
    }
    if (area < AREA_MIN * total || area > AREA_MAX * total) {
      if (area > 0.0002 * total) bump(dbg, "size");
      continue;
    }
    const c = checkSheet(g, w, h, edge, Math.max(area, Math.min(span, area * HOLES_MAX_GAIN)), inset, margin, dbg);
    if (c) out.push(c);
  }
  return out;
}

export const bump = (/** @type {any} */ dbg, /** @type {string} */ k) => {
  if (dbg) {
    dbg.rej = dbg.rej || {};
    dbg.rej[k] = (dbg.rej[k] || 0) + 1;
  }
};

/** The closest miss, for reading from the phone why no sheet was found. */
export const near = (/** @type {any} */ dbg, /** @type {any} */ o) => {
  if (dbg && (!dbg.near || (o.score ?? 0) > (dbg.near.score ?? 0))) dbg.near = o;
};

export const r2 = (/** @type {number} */ v) => Math.round(v * 100) / 100;
