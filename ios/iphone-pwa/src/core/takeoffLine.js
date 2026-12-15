// Where the broad jump's take-off line (a strip of tape across the lane) can be in the picture: the camera looks across the lane, so the tape runs away from it and shows on
// the floor as a short, nearly upright stripe. The places across the picture where the floor changes most sharply from left to right are the candidates; the line the
// assessor drags snaps onto the nearest one. Pure: picture values in, places out (shares of the picture width). Nothing here sets the line: the assessor places it.

/** The rows of the floor that are searched, as shares of the picture height, when the A4 sheet (which stands where the feet will be) is not known. Provisional. */
export const TL_BAND = Object.freeze([0.55, 0.97]);
/** With the sheet known: this share of the picture height above and below the sheet's bottom edge (the floor at the feet). Provisional. */
export const TL_BAND_AROUND_SHEET = 0.06;
/** A candidate stands out from the typical column by at least this many spreads (median absolute deviation, scaled). Provisional. */
export const TL_MIN_Z = 4;
/** A dragged line snaps to a candidate this close (share of the picture width). Provisional. */
export const TL_SNAP_SHARE = 0.03;
/** At most this many candidates are kept. */
export const TL_MAX = 8;

/**
 * @param {ArrayLike<number>} gray  w*h values, row by row
 * @param {number} w @param {number} h
 * @param {readonly number[]} [band]  [from, to] rows as shares of the height
 * @returns {Array<{x: number, score: number}>}  x as a share of the width, strongest first
 */
export function lineCandidates(gray, w, h, band = TL_BAND) {
  const y0 = Math.max(0, Math.floor(h * band[0])), y1 = Math.min(h, Math.ceil(h * band[1]));
  if (y1 - y0 < 3 || w < 16) return [];
  const col = new Float32Array(w);
  for (let y = y0; y < y1; y++) { const r = y * w; for (let x = 1; x < w - 1; x++) col[x] += Math.abs(gray[r + x + 1] - gray[r + x - 1]); }
  const sm = new Float32Array(w);
  for (let x = 2; x < w - 2; x++) sm[x] = (col[x - 1] + 2 * col[x] + col[x + 1]) / (4 * (y1 - y0));
  const inner = Array.from(sm.subarray(3, w - 3)).sort((a, b) => a - b), med = inner[inner.length >> 1];
  const dev = inner.map(v => Math.abs(v - med)).sort((a, b) => a - b), mad = 1.4826 * dev[dev.length >> 1] || 1e-3;
  /** @type {Array<{x: number, score: number}>} */ const peaks = [];
  for (let x = 3; x < w - 3; x++) {
    const v = sm[x], z = (v - med) / mad;
    if (z >= TL_MIN_Z && v >= sm[x - 1] && v > sm[x + 1]) peaks.push({ x, score: z });
  }
  peaks.sort((a, b) => b.score - a.score);
  /** @type {Array<{x: number, score: number}>} */ const out = [];
  for (const p of peaks) { if (out.every(q => Math.abs(q.x - p.x) > 4)) out.push(p); if (out.length >= TL_MAX) break; }
  return out.map(p => ({ x: p.x / w, score: Math.round(p.score * 10) / 10 }));
}

/**
 * The band of floor rows next to the A4 sheet's bottom edge (the sheet stands where the feet will be), or the default band.
 * @param {number|null} sheetBottomShare  the sheet's lowest point as a share of the picture height, or null
 * @returns {number[]}
 */
export function floorBand(sheetBottomShare) {
  if (sheetBottomShare === null || !Number.isFinite(sheetBottomShare)) return [...TL_BAND];
  return [Math.max(0, sheetBottomShare - TL_BAND_AROUND_SHEET), Math.min(1, sheetBottomShare + TL_BAND_AROUND_SHEET)];
}

/**
 * The candidate nearest to x, if it is within TL_SNAP_SHARE; otherwise null (the line stays where it was put).
 * @param {Array<{x: number}>} cands @param {number} x @returns {number|null}
 */
export function snapX(cands, x) {
  let best = null, bd = TL_SNAP_SHARE;
  for (const c of cands) { const d = Math.abs(c.x - x); if (d <= bd) { bd = d; best = c.x; } }
  return best;
}
