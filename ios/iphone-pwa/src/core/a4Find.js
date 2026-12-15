// Finds every A4 sheet facing the camera in a picture and says how sure it is of each. Pure: picture values in, numbers out; no model, no network.
// The decision is made on the SHAPE, not on a colour: a candidate must be a four-sided shape with straight sides, square corners, opposite sides of the same length and the
// sides in the ratio 1.414 (whatever the turn), with a sharp step all round. Candidates come from two searches, so a sheet is found on any background:
//   outline:    the picture is cut along every place where it changes sharply; a sheet is a closed piece inside such an outline (a white sheet on a yellow wall, on a white wall
//               with a visible edge, in a dim room).
//   brightness: a piece brighter than its surroundings (at three sensitivities), for a sheet whose outline is too faint to close all round.
// Every candidate's four sides are then measured again to a fraction of a pixel along the side, and the sheet's length is taken from those measured sides.
// The picture given is best made with `sheetPlane` (the brightness and the "whiteness" together): on a strongly coloured wall the whiteness carries the sheet's edge.
import { A4_RATIO } from "./a4Detect.js";

/** Brightness search: how much brighter than its surroundings (grey levels) a pixel must be, from the clearest sheet to the faintest. Provisional. */
export const MARGINS = Object.freeze([10, 6, 3]);
/** A sheet pixel must be at least this bright in itself. Provisional. */
export const MIN_BRIGHT = 40;
/** The sheet covers between these shares of the picture. A sheet 3.5 m away in a 960 px picture is about 0.1 % of it. Provisional. */
export const AREA_MIN = 0.0008, AREA_MAX = 0.25;
/** The sheet must fill this share of its measured four-sided shape (holes from printed text counted as filled). Provisional. */
export const FILL_UPRIGHT = 0.82;
/** How far the measured side ratio may be from 1.414 (share). Provisional. */
export const RATIO_TOL = 0.12;
/** The step across each side (grey levels, 3 px inside against 3 px outside) must reach this. Provisional. */
export const EDGE_MIN = 3;
/** An edge is sharp when the picture has settled 2 px outside it: the grey 6 px out may differ from the grey 2 px out by at most this share of the step. A reflection fades slowly. Provisional. */
export const SOFT_MAX = 0.35;
/** Printed text leaves holes; the share filled is counted with the holes inside each row, but at most this many times the piece itself. Provisional. */
export const HOLES_MAX_GAIN = 1.6;
/** A shape this close to the picture's border (px) may be cut off by it and is not used. */
export const BORDER_PX = 2;
/** Outline search: a pixel is on an outline when the picture changes across it by at least this much (grey levels over 2 px), and at least OUTLINE_NOISE_K times the picture's typical change. Provisional. */
export const OUTLINE_MIN = 4, OUTLINE_NOISE_K = 4;
/** Straight sides: the measured edge points of a side may lie at most this far (px, root mean square) from its straight line, or this share of the side if larger. Provisional. */
export const STRAIGHT_MAX_PX = 1.5, STRAIGHT_MAX_SHARE = 0.03;      // 16 Dec: was 0.9 px / 1.2 %; a real sheet on the phone measured 2.1 px on a 100 px side (paper bow, lens) and was missed
/** A side must be measured at this share of its points at least (the rest hidden or unclear). Provisional. */
export const SIDE_SEEN_MIN = 0.6;
/** Each corner may be this far from 90 degrees (a phone not quite square to the wall). Provisional. */
export const CORNER_TOL_DEG = 15;
/** Opposite sides may differ by this share (the same allowance for a phone not quite square). Provisional. */
export const SIDES_TOL = 0.15;
/** Just inside each corner the picture must be this close to the sheet (0 = like the outside, 1 = like the inside): a rounded shape (a sink, a plate) has empty corners. Provisional. */
export const CORNER_FILL_MIN = 0.6;

/**
 * @typedef {{x: number, y: number}} Pt
 * @typedef {{kind: "upright", ends: [Pt, Pt], corners: Pt[], longPx: number, shortPx: number, ratio: number, fill: number, edge: number, straight: number, score: number, margin: number}} Candidate
 */

/**
 * The picture to search, from camera pixels (RGBA): the mean of the brightness and the "whiteness" (the weakest of red, green and blue). A white sheet is high in both;
 * a yellow, green or red wall is low in whiteness, so the sheet's edge stays strong there even where the brightness is nearly the same.
 * @param {Uint8ClampedArray|Uint8Array} rgba @param {number} n pixels @returns {Uint8Array}
 */
