// Finds a plain A4 sheet (29.7 x 21.0 cm, sides in the ratio 1.414) in a picture, so the scale picker can place
// its two dots by itself. No trained model: a sheet is a BRIGHT RECTANGLE, so the picture is cut into bright and
// not-bright parts against the local surroundings, each bright part is fitted with its smallest enclosing
// rectangle, and the one whose shape is a filled rectangle with sides in the ratio of an A4 is the sheet. A sheet
// no brighter than the wall behind it cannot be found this way: then the dots are put by hand. Pure: gray values
// in, numbers out. The caller shows the result and the assessor confirms it; nothing here decides a measurement.

/**
 * The side ratio of an A4 sheet, and how far a found shape may differ from it (perspective and the corners
 * rounding off). Provisional.
 */
export const A4_RATIO = 29.7 / 21.0;

export const RATIO_TOLERANCE = 0.12;

/**
 * The bright part must fill at least this share of its enclosing rectangle (a sheet is a solid rectangle; a
 * shirt or a window is not). Provisional.
 */
export const MIN_FILL = 0.82;

/** The sheet covers between these shares of the picture. Provisional. */
export const MIN_AREA_SHARE = 0.0015;

export const MAX_AREA_SHARE = 0.25;

/** A pixel is bright when it is this much above the mean of its surroundings, and not dark in itself. Provisional. */
export const BRIGHT_MARGIN = 10;

export const MIN_BRIGHTNESS = 70;

/** @typedef {{x: number, y: number}} Pt */
/**
 * @typedef {{ok: true, corners: Pt[], ends: [Pt, Pt], longPx: number, shortPx: number, ratio: number, fill:
 *   number, score: number}} Found
 */
/** @typedef {{ok: false, code: "NO_SHEET"}} NotFound */

/**
 * @param {Uint8Array|Uint8ClampedArray|number[]} gray  w*h luminance values, row by row
 * @param {number} w @param {number} h
 * @returns {Found|NotFound}
 */
export function detectA4(gray, w, h) {
  // mean of the surroundings (a box of about w/10) from an integral image
  const W1 = w + 1;
  const I = new Float64Array(W1 * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      row += gray[y * w + x];
      I[(y + 1) * W1 + x + 1] = I[y * W1 + x + 1] + row;
    }
  }
  const r = Math.max(6, Math.round(w / 10));
  const mask = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r);
    const y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r);
      const x1 = Math.min(w, x + r + 1);
      const mean = (I[y1 * W1 + x1] - I[y0 * W1 + x1] - I[y1 * W1 + x0] + I[y0 * W1 + x0]) / ((x1 - x0) * (y1 - y0));
      const g = gray[y * w + x];
      if (g >= MIN_BRIGHTNESS && g > mean + BRIGHT_MARGIN) mask[y * w + x] = 1;
    }
  }
  const total = w * h;
  const seen = new Uint8Array(total);
  const stack = new Int32Array(total);
  /** @type {Found|null} */ let best = null;
  for (let s = 0; s < total; s++) {
    if (!mask[s] || seen[s]) continue;
    let sp = 0;
    let area = 0;
    /** @type {number[]} */ const edge = [];
    stack[sp++] = s;
    seen[s] = 1;
    while (sp) {
      const p = stack[--sp];
      const x = p % w;
      const y = (p / w) | 0;
      area++;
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
    if (area < MIN_AREA_SHARE * total || area > MAX_AREA_SHARE * total) continue;
    const rect = minRect(edge);
    if (!rect || rect.short < 4) continue;
    const ratio = rect.long / rect.short;
    const fill = area / (rect.long * rect.short);
    if (fill < MIN_FILL || Math.abs(ratio - A4_RATIO) / A4_RATIO > RATIO_TOLERANCE) continue;
    const score = fill * (1 - (Math.abs(ratio - A4_RATIO) / A4_RATIO / RATIO_TOLERANCE) * 0.5);
    if (!best || score > best.score)
      best = {
        ok: true,
        corners: rect.corners,
        ends: rect.ends,
        longPx: rect.long,
        shortPx: rect.short,
        ratio,
        fill,
        score,
      };
  }
  return best || { ok: false, code: "NO_SHEET" };
}

/**
 * The smallest rectangle (any angle) around some points.
 * @param {number[]} pts  x, y, x, y ...
 */
function minRect(pts) {
  const n = pts.length / 2;
  if (n < 4) return null;
  let bestArea = Infinity;
  let bestAng = 0;
  let ext = [0, 0, 0, 0];
  for (let deg = 0; deg < 90; deg++) {
    const a = (deg * Math.PI) / 180;
    const c = Math.cos(a);
    const s = Math.sin(a);
    let minU = Infinity;
    let maxU = -Infinity;
    let minV = Infinity;
    let maxV = -Infinity;
    for (let i = 0; i < n; i++) {
      const x = pts[2 * i];
      const y = pts[2 * i + 1];
      const u = x * c + y * s;
      const v = -x * s + y * c;
      if (u < minU) minU = u;
      if (u > maxU) maxU = u;
      if (v < minV) minV = v;
      if (v > maxV) maxV = v;
    }
    const area = (maxU - minU) * (maxV - minV);
    if (area < bestArea) {
      bestArea = area;
      bestAng = a;
      ext = [minU, maxU, minV, maxV];
    }
  }
  const c = Math.cos(bestAng);
  const s = Math.sin(bestAng);
  const [u0, u1, v0, v1] = ext;
  const at = (/** @type {number} */ u, /** @type {number} */ v) => ({ x: u * c - v * s, y: u * s + v * c });
  const corners = [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)];
  const du = u1 - u0 + 1;
  const dv = v1 - v0 + 1; // +1: the pixels are counted by their centres
  const alongU = du >= dv;
  const long = Math.max(du, dv);
  const short = Math.min(du, dv);
  const vm = (v0 + v1) / 2;
  const um = (u0 + u1) / 2;
  // the ends are the outer EDGES of the end pixels (half a pixel beyond their centres), so their distance is the
  // length of the sheet
  /** @type {[Pt, Pt]} */ const ends = alongU
    ? [at(u0 - 0.5, vm), at(u1 + 0.5, vm)]
    : [at(um, v0 - 0.5), at(um, v1 + 0.5)];
  return { corners, ends, long, short };
}

/**
 * Detect over a few pictures and keep a result only when they agree (the sheet did not move and is not a
 * passing shape).
 * @param {Found[]} found
 * @param {number} w the picture's width, for the agreement tolerance
 * @returns {Found|null}
 */
export function agree(found, w) {
  if (found.length < 2) return null;
  const tol = 0.02 * w;
  const mid = (/** @type {Found} */ f) => ({ x: (f.ends[0].x + f.ends[1].x) / 2, y: (f.ends[0].y + f.ends[1].y) / 2 });
  const ref = found[0];
  const m0 = mid(ref);
  return found.every(f => Math.hypot(mid(f).x - m0.x, mid(f).y - m0.y) <= tol && Math.abs(f.longPx - ref.longPx) <= tol)
    ? ref
    : null;
}
