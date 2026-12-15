// Finds every A4 sheet in a picture, in two kinds, and says how sure it is of each. Pure: gray values in, numbers out; no model, no network.
//   "upright": the sheet faces the camera (on a wall, or standing in a lane): its sides are in the ratio 1.414 whatever the turn.
//   "flat":    the sheet lies on the floor with its long side along the picture's width: seen from a low camera it is squashed to a thin strip, but its WIDTH is still the true 29.7 cm.
// A sheet is found as a bright rectangle (against the surroundings, at three sensitivities so a white sheet on a white wall is still found) and every candidate is then checked on its
// EDGES: a real sheet has a sharp step on each side, a reflection or a patch of light has a soft one. Candidates are returned best first, so the caller can show them and let the
// assessor pick; nothing here decides a measurement.
import { A4_RATIO } from "./a4Detect.js";

/** Sensitivities tried, from the clearest sheet to the faintest: how much brighter than its surroundings (grey levels) a pixel must be. Provisional. */
export const MARGINS = Object.freeze([10, 6, 3]);
/** A pixel must be at least this bright in itself (a sheet in a dim room is still well above this). Provisional. */
export const MIN_BRIGHT = 40;
/** The sheet covers between these shares of the picture. A sheet 3.5 m away in a 960 px picture is about 0.1 % of it. Provisional. */
export const AREA_MIN = 0.0008, AREA_MAX = 0.25;
/** The bright part must fill this share of its rectangle (upright / flat). Provisional. */
export const FILL_UPRIGHT = 0.82, FILL_FLAT = 0.75;
/** How far an upright shape's side ratio may be from 1.414 (share). Provisional. */
export const RATIO_TOL = 0.12;
/** A flat sheet's long side over its short side, and how far its long side may lean from the picture's width (degrees). Provisional. */
export const FLAT_RATIO_MIN = 2.0, FLAT_RATIO_MAX = 10, FLAT_LEAN_MAX_DEG = 20;
/** The step across an edge (grey levels, over 3 px each side), in the middle of the side: every side of an upright sheet, the two long sides of a flat one, must reach this. Provisional. */
export const EDGE_MIN = 3;
/** An edge is sharp when, going outwards, the picture has already settled 2 px out: the grey 6 px out may differ from the grey 2 px out by at most this share of the step. A reflection fades over many pixels. Provisional. */
export const SOFT_MAX = 0.35;
/** Printed text, a fold or a shadow on the sheet leave holes in the bright part: the share it fills is counted with the holes inside it (row by row, from its left edge to its right edge), but at most this many times the bright area itself. Provisional. */
export const HOLES_MAX_GAIN = 1.6;
/** A shape this close to the picture's border (px) may be cut off by it and is not used. */
export const BORDER_PX = 2;

/**
 * @typedef {{x: number, y: number}} Pt
 * @typedef {{kind: "upright"|"flat", ends: [Pt, Pt], corners: Pt[], longPx: number, shortPx: number, ratio: number, fill: number, edge: number, score: number, margin: number}} Candidate
 */

/**
 * @param {Uint8Array|Uint8ClampedArray|number[]} gray  w*h luminance, row by row
 * @param {number} w @param {number} h
 * @param {{flat?: boolean, all?: boolean, dbg?: any}} [opt]  flat: also look for a sheet lying on the floor; all: try every sensitivity even after a clear sheet was found (the live look stops at the first sensitivity that finds one, to save time)
 * @returns {Candidate[]} best first (empty when none)
 */
export function findA4(gray, w, h, opt = {}) {
  const g = blur3(gray, w, h);
  const W1 = w + 1, I = new Float64Array(W1 * (h + 1));
  for (let y = 0; y < h; y++) { let row = 0; for (let x = 0; x < w; x++) { row += g[y * w + x]; I[(y + 1) * W1 + x + 1] = I[y * W1 + x + 1] + row; } }
  const r = Math.max(6, Math.round(w / 10));
  /** @type {Float32Array} */ const mean = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
      mean[y * w + x] = (I[y1 * W1 + x1] - I[y0 * W1 + x1] - I[y1 * W1 + x0] + I[y0 * W1 + x0]) / ((x1 - x0) * (y1 - y0));
    }
  }
  /** @type {Candidate[]} */ const all = [];
  for (const margin of MARGINS) { const got = shapes(g, mean, w, h, margin, !!opt.flat, opt.dbg); for (const c of got) all.push(c); if (got.length && !opt.all) break; }
  // the same sheet found at several sensitivities: keep the best of each place
  all.sort((a, b) => b.score - a.score);
  /** @type {Candidate[]} */ const kept = [];
  for (const c of all) {
    const m = mid(c);
    if (kept.every(k => k.kind !== c.kind || Math.hypot(mid(k).x - m.x, mid(k).y - m.y) > 0.03 * w || Math.abs(k.longPx - c.longPx) / k.longPx > 0.15)) kept.push(c);
  }
  return kept;
}