export function sheetPlane(rgba, n) {
  const o = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const r = rgba[4 * i], g = rgba[4 * i + 1], b = rgba[4 * i + 2], y = (r * 77 + g * 150 + b * 29) >> 8, m = r < g ? (r < b ? r : b) : (g < b ? g : b);
    o[i] = (y + m) >> 1;
  }
  return o;
}

/**
 * @param {Uint8Array|Uint8ClampedArray|number[]} gray  w*h values (best from sheetPlane), row by row
 * @param {number} w @param {number} h
 * @param {{all?: boolean, dbg?: any}} [opt]  all: run every brightness sensitivity even after a sheet was found (the scale picker's careful look); dbg: why shapes were passed over
 * @returns {Candidate[]} best first (empty when none)
 */
export function findA4(gray, w, h, opt = {}) {
  const g = blur3(gray, w, h), dbg = opt.dbg;
  /** @type {Candidate[]} */ const all = [];
  // the outline search
  for (const c of outlinePieces(g, w, h, dbg)) all.push(c);
  // the brightness search
  const mean = localMean(g, w, h);
  for (const margin of MARGINS) {
    const mask = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) if (g[i] >= MIN_BRIGHT && g[i] > mean[i] + margin) mask[i] = 1;
    const got = pieces(mask, g, w, h, margin, 0.5, dbg);
    for (const c of got) all.push(c);
    if (got.length && !opt.all) break;
  }
  // the same sheet found by both searches or at several sensitivities: keep the best of each place
  all.sort((a, b) => b.score - a.score);
  /** @type {Candidate[]} */ const kept = [];
  for (const c of all) {
    const m = mid(c);
    if (kept.every(k => Math.hypot(mid(k).x - m.x, mid(k).y - m.y) > 0.03 * w || Math.abs(k.longPx - c.longPx) / k.longPx > 0.15)) kept.push(c);
  }
  return kept;
}

/** @param {{ends: Pt[]}} c @returns {Pt} */
export const mid = c => ({ x: (c.ends[0].x + c.ends[1].x) / 2, y: (c.ends[0].y + c.ends[1].y) / 2 });

/** 3 x 3 mean, to quiet the camera's noise. */
function blur3(/** @type {ArrayLike<number>} */ s, /** @type {number} */ w, /** @type {number} */ h) {
  const o = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let t = 0, n = 0;
    for (let dy = -1; dy <= 1; dy++) { const yy = y + dy; if (yy < 0 || yy >= h) continue; for (let dx = -1; dx <= 1; dx++) { const xx = x + dx; if (xx < 0 || xx >= w) continue; t += s[yy * w + xx]; n++; } }
    o[y * w + x] = t / n;
  }
  return o;
}

/** The mean around each pixel (a square a tenth of the picture wide). */
function localMean(/** @type {Float32Array} */ g, /** @type {number} */ w, /** @type {number} */ h) {
  const W1 = w + 1, I = new Float64Array(W1 * (h + 1));
  for (let y = 0; y < h; y++) { let row = 0; for (let x = 0; x < w; x++) { row += g[y * w + x]; I[(y + 1) * W1 + x + 1] = I[y * W1 + x + 1] + row; } }
  const r = Math.max(6, Math.round(w / 10)), mean = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
      mean[y * w + x] = (I[y1 * W1 + x1] - I[y0 * W1 + x1] - I[y1 * W1 + x0] + I[y0 * W1 + x0]) / ((x1 - x0) * (y1 - y0));
    }
  }
  return mean;
}

/** The outline search: the change across each pixel, the outlines (thickened by 1 px so a small gap does not join two pieces), and the pieces between them. */
function outlinePieces(/** @type {Float32Array} */ g, /** @type {number} */ w, /** @type {number} */ h, /** @type {any} */ dbg) {
  const n = w * h, mag = new Float32Array(n), hist = new Uint32Array(256);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    const gx = (g[i - w + 1] + 2 * g[i + 1] + g[i + w + 1]) - (g[i - w - 1] + 2 * g[i - 1] + g[i + w - 1]);
    const gy = (g[i + w - 1] + 2 * g[i + w] + g[i + w + 1]) - (g[i - w - 1] + 2 * g[i - w] + g[i - w + 1]);
    const m = Math.hypot(gx, gy) / 4; mag[i] = m; hist[Math.min(255, m | 0)]++;
  }
  let acc = 0, med = 0; const half = ((w - 2) * (h - 2)) / 2;
  for (let k = 0; k < 256; k++) { acc += hist[k]; if (acc >= half) { med = k + 0.5; break; } }
  const T = Math.max(OUTLINE_MIN, OUTLINE_NOISE_K * med);
  if (dbg) dbg.outlineT = Math.round(T * 10) / 10;
  const edge = new Uint8Array(n);
  for (let i = 0; i < n; i++) if (mag[i] >= T) edge[i] = 1;
  // thicken by one pixel: a row pass then a column pass
  const t1 = new Uint8Array(n);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; t1[i] = edge[i] | (x > 0 ? edge[i - 1] : 0) | (x < w - 1 ? edge[i + 1] : 0); }
  const free = new Uint8Array(n);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; free[i] = (t1[i] | (y > 0 ? t1[i - w] : 0) | (y < h - 1 ? t1[i + w] : 0)) ? 0 : 1; }
  return pieces(free, g, w, h, 0, 2, dbg);
}

