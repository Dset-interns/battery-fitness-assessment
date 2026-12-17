// Where the broad jump's take-off line (a strip of tape across the lane) can be in the picture. The camera looks across the lane, so the tape runs away from it: on the floor
// it is a slanted straight edge (both of its long edges are), pointing towards the far side of the lane. tapeLines finds such edges near the row where the feet stand and gives,
// for each, where its line crosses that row: the place the jump is measured from (the toes and heels are read on that row too), with the edge's slant to draw it.
// lineCandidates (upright stripes across the whole floor) is the older, simpler search, kept for a picture with no slanted edge. The line the assessor drags snaps onto the
// nearest candidate. Pure: picture values in, places out (shares of the picture width). Nothing here sets the line: the assessor places it.
import { lineSegments } from "./a4Find.js";

/** The rows of the floor that are searched, as shares of the picture height, when the A4 sheet (which stands where the feet will be) is not known. Provisional. */
export const TL_BAND = Object.freeze([0.55, 0.97]);
/** With the sheet known: this share of the picture height above and below the sheet's bottom edge (the floor at the feet). Provisional. */
export const TL_BAND_AROUND_SHEET = 0.06;
/** A candidate stands out from the typical column by at least this many spreads (median absolute deviation, scaled). Provisional. */
export const TL_MIN_Z = 4;
/** A dragged line snaps to a candidate this close (share of the picture width). Provisional. */
export const TL_SNAP_SHARE = 0.03;
/** A tape edge: at least this long (share of the picture height). Provisional. */
export const TL_TAPE_MIN_LEN = 0.04;
/** A tape edge leans at least this much from the horizontal (degrees): the lane's own edges and the wall-floor line run across the picture and are not tapes. Provisional. */
export const TL_TAPE_MIN_DEG = 20;
/** A tape edge comes this close (share of the picture height) to the row of the feet, at one of its ends or across it. Provisional. */
export const TL_TAPE_NEAR = 0.08;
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

/**
 * The take-off tape's edges: straight edges on the floor that lean at least TL_TAPE_MIN_DEG from the horizontal and reach near the row of the feet; for each, where its line
 * crosses that row (x, share of the width) and its slant (dx per dy, in px) to draw it. Strongest (longest times sharpest) first.
 * @param {ArrayLike<number>} gray @param {number} w @param {number} h
 * @param {number} footShare  the row of the feet as a share of the height (the A4 sheet's bottom edge: the sheet stands where the feet will be)
 * @returns {Array<{x: number, slope: number, score: number, seg: {x0: number, y0: number, x1: number, y1: number}}>}  seg in shares of the width and height
 */
export function tapeLines(gray, w, h, footShare) {
  const fy = footShare * h, y0 = Math.max(0, Math.floor(fy - 0.25 * h)), y1 = Math.min(h, Math.ceil(fy + 0.12 * h)), bh = y1 - y0;
  if (bh < 16 || w < 16) return [];
  const sub = new Uint8Array(w * bh);
  for (let y = 0; y < bh; y++) for (let x = 0; x < w; x++) sub[y * w + x] = gray[(y + y0) * w + x];
  /** @type {Array<{x: number, slope: number, score: number, seg: {x0: number, y0: number, x1: number, y1: number}}>} */ const out = [];
  const minLen = TL_TAPE_MIN_LEN * h, sinMin = Math.sin(TL_TAPE_MIN_DEG * Math.PI / 180), near = TL_TAPE_NEAR * h;
  for (const q of lineSegments(sub, w, bh)) {
    const ax = q.x0, ay = q.y0 + y0, bx = q.x1, by = q.y1 + y0, len = Math.hypot(bx - ax, by - ay);
    if (len < minLen || Math.abs(by - ay) / len < sinMin) continue;
    const lo = Math.min(ay, by), hi = Math.max(ay, by);
    if (fy < lo - near || fy > hi + near) continue;
    const slope = (bx - ax) / (by - ay), x = ax + (fy - ay) * slope;
    if (x < 0 || x >= w) continue;
    out.push({ x: x / w, slope, score: Math.round(len * Math.max(1, q.step)), seg: { x0: ax / w, y0: ay / h, x1: bx / w, y1: by / h } });
  }
  out.sort((a, b) => b.score - a.score);
  /** @type {typeof out} */ const kept = [];
  for (const c of out) { if (kept.every(k => Math.abs(k.x - c.x) * w > 2 || Math.abs(k.slope - c.slope) > 0.15)) kept.push(c); if (kept.length >= TL_MAX) break; }
  return kept;
}