/** @param {Candidate} c @returns {Pt} */
export const mid = c => ({ x: (c.ends[0].x + c.ends[1].x) / 2, y: (c.ends[0].y + c.ends[1].y) / 2 });

/** 3 x 3 mean, to quiet the camera's noise before the faint pass. */
function blur3(/** @type {ArrayLike<number>} */ s, /** @type {number} */ w, /** @type {number} */ h) {
  const o = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let t = 0, n = 0;
    for (let dy = -1; dy <= 1; dy++) { const yy = y + dy; if (yy < 0 || yy >= h) continue; for (let dx = -1; dx <= 1; dx++) { const xx = x + dx; if (xx < 0 || xx >= w) continue; t += s[yy * w + xx]; n++; } }
    o[y * w + x] = t / n;
  }
  return o;
}

/** @returns {Candidate[]} */
function shapes(/** @type {Float32Array} */ g, /** @type {Float32Array} */ mean, /** @type {number} */ w, /** @type {number} */ h, /** @type {number} */ margin, /** @type {boolean} */ flat, /** @type {any} */ dbg) {
  const rmin = new Int32Array(h).fill(1 << 30), rmax = new Int32Array(h).fill(-1);
  const bump = (/** @type {string} */ k) => { if (dbg) { dbg.rej = dbg.rej || {}; dbg.rej[k] = (dbg.rej[k] || 0) + 1; } };
  const total = w * h, mask = new Uint8Array(total), seen = new Uint8Array(total), stack = new Int32Array(total);
  for (let i = 0; i < total; i++) if (g[i] >= MIN_BRIGHT && g[i] > mean[i] + margin) mask[i] = 1;
  /** @type {Candidate[]} */ const out = [];
  for (let s = 0; s < total; s++) {
    if (!mask[s] || seen[s]) continue;
    let sp = 0, area = 0, touches = false, y0 = h, y1 = -1;
    /** @type {number[]} */ const edge = [];
    stack[sp++] = s; seen[s] = 1;
    while (sp) {
      const p = stack[--sp], x = p % w, y = (p / w) | 0; area++;
      if (x < rmin[y]) rmin[y] = x; if (x > rmax[y]) rmax[y] = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (x < BORDER_PX || y < BORDER_PX || x >= w - BORDER_PX || y >= h - BORDER_PX) touches = true;
      let border = false;
      for (let k = 0; k < 4; k++) {
        const nx = x + (k === 0 ? 1 : k === 1 ? -1 : 0), ny = y + (k === 2 ? 1 : k === 3 ? -1 : 0);
        if (nx < 0 || ny < 0 || nx >= w || ny >= h || !mask[ny * w + nx]) { border = true; continue; }
        const q = ny * w + nx; if (!seen[q]) { seen[q] = 1; stack[sp++] = q; }
      }
      if (border) edge.push(x, y);
    }
    let span = 0; for (let y = y0; y <= y1; y++) { if (rmax[y] >= 0) span += rmax[y] - rmin[y] + 1; rmin[y] = 1 << 30; rmax[y] = -1; }
    if (touches) { bump("border"); continue; }
    if (area < AREA_MIN * total || area > AREA_MAX * total) { if (area > 0.0002 * total) bump("size"); continue; }
    const rect = minRect(edge); if (!rect || rect.short < 4) { bump("thin"); continue; }
    const ratio = rect.long / rect.short, fill = Math.max(area, Math.min(span, area * HOLES_MAX_GAIN)) / (rect.long * rect.short);
    /** @type {"upright"|"flat"|null} */ let kind = null;
    if (Math.abs(ratio - A4_RATIO) / A4_RATIO <= RATIO_TOL && fill >= FILL_UPRIGHT) kind = "upright";
    else if (flat && ratio >= FLAT_RATIO_MIN && ratio <= FLAT_RATIO_MAX && fill >= FILL_FLAT && rect.leanDeg <= FLAT_LEAN_MAX_DEG) kind = "flat";
    if (!kind) { bump("shape"); if (dbg && area > 0.0005 * total && (!dbg.near || fill > dbg.near.fill)) dbg.near = { ratio: Number(ratio.toFixed(2)), fill: Number(fill.toFixed(2)), longPx: Math.round(rect.long), margin }; continue; }
    const e = edgeStep(g, w, h, rect, kind);
    if (e < EDGE_MIN) { bump("edge"); continue; }
    const ratioFit = kind === "upright" ? 1 - Math.abs(ratio - A4_RATIO) / A4_RATIO / RATIO_TOL * 0.5 : 0.8;
    const score = fill * ratioFit * Math.min(1, e / 30) * (kind === "upright" ? 1 : 0.85);
    out.push({ kind, ends: rect.ends, corners: rect.corners, longPx: rect.long, shortPx: rect.short, ratio, fill, edge: e, score, margin });
  }
  return out;
}