/**
 * The connected pieces of a mask, each checked as a sheet.
 * @param {Uint8Array} mask @param {Float32Array} g @param {number} w @param {number} h @param {number} margin  0 for the outline search
 * @param {number} inset  how far (px) the piece's border lies inside the real edge (the outline is thickened)
 * @param {any} dbg @returns {Candidate[]}
 */
function pieces(mask, g, w, h, margin, inset, dbg) {
  const rmin = new Int32Array(h).fill(1 << 30), rmax = new Int32Array(h).fill(-1);
  const total = w * h, seen = new Uint8Array(total), stack = new Int32Array(total);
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
    if (touches) { bump(dbg, "border"); continue; }
    if (area < AREA_MIN * total || area > AREA_MAX * total) { if (area > 0.0002 * total) bump(dbg, "size"); continue; }
    const c = checkSheet(g, w, h, edge, Math.max(area, Math.min(span, area * HOLES_MAX_GAIN)), inset, margin, dbg);
    if (c) out.push(c);
  }
  return out;
}

const bump = (/** @type {any} */ dbg, /** @type {string} */ k) => { if (dbg) { dbg.rej = dbg.rej || {}; dbg.rej[k] = (dbg.rej[k] || 0) + 1; } };
/** The closest miss, for reading from the phone why no sheet was found. */
const near = (/** @type {any} */ dbg, /** @type {any} */ o) => { if (dbg && (!dbg.near || (o.score ?? 0) > (dbg.near.score ?? 0))) dbg.near = o; };
const r2 = (/** @type {number} */ v) => Math.round(v * 100) / 100;

/**
 * Is this piece a sheet? Its rough box first, then each side measured again along the side, then the shape tests on the measured sides.
 * @returns {Candidate|null}
 */