/**
 * How sharp the sheet's edges are: for each side, the median step between 3 px inside and 3 px outside along the middle of the side; the smallest of the sides that count
 * (all four for an upright sheet, the two long ones for a flat one). A reflection or a patch of light fades slowly and gives a small step.
 */
function edgeStep(/** @type {Float32Array} */ g, /** @type {number} */ w, /** @type {number} */ h, /** @type {any} */ rect, /** @type {string} */ kind) {
  const c = rect.corners, cx = (c[0].x + c[1].x + c[2].x + c[3].x) / 4, cy = (c[0].y + c[1].y + c[2].y + c[3].y) / 4;
  const d = Math.max(1.5, Math.min(3, rect.short / 4));
  /** @type {number[]} */ const steps = [];
  for (let i = 0; i < 4; i++) {
    const a = c[i], b = c[(i + 1) % 4], len = Math.hypot(b.x - a.x, b.y - a.y);
    if (kind === "flat" && len < (rect.long + rect.short) / 2) continue;      // a flat sheet's short ends are only a few pixels
    let nx = (a.y - b.y) / (len || 1), ny = (b.x - a.x) / (len || 1);
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2; if ((mx - cx) * nx + (my - cy) * ny < 0) { nx = -nx; ny = -ny; }      // outward
    /** @type {number[]} */ const v = [], soft = [];
    const n = Math.max(3, Math.floor(len / 2));
    for (let k = 0; k < n; k++) {
      const t = 0.15 + 0.7 * (k + 0.5) / n, px = a.x + (b.x - a.x) * t, py = a.y + (b.y - a.y) * t;
      const inn = at(g, w, h, px - nx * d, py - ny * d), out = at(g, w, h, px + nx * d, py + ny * d), far = at(g, w, h, px + nx * 6, py + ny * 6);
      if (inn !== null && out !== null) { v.push(inn - out); if (far !== null && inn - out > 0) soft.push(Math.abs(out - far) / (inn - out)); }
    }
    if (!v.length) return 0;
    v.sort((p, q) => p - q); soft.sort((p, q) => p - q);
    if (soft.length && soft[soft.length >> 1] > SOFT_MAX) return 0;      // a soft edge: a reflection or a patch of light
    steps.push(v[v.length >> 1]);
  }
  return steps.length ? Math.min(...steps) : 0;
}

const at = (/** @type {Float32Array} */ g, /** @type {number} */ w, /** @type {number} */ h, /** @type {number} */ x, /** @type {number} */ y) => {
  const xi = Math.round(x), yi = Math.round(y); return xi < 0 || yi < 0 || xi >= w || yi >= h ? null : g[yi * w + xi];
};

/**
 * The smallest rectangle (any angle) around some points: corners, the two ends of the LONG side's middle line, the sides, and how far the long side leans from the picture's width.
 * @param {number[]} pts  x, y, x, y ...
 */
function minRect(pts) {
  const n = pts.length / 2; if (n < 4) return null;
  let bestArea = Infinity, bestAng = 0, ext = [0, 0, 0, 0];
  for (let deg = 0; deg < 90; deg++) {
    const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
    for (let i = 0; i < n; i++) { const x = pts[2 * i], y = pts[2 * i + 1], u = x * c + y * s, v = -x * s + y * c; if (u < minU) minU = u; if (u > maxU) maxU = u; if (v < minV) minV = v; if (v > maxV) maxV = v; }
    const area = (maxU - minU) * (maxV - minV);
    if (area < bestArea) { bestArea = area; bestAng = a; ext = [minU, maxU, minV, maxV]; }
  }
  const c = Math.cos(bestAng), s = Math.sin(bestAng), [u0, u1, v0, v1] = ext;
  const at2 = (/** @type {number} */ u, /** @type {number} */ v) => ({ x: u * c - v * s, y: u * s + v * c });
  const corners = [at2(u0, v0), at2(u1, v0), at2(u1, v1), at2(u0, v1)];
  const du = u1 - u0 + 1, dv = v1 - v0 + 1, alongU = du >= dv, vm = (v0 + v1) / 2, um = (u0 + u1) / 2;
  /** @type {[Pt, Pt]} */ const ends = alongU ? [at2(u0 - 0.5, vm), at2(u1 + 0.5, vm)] : [at2(um, v0 - 0.5), at2(um, v1 + 0.5)];
  const dx = ends[1].x - ends[0].x, dy = ends[1].y - ends[0].y, lean = Math.abs(Math.atan2(dy, dx) * 180 / Math.PI), leanDeg = lean > 90 ? 180 - lean : lean;
  return { corners, ends, long: Math.max(du, dv), short: Math.min(du, dv), leanDeg };
}