function checkSheet(/** @type {Float32Array} */ g, /** @type {number} */ w, /** @type {number} */ h, /** @type {number[]} */ pts, /** @type {number} */ filled, /** @type {number} */ inset, /** @type {number} */ margin, /** @type {any} */ dbg) {
  const rect = minRect(pts); if (!rect || rect.short < 6) { bump(dbg, "thin"); return null; }
  const ratio0 = rect.long / rect.short, fill0 = filled / (rect.long * rect.short);
  if (Math.abs(ratio0 - A4_RATIO) / A4_RATIO > 0.3 || fill0 < 0.6) { bump(dbg, "shape"); if (filled > 0.0005 * w * h) near(dbg, { why: "shape", ratio: r2(ratio0), fill: r2(fill0), longPx: Math.round(rect.long), margin, score: 0 }); return null; }
  const c = rect.corners, cx = (c[0].x + c[1].x + c[2].x + c[3].x) / 4, cy = (c[0].y + c[1].y + c[2].y + c[3].y) / 4;
  /** @type {Array<{p: Pt, d: Pt, rms: number, inV: number, outV: number}>} */ const lines = [];
  for (let i = 0; i < 4; i++) {
    const L = measureSide(g, w, h, c[i], c[(i + 1) % 4], cx, cy, rect.short);
    if (!L) { bump(dbg, "side"); near(dbg, { why: "side", ratio: r2(ratio0), fill: r2(fill0), longPx: Math.round(rect.long), margin, score: 0.1 }); return null; }
    const len = Math.hypot(c[(i + 1) % 4].x - c[i].x, c[(i + 1) % 4].y - c[i].y);
    if (L.rms > Math.max(STRAIGHT_MAX_PX, STRAIGHT_MAX_SHARE * len)) { bump(dbg, "straight"); near(dbg, { why: "straight", rms: r2(L.rms), longPx: Math.round(rect.long), margin, score: 0.2 }); return null; }
    lines.push(L);
  }
  // the corners where the measured sides meet; corner i joins side i-1 and side i
  /** @type {Pt[]} */ const K = [];
  for (let i = 0; i < 4; i++) {
    const a = lines[(i + 3) % 4], b = lines[i], k = cross(a, b);
    if (!k) { bump(dbg, "corner"); return null; }
    const ang = Math.acos(Math.min(1, Math.abs(a.d.x * b.d.x + a.d.y * b.d.y))) * 180 / Math.PI;
    if (Math.abs(90 - ang) > CORNER_TOL_DEG) { bump(dbg, "corner"); near(dbg, { why: "corner", deg: Math.round(ang), longPx: Math.round(rect.long), margin, score: 0.3 }); return null; }
    K.push(k);
  }
  const S = [0, 1, 2, 3].map(i => Math.hypot(K[(i + 1) % 4].x - K[i].x, K[(i + 1) % 4].y - K[i].y));
  if (Math.abs(S[0] - S[2]) / Math.max(S[0], S[2]) > SIDES_TOL || Math.abs(S[1] - S[3]) / Math.max(S[1], S[3]) > SIDES_TOL) { bump(dbg, "sides"); near(dbg, { why: "sides", sides: S.map(Math.round), margin, score: 0.4 }); return null; }
  const a02 = (S[0] + S[2]) / 2, a13 = (S[1] + S[3]) / 2, longPx = Math.max(a02, a13), shortPx = Math.min(a02, a13), ratio = longPx / shortPx;
  if (Math.abs(ratio - A4_RATIO) / A4_RATIO > RATIO_TOL) { bump(dbg, "ratio"); near(dbg, { why: "ratio", ratio: r2(ratio), longPx: Math.round(longPx), margin, score: 0.5 }); return null; }
  const quad = Math.abs(shoelace(K)), fill = Math.min(1, (filled + inset * (S[0] + S[1] + S[2] + S[3])) / quad);
  if (fill < FILL_UPRIGHT) { bump(dbg, "fill"); near(dbg, { why: "fill", fill: r2(fill), longPx: Math.round(longPx), margin, score: 0.6 }); return null; }
  // the corners are filled (a rounded shape is not), measured just inside each corner against the sheet's inside and outside next to it
  const inV = lines.reduce((t, L) => t + L.inV, 0) / 4, outV = lines.reduce((t, L) => t + L.outV, 0) / 4, mx = (K[0].x + K[1].x + K[2].x + K[3].x) / 4, my = (K[0].y + K[1].y + K[2].y + K[3].y) / 4;
  const dIn = Math.max(2, 0.06 * shortPx);
  for (const k of K) {
    const dl = Math.hypot(mx - k.x, my - k.y) || 1, v = bil(g, w, h, k.x + (mx - k.x) / dl * dIn * 1.414, k.y + (my - k.y) / dl * dIn * 1.414);
    if (v === null || Math.abs(inV - outV) < 1e-6 || (v - outV) / (inV - outV) < CORNER_FILL_MIN) { bump(dbg, "round"); near(dbg, { why: "round", longPx: Math.round(longPx), margin, score: 0.7 }); return null; }
  }
  const e = edgeStep(g, w, h, K);
  if (e < EDGE_MIN) { bump(dbg, "edge"); near(dbg, { why: "edge", edge: r2(e), longPx: Math.round(longPx), margin, score: 0.8 }); return null; }
  const longIs02 = a02 >= a13;
  // the middle line along the long side: from the middle of one short side to the middle of the other
  /** @type {[Pt, Pt]} */ const ends = longIs02 ? [half(K[1], K[2]), half(K[3], K[0])] : [half(K[0], K[1]), half(K[2], K[3])];
  if (ends[0].y > ends[1].y || (ends[0].y === ends[1].y && ends[0].x > ends[1].x)) ends.reverse();
  const straight = Math.max(...lines.map(L => L.rms));
  const ratioFit = 1 - Math.abs(ratio - A4_RATIO) / A4_RATIO / RATIO_TOL * 0.5;
  const score = fill * ratioFit * Math.min(1, e / 30) * (1 - Math.min(0.5, straight / 4));
  return { kind: "upright", ends, corners: K, longPx, shortPx, ratio, fill, edge: e, straight, score, margin };
}

const half = (/** @type {Pt} */ a, /** @type {Pt} */ b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const shoelace = (/** @type {Pt[]} */ p) => p.reduce((t, a, i) => { const b = p[(i + 1) % p.length]; return t + (a.x * b.y - b.x * a.y) / 2; }, 0);

/** Where two lines (a point and a direction each) meet; null when they are nearly parallel. */
function cross(/** @type {{p: Pt, d: Pt}} */ a, /** @type {{p: Pt, d: Pt}} */ b) {
  const den = a.d.x * b.d.y - a.d.y * b.d.x; if (Math.abs(den) < 1e-6) return null;
  const t = ((b.p.x - a.p.x) * b.d.y - (b.p.y - a.p.y) * b.d.x) / den;
  return { x: a.p.x + a.d.x * t, y: a.p.y + a.d.y * t };
}

/**
 * One side measured again: at points along the side, the place across it where the picture changes most (to a fraction of a pixel), then the straight line through those places.
 * @returns {{p: Pt, d: Pt, rms: number, inV: number, outV: number}|null}
 */
function measureSide(/** @type {Float32Array} */ g, /** @type {number} */ w, /** @type {number} */ h, /** @type {Pt} */ a, /** @type {Pt} */ b, /** @type {number} */ cx, /** @type {number} */ cy, /** @type {number} */ shortSide) {
  const len = Math.hypot(b.x - a.x, b.y - a.y); if (len < 4) return null;
  let nx = (a.y - b.y) / len, ny = (b.x - a.x) / len;
  if (((a.x + b.x) / 2 - cx) * nx + ((a.y + b.y) / 2 - cy) * ny < 0) { nx = -nx; ny = -ny; }      // outward
  const R = Math.max(3, Math.min(8, shortSide * 0.12)), STEP = 0.5, m = Math.round(2 * R / STEP) + 1;
  const n = Math.max(8, Math.min(80, Math.floor(len / 1.5)));
  /** @type {number[]} */ const xs = [];
  /** @type {number[]} */ const ys = [];
  let inT = 0, outT = 0, nIO = 0;
  const prof = new Float32Array(m);
  for (let k = 0; k < n; k++) {
    const t = 0.12 + 0.76 * (k + 0.5) / n, px = a.x + (b.x - a.x) * t, py = a.y + (b.y - a.y) * t;
    let ok = true;
    for (let j = 0; j < m; j++) { const s = -R + j * STEP, v = bil(g, w, h, px + nx * s, py + ny * s); if (v === null) { ok = false; break; } prof[j] = v; }
    if (!ok) continue;
    inT += prof[0]; outT += prof[m - 1]; nIO++;
    const sgn = prof[0] >= prof[m - 1] ? 1 : -1;
    let best = -1, bj = -1;
    for (let j = 1; j < m - 1; j++) { const d = sgn * (prof[j - 1] - prof[j + 1]); if (d > best) { best = d; bj = j; } }
    if (bj < 2 || bj > m - 3 || best <= 1) continue;
    // the middle of the change: the weighted centre of the run around the strongest change (a blurred edge changes evenly over 2 or 3 px, so the strongest single place
    // would sit at one end of that run and read every side short)
    let lo = bj, hi = bj; const half = best / 2;
    while (lo > 1 && sgn * (prof[lo - 2] - prof[lo]) >= half) lo--;
    while (hi < m - 2 && sgn * (prof[hi] - prof[hi + 2]) >= half) hi++;
    let sw = 0, sj = 0; for (let j = lo; j <= hi; j++) { const d = sgn * (prof[j - 1] - prof[j + 1]) - half; if (d > 0) { sw += d; sj += d * j; } }
    const s = -R + (sw > 0 ? sj / sw : bj) * STEP;
    xs.push(px + nx * s); ys.push(py + ny * s);
  }
  if (xs.length < SIDE_SEEN_MIN * n || !nIO) return null;
  // a straight line through the points, then again without the points far from it (a hand, a shadow, a fold over the edge)
  let L = fitLine(xs, ys, null);
  const res = xs.map((x, i) => Math.abs((x - L.p.x) * -L.d.y + (ys[i] - L.p.y) * L.d.x)), sorted = [...res].sort((p, q) => p - q), lim = Math.max(1.5, 3 * sorted[sorted.length >> 1]);
  const keep = res.map(r => r <= lim);
  if (keep.filter(Boolean).length < SIDE_SEEN_MIN * n) return null;
  L = fitLine(xs, ys, keep);
  let ss = 0, nk = 0; for (let i = 0; i < xs.length; i++) if (keep[i]) { const r = (xs[i] - L.p.x) * -L.d.y + (ys[i] - L.p.y) * L.d.x; ss += r * r; nk++; }
  return { p: L.p, d: L.d, rms: Math.sqrt(ss / nk), inV: inT / nIO, outV: outT / nIO };
}

/** The straight line closest to the points (total least squares): a point on it and its direction. */
function fitLine(/** @type {number[]} */ xs, /** @type {number[]} */ ys, /** @type {boolean[]|null} */ keep) {
  let n = 0, mx = 0, my = 0;
  for (let i = 0; i < xs.length; i++) if (!keep || keep[i]) { mx += xs[i]; my += ys[i]; n++; }
  mx /= n; my /= n;
  let sxx = 0, syy = 0, sxy = 0;
  for (let i = 0; i < xs.length; i++) if (!keep || keep[i]) { const dx = xs[i] - mx, dy = ys[i] - my; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; }
  const th = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  return { p: { x: mx, y: my }, d: { x: Math.cos(th), y: Math.sin(th) } };
}

/** The picture's value between pixels (bilinear); null outside the picture. */
function bil(/** @type {Float32Array} */ g, /** @type {number} */ w, /** @type {number} */ h, /** @type {number} */ x, /** @type {number} */ y) {
  if (x < 0 || y < 0 || x > w - 1 || y > h - 1) return null;
  const x0 = Math.min(w - 2, Math.floor(x)), y0 = Math.min(h - 2, Math.floor(y)), fx = x - x0, fy = y - y0, i = y0 * w + x0;
  return g[i] * (1 - fx) * (1 - fy) + g[i + 1] * fx * (1 - fy) + g[i + w] * (1 - fx) * fy + g[i + w + 1] * fx * fy;
}

/**
 * How sharp the sheet's edges are: for each side, the median step between 3 px inside and 3 px outside along the middle of the side; the smallest of the four.
 * A reflection or a patch of light fades slowly and gives a small or soft step.
 */
function edgeStep(/** @type {Float32Array} */ g, /** @type {number} */ w, /** @type {number} */ h, /** @type {Pt[]} */ c) {
  const cx = (c[0].x + c[1].x + c[2].x + c[3].x) / 4, cy = (c[0].y + c[1].y + c[2].y + c[3].y) / 4;
  const sideMin = Math.min(...[0, 1, 2, 3].map(i => Math.hypot(c[(i + 1) % 4].x - c[i].x, c[(i + 1) % 4].y - c[i].y)));
  const d = Math.max(1.5, Math.min(3, sideMin / 4));
  /** @type {number[]} */ const steps = [];
  for (let i = 0; i < 4; i++) {
    const a = c[i], b = c[(i + 1) % 4], len = Math.hypot(b.x - a.x, b.y - a.y);
    let nx = (a.y - b.y) / (len || 1), ny = (b.x - a.x) / (len || 1);
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2; if ((mx - cx) * nx + (my - cy) * ny < 0) { nx = -nx; ny = -ny; }
    /** @type {number[]} */ const v = [], soft = [];
    const n = Math.max(3, Math.floor(len / 2));
    for (let k = 0; k < n; k++) {
      const t = 0.15 + 0.7 * (k + 0.5) / n, px = a.x + (b.x - a.x) * t, py = a.y + (b.y - a.y) * t;
      const inn = bil(g, w, h, px - nx * d, py - ny * d), out = bil(g, w, h, px + nx * d, py + ny * d), far = bil(g, w, h, px + nx * 6, py + ny * 6);
      if (inn !== null && out !== null) { const st = Math.abs(inn - out); v.push(st); if (far !== null && st > 0) soft.push(Math.abs(out - far) / st); }
    }
    if (!v.length) return 0;
    v.sort((p, q) => p - q); soft.sort((p, q) => p - q);
    if (soft.length && soft[soft.length >> 1] > SOFT_MAX) return 0;      // a soft edge: a reflection or a patch of light
    steps.push(v[v.length >> 1]);
  }
  return Math.min(...steps);
}

/**
 * The smallest rectangle (any angle) around some points: its corners (in order round the rectangle) and its sides. Only a first guess: the sides are then measured again.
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
  const corners = [at2(u0 - 0.5, v0 - 0.5), at2(u1 + 0.5, v0 - 0.5), at2(u1 + 0.5, v1 + 0.5), at2(u0 - 0.5, v1 + 0.5)];
  const du = u1 - u0 + 1, dv = v1 - v0 + 1;
  return { corners, long: Math.max(du, dv), short: Math.min(du, dv) };
}
