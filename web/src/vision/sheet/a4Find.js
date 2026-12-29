// Finds every A4 sheet facing the camera in a picture and says how sure it is of each. Pure: picture values in,
// numbers out; no model, no network. The decision is made on the SHAPE, not on a colour: a candidate must be a
// four-sided shape with straight sides, square corners, opposite sides of the same length and the sides in the
// ratio 1.414 (whatever the turn), with a sharp step all round. Candidates come from two searches, so a sheet is
// found on any background:
// outline: the picture is cut along every place where it changes sharply; a sheet is a closed piece inside such an
// outline (a white sheet on a yellow wall, on a white wall
// with a visible edge, in a dim room).
// brightness: a piece brighter than its surroundings (at three sensitivities), for a sheet whose outline is too
// faint to close all round.
// edges: straight pieces of edge, each with its bright side known; four of them that close a rectangle with the
// bright side inwards (as phone document
// scanners do). Found on a busy background, beside a cloth of nearly the same colour, and with the sheet covered
// in print. Every candidate's four sides are then measured again to a fraction of a pixel along the side, and the
// sheet's length is taken from those measured sides. The picture given is best made with `sheetPlane` (the
// brightness and the "whiteness" together): on a strongly coloured wall the whiteness carries the sheet's edge.
import { A4_RATIO } from "./a4Detect.js";

/**
 * Brightness search: how much brighter than its surroundings (grey levels) a pixel must be, from the clearest
 * sheet to the faintest. Provisional.
 */
export const MARGINS = Object.freeze([10, 6, 3]);

/** A sheet pixel must be at least this bright in itself. Provisional. */
export const MIN_BRIGHT = 40;

/**
 * The sheet covers between these shares of the picture. A sheet 3.5 m away in a 960 px picture is about 0.1 %
 * of it. Provisional.
 */
export const AREA_MIN = 0.0008;
export const AREA_MAX = 0.25;

/**
 * The sheet must fill this share of its measured four-sided shape (holes from printed text counted as filled).
 * Provisional.
 */
export const FILL_UPRIGHT = 0.82;

/** How far the measured side ratio may be from 1.414 (share). Provisional. */
export const RATIO_TOL = 0.12;

/** The step across each side (grey levels, 3 px inside against 3 px outside) must reach this. Provisional. */
export const EDGE_MIN = 3;

/**
 * An edge is sharp when the picture has settled 2 px outside it: the grey 6 px out may differ from the grey 2
 * px out by at most this share of the step. A reflection fades slowly. Provisional.
 */
export const SOFT_MAX = 0.35;

/**
 * Just outside a side (6 px out) the picture may come back towards the inside by at most this share of the
 * step: past a line of print it is paper again. Provisional.
 */
export const BACK_MAX = 0.6;

/**
 * Printed text leaves holes; the share filled is counted with the holes inside each row, but at most this many
 * times the piece itself. Provisional.
 */
export const HOLES_MAX_GAIN = 1.6;

/** A shape this close to the picture's border (px) may be cut off by it and is not used. */
export const BORDER_PX = 2;

/**
 * Outline search: a pixel is on an outline when the picture changes across it by at least this much (grey
 * levels over 2 px), and at least OUTLINE_NOISE_K times the picture's typical change. Provisional.
 */
export const OUTLINE_MIN = 4;
export const OUTLINE_NOISE_K = 4;

/**
 * Straight sides: the measured edge points of a side may lie at most this far (px, root mean square) from its
 * straight line, or this share of the side if larger. Provisional.
 */
export const STRAIGHT_MAX_PX = 1.5;
// 16 Dec: was 0.9 px / 1.2 %; a real sheet on the phone measured 2.1 px on a 100 px side (paper bow, lens) and was
// missed
export const STRAIGHT_MAX_SHARE = 0.03;

/** A side must be measured at this share of its points at least (the rest hidden or unclear). Provisional. */
export const SIDE_SEEN_MIN = 0.6;

/** Edge search: a straight piece of edge must be at least this long (px) to be a side. Provisional. */
export const SEG_MIN_PX = 12;

/**
 * Edge search: the pixels of one piece of edge turn by at most this much (degrees) from the piece's direction.
 * Provisional.
 */
export const SEG_ANGLE_TOL_DEG = 22.5;

/**
 * Edge search: the threshold of a piece of edge, as a share of the outline threshold (thin edges are kept,
 * short ones are dropped by SEG_MIN_PX). Provisional.
 */
export const SEG_T_SHARE = 0.6;

/**
 * Edge search: each side of a rectangle must be covered at least this much by its piece of edge (the rest may
 * be hidden or faint). Provisional.
 */
export const SEG_COVER_MIN = 0.4;

/** Edge search: the most rectangles measured again per picture (the best first). */
export const SEG_MAX_QUADS = 24;

/**
 * Edge search: inside the sheet at least this share of the points must be as bright as paper (printed text is
 * dark). Provisional.
 */
export const SEG_PAPER_MIN = 0.5;

/** Each corner may be this far from 90 degrees (a phone not quite square to the wall). Provisional. */
export const CORNER_TOL_DEG = 15;

/** Opposite sides may differ by this share (the same allowance for a phone not quite square). Provisional. */
export const SIDES_TOL = 0.15;

/**
 * Just inside each corner the picture must be this close to the sheet (0 = like the outside, 1 = like the
 * inside): a rounded shape (a sink, a plate) has empty corners. Provisional.
 */
export const CORNER_FILL_MIN = 0.6;

/**
 * One corner may look empty: writing or tape there is as dark as the wall. A rounded shape is empty at all
 * four. Own design, 24 Dec 2026.
 */
export const CORNERS_EMPTY_MAX = 1;

/**
 * @typedef {{x: number, y: number}} Pt
 * @typedef {{kind: "upright", ends: [Pt, Pt], corners: Pt[], longPx: number, shortPx: number, ratio: number,
 *   fill: number, edge: number, straight: number, score: number, margin: number}} Candidate
 */

/**
 * The picture to search, from camera pixels (RGBA): the mean of the brightness and the "whiteness" (the weakest
 * of red, green and blue). A white sheet is high in both; a yellow, green or red wall is low in whiteness, so
 * the sheet's edge stays strong there even where the brightness is nearly the same.
 * @param {Uint8ClampedArray|Uint8Array} rgba @param {number} n pixels @returns {Uint8Array}
 */
export function sheetPlane(rgba, n) {
  const o = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const r = rgba[4 * i];
    const g = rgba[4 * i + 1];
    const b = rgba[4 * i + 2];
    const y = (r * 77 + g * 150 + b * 29) >> 8;
    const m = r < g ? (r < b ? r : b) : g < b ? g : b;
    o[i] = (y + m) >> 1;
  }
  return o;
}

/**
 * @param {Uint8Array|Uint8ClampedArray|number[]} gray w*h values (best from sheetPlane), row by row
 * @param {number} w @param {number} h
 * @param {{all?: boolean, dbg?: any}} [opt] all: run every brightness sensitivity even after a sheet was found
 *   (the scale picker's careful look); dbg: why shapes were passed over
 * @returns {Candidate[]} best first (empty when none)
 */
export function findA4(gray, w, h, opt = {}) {
  const g = blur3(gray, w, h);
  const dbg = opt.dbg;
  const G = gradient(g, w, h);
  if (dbg) dbg.outlineT = Math.round(G.T * 10) / 10;
  /** @type {Candidate[]} */ const all = [];
  // the edge search first (it copes with busy backgrounds and print); the other two only when it finds nothing, or
  // in the picker's careful look (all)
  for (const c of edgePieces(g, w, h, G, dbg)) all.push(c);
  if (!all.length || opt.all) {
    for (const c of outlinePieces(g, w, h, G, dbg)) all.push(c);
  }
  const mean = all.length && !opt.all ? null : localMean(g, w, h);
  for (const margin of mean ? MARGINS : []) {
    const mask = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++)
      if (g[i] >= MIN_BRIGHT && g[i] > /** @type {Float32Array} */ (mean)[i] + margin) mask[i] = 1;
    const got = pieces(mask, g, w, h, margin, 0.5, dbg);
    for (const c of got) all.push(c);
    if (got.length && !opt.all) break;
  }
  // the same sheet found by both searches or at several sensitivities: keep the best of each place
  all.sort((a, b) => b.score - a.score);
  /** @type {Candidate[]} */ const kept = [];
  for (const c of all) {
    const m = mid(c);
    if (
      kept.every(
        k => Math.hypot(mid(k).x - m.x, mid(k).y - m.y) > 0.03 * w || Math.abs(k.longPx - c.longPx) / k.longPx > 0.15,
      )
    )
      kept.push(c);
  }
  return kept;
}

/**
 * findA4 in a box of the picture only (the live look once a sheet is locked: the box around it), the results in
 * the whole picture's px.
 * @param {Uint8Array|Uint8ClampedArray} gray @param {number} w @param {number} h @param {{x0: number, y0:
 *   number, x1: number, y1: number}} box px, clamped to the picture
 * @param {{all?: boolean, dbg?: any}} [opt] @returns {Candidate[]}
 */
export function findA4In(gray, w, h, box, opt = {}) {
  const x0 = Math.max(0, Math.floor(box.x0));
  const y0 = Math.max(0, Math.floor(box.y0));
  const x1 = Math.min(w, Math.ceil(box.x1));
  const y1 = Math.min(h, Math.ceil(box.y1));
  const bw = x1 - x0;
  const bh = y1 - y0;
  if (bw < 24 || bh < 24) return [];
  const sub = new Uint8Array(bw * bh);
  for (let y = 0; y < bh; y++) sub.set(gray.subarray((y + y0) * w + x0, (y + y0) * w + x1), y * bw);
  const mv = (/** @type {Pt} */ p) => ({ x: p.x + x0, y: p.y + y0 });
  // the area limits are shares of the picture: inside a box they are shares of the box, so a sheet filling much of
  // the box is still taken
  return findA4(sub, bw, bh, opt).map(c => ({
    ...c,
    ends: /** @type {[Pt, Pt]} */ ([mv(c.ends[0]), mv(c.ends[1])]),
    corners: c.corners.map(mv),
  }));
}

/** @param {{ends: Pt[]}} c @returns {Pt} */
export const mid = c => ({ x: (c.ends[0].x + c.ends[1].x) / 2, y: (c.ends[0].y + c.ends[1].y) / 2 });

/** 3 x 3 mean, to quiet the camera's noise. */
function blur3(/** @type {ArrayLike<number>} */ s, /** @type {number} */ w, /** @type {number} */ h) {
  const o = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let t = 0;
      let n = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= h) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          if (xx < 0 || xx >= w) continue;
          t += s[yy * w + xx];
          n++;
        }
      }
      o[y * w + x] = t / n;
    }
  }
  return o;
}

/** The mean around each pixel (a square a tenth of the picture wide). */
function localMean(/** @type {Float32Array} */ g, /** @type {number} */ w, /** @type {number} */ h) {
  const W1 = w + 1;
  const I = new Float64Array(W1 * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      row += g[y * w + x];
      I[(y + 1) * W1 + x + 1] = I[y * W1 + x + 1] + row;
    }
  }
  const r = Math.max(6, Math.round(w / 10));
  const mean = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r);
    const y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r);
      const x1 = Math.min(w, x + r + 1);
      mean[y * w + x] =
        (I[y1 * W1 + x1] - I[y0 * W1 + x1] - I[y1 * W1 + x0] + I[y0 * W1 + x0]) / ((x1 - x0) * (y1 - y0));
    }
  }
  return mean;
}

/**
 * The change across each pixel (Sobel, in grey levels over 2 px), its direction, and the outline threshold.
 * @returns {{gx: Float32Array, gy: Float32Array, mag: Float32Array, T: number, Tq: number}}
 */
function gradient(/** @type {Float32Array} */ g, /** @type {number} */ w, /** @type {number} */ h) {
  const n = w * h;
  const gxA = new Float32Array(n);
  const gyA = new Float32Array(n);
  const mag = new Float32Array(n);
  const hist = new Uint32Array(256);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const gx = (g[i - w + 1] + 2 * g[i + 1] + g[i + w + 1] - (g[i - w - 1] + 2 * g[i - 1] + g[i + w - 1])) / 4;
      const gy = (g[i + w - 1] + 2 * g[i + w] + g[i + w + 1] - (g[i - w - 1] + 2 * g[i - w] + g[i - w + 1])) / 4;
      const m = Math.hypot(gx, gy);
      gxA[i] = gx;
      gyA[i] = gy;
      mag[i] = m;
      hist[Math.min(255, m | 0)]++;
    }
  }
  let acc = 0;
  let med = 0;
  let q1 = -1;
  const half = ((w - 2) * (h - 2)) / 2;
  for (let k = 0; k < 256; k++) {
    acc += hist[k];
    if (q1 < 0 && acc >= half / 2) q1 = k + 0.5;
    if (acc >= half) {
      med = k + 0.5;
      break;
    }
  }
  // T: the outline threshold (from the typical change); Tq: from the calm quarter of the picture, which a busy
  // cloth does not raise (the edge search)
  return {
    gx: gxA,
    gy: gyA,
    mag,
    T: Math.max(OUTLINE_MIN, OUTLINE_NOISE_K * med),
    Tq: Math.max(OUTLINE_MIN * 0.75, OUTLINE_NOISE_K * Math.max(0, q1)),
  };
}

/**
 * The outline search: the outlines (thickened by 1 px so a small gap does not join two pieces), and the pieces
 * between them.
 */
function outlinePieces(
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
function pieces(mask, g, w, h, margin, inset, dbg) {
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

const bump = (/** @type {any} */ dbg, /** @type {string} */ k) => {
  if (dbg) {
    dbg.rej = dbg.rej || {};
    dbg.rej[k] = (dbg.rej[k] || 0) + 1;
  }
};

/** The closest miss, for reading from the phone why no sheet was found. */
const near = (/** @type {any} */ dbg, /** @type {any} */ o) => {
  if (dbg && (!dbg.near || (o.score ?? 0) > (dbg.near.score ?? 0))) dbg.near = o;
};

const r2 = (/** @type {number} */ v) => Math.round(v * 100) / 100;

/**
 * Is this piece a sheet? Its rough box first, then each side measured again along the side, then the shape
 * tests on the measured sides.
 * @returns {Candidate|null}
 */
function checkSheet(
  /** @type {Float32Array} */ g,
  /** @type {number} */ w,
  /** @type {number} */ h,
  /** @type {number[]} */ pts,
  /** @type {number} */ filled,
  /** @type {number} */ inset,
  /** @type {number} */ margin,
  /** @type {any} */ dbg,
) {
  const rect = minRect(pts);
  if (!rect || rect.short < 6) {
    bump(dbg, "thin");
    return null;
  }
  const ratio0 = rect.long / rect.short;
  const fill0 = filled / (rect.long * rect.short);
  if (Math.abs(ratio0 - A4_RATIO) / A4_RATIO > 0.3 || fill0 < 0.6) {
    bump(dbg, "shape");
    if (filled > 0.0005 * w * h)
      near(dbg, { why: "shape", ratio: r2(ratio0), fill: r2(fill0), longPx: Math.round(rect.long), margin, score: 0 });
    return null;
  }
  return refineQuad(g, w, h, rect.corners, rect.short, filled, inset, margin, dbg);
}

/**
 * A rough four-sided shape (corners in order round it) measured again: each side along its length, then the
 * shape tests on the measured sides. filled: the piece's area (holes of print counted) for the share it fills;
 * null for the edge search, which reads the inside instead (the share of points as bright as paper).
 * @returns {Candidate|null}
 */
function refineQuad(
  /** @type {Float32Array} */ g,
  /** @type {number} */ w,
  /** @type {number} */ h,
  /** @type {Pt[]} */ c,
  /** @type {number} */ shortGuess,
  /** @type {number|null} */ filled,
  /** @type {number} */ inset,
  /** @type {number} */ margin,
  /** @type {any} */ dbg,
) {
  const cx = (c[0].x + c[1].x + c[2].x + c[3].x) / 4;
  const cy = (c[0].y + c[1].y + c[2].y + c[3].y) / 4;
  /** @type {Array<{p: Pt, d: Pt, rms: number, inV: number, outV: number}>} */ const lines = [];
  for (let i = 0; i < 4; i++) {
    const L = measureSide(g, w, h, c[i], c[(i + 1) % 4], cx, cy, shortGuess, filled === null);
    if (!L) {
      bump(dbg, "side");
      near(dbg, { why: "side", longPx: Math.round(shortGuess * A4_RATIO), margin, score: 0.1 });
      return null;
    }
    const len = Math.hypot(c[(i + 1) % 4].x - c[i].x, c[(i + 1) % 4].y - c[i].y);
    if (L.rms > Math.max(STRAIGHT_MAX_PX, STRAIGHT_MAX_SHARE * len)) {
      bump(dbg, "straight");
      near(dbg, { why: "straight", rms: r2(L.rms), longPx: Math.round(shortGuess * A4_RATIO), margin, score: 0.2 });
      return null;
    }
    lines.push(L);
  }
  // the corners where the measured sides meet; corner i joins side i-1 and side i
  /** @type {Pt[]} */ const K = [];
  for (let i = 0; i < 4; i++) {
    const a = lines[(i + 3) % 4];
    const b = lines[i];
    const k = cross(a, b);
    if (!k) {
      bump(dbg, "corner");
      return null;
    }
    const ang = (Math.acos(Math.min(1, Math.abs(a.d.x * b.d.x + a.d.y * b.d.y))) * 180) / Math.PI;
    if (Math.abs(90 - ang) > CORNER_TOL_DEG) {
      bump(dbg, "corner");
      near(dbg, { why: "corner", deg: Math.round(ang), longPx: Math.round(shortGuess * A4_RATIO), margin, score: 0.3 });
      return null;
    }
    K.push(k);
  }
  const S = [0, 1, 2, 3].map(i => Math.hypot(K[(i + 1) % 4].x - K[i].x, K[(i + 1) % 4].y - K[i].y));
  if (
    Math.abs(S[0] - S[2]) / Math.max(S[0], S[2]) > SIDES_TOL ||
    Math.abs(S[1] - S[3]) / Math.max(S[1], S[3]) > SIDES_TOL
  ) {
    bump(dbg, "sides");
    near(dbg, { why: "sides", sides: S.map(Math.round), margin, score: 0.4 });
    return null;
  }
  const a02 = (S[0] + S[2]) / 2;
  const a13 = (S[1] + S[3]) / 2;
  const longPx = Math.max(a02, a13);
  const shortPx = Math.min(a02, a13);
  const ratio = longPx / shortPx;
  if (Math.abs(ratio - A4_RATIO) / A4_RATIO > RATIO_TOL) {
    bump(dbg, "ratio");
    near(dbg, { why: "ratio", ratio: r2(ratio), longPx: Math.round(longPx), margin, score: 0.5 });
    return null;
  }
  const inV = lines.reduce((t, L) => t + L.inV, 0) / 4;
  const outV = lines.reduce((t, L) => t + L.outV, 0) / 4;
  const mx = (K[0].x + K[1].x + K[2].x + K[3].x) / 4;
  const my = (K[0].y + K[1].y + K[2].y + K[3].y) / 4;
  let fill;
  if (filled !== null) {
    fill = Math.min(1, (filled + inset * (S[0] + S[1] + S[2] + S[3])) / Math.abs(shoelace(K)));
    if (fill < FILL_UPRIGHT) {
      bump(dbg, "fill");
      near(dbg, { why: "fill", fill: r2(fill), longPx: Math.round(longPx), margin, score: 0.6 });
      return null;
    }
  } else {
    // the edge search: the inside must be paper (brighter than the outside) at most points; print is dark and may
    // cover the rest
    if (inV - outV < EDGE_MIN) {
      bump(dbg, "dark");
      return null;
    }
    let paper = 0;
    let nPts = 0;
    for (let a = 1; a <= 9; a++) {
      for (let b = 1; b <= 9; b++) {
        const u = 0.1 + (0.8 * (a - 1)) / 8;
        const v = 0.1 + (0.8 * (b - 1)) / 8;
        const top = { x: K[0].x + (K[1].x - K[0].x) * u, y: K[0].y + (K[1].y - K[0].y) * u };
        const bot = { x: K[3].x + (K[2].x - K[3].x) * u, y: K[3].y + (K[2].y - K[3].y) * u };
        const val = bil(g, w, h, top.x + (bot.x - top.x) * v, top.y + (bot.y - top.y) * v);
        if (val === null) continue;
        nPts++;
        if (val - outV >= 0.5 * (inV - outV)) paper++;
      }
    }
    fill = nPts ? paper / nPts : 0;
    if (fill < SEG_PAPER_MIN) {
      bump(dbg, "paper");
      near(dbg, { why: "paper", fill: r2(fill), longPx: Math.round(longPx), margin, score: 0.6 });
      return null;
    }
  }
  // the corners are filled (a rounded shape is not): just inside each corner against the sheet and the wall beside
  // that same corner, as the light may differ from one corner to the next
  const dIn = Math.max(2, 0.06 * shortPx);
  let empty = 0;
  for (let i = 0; i < 4; i++) if (!cornerFilled(g, w, h, K, i, mx, my, dIn, inV - outV)) empty++;
  if (empty > CORNERS_EMPTY_MAX) {
    bump(dbg, "round");
    near(dbg, { why: "round", empty, longPx: Math.round(longPx), margin, score: 0.7 });
    return null;
  }
  const e = edgeStep(g, w, h, K);
  if (e < EDGE_MIN) {
    bump(dbg, "edge");
    near(dbg, { why: "edge", edge: r2(e), longPx: Math.round(longPx), margin, score: 0.8 });
    return null;
  }
  const longIs02 = a02 >= a13;
  // the middle line along the long side: from the middle of one short side to the middle of the other
  /** @type {[Pt, Pt]} */ const ends = longIs02
    ? [half(K[1], K[2]), half(K[3], K[0])]
    : [half(K[0], K[1]), half(K[2], K[3])];
  if (ends[0].y > ends[1].y || (ends[0].y === ends[1].y && ends[0].x > ends[1].x)) ends.reverse();
  const straight = Math.max(...lines.map(L => L.rms));
  const ratioFit = 1 - (Math.abs(ratio - A4_RATIO) / A4_RATIO / RATIO_TOL) * 0.5;
  const score = fill * ratioFit * Math.min(1, e / 30) * (1 - Math.min(0.5, straight / 4));
  return { kind: "upright", ends, corners: K, longPx, shortPx, ratio, fill, edge: e, straight, score, margin };
}

/**
 * Is corner i of the measured shape K filled? The place just inside it is compared with the sheet (a little way
 * along its two sides, 3 px in; the middle value, so print does not count) and with the wall just outside the
 * corner.
 * @param {Float32Array} g @param {number} w @param {number} h @param {Pt[]} K @param {number} i @param {number}
 *   mx @param {number} my the shape's middle @param {number} dIn px @param {number} step the sheet's step against
 *   the wall, all round
 */
function cornerFilled(g, w, h, K, i, mx, my, dIn, step) {
  const k = K[i];
  const dl = Math.hypot(mx - k.x, my - k.y) || 1;
  const ux = (mx - k.x) / dl;
  const uy = (my - k.y) / dl;
  const at = (/** @type {number} */ d) => bil(g, w, h, k.x + ux * d, k.y + uy * d);
  const v = at(dIn * 1.414);
  const out = at(-dIn * 1.414);
  if (v === null || out === null) return false;
  /** @type {number[]} */ const ins = [];
  for (const o of [K[(i + 1) % 4], K[(i + 3) % 4]]) {
    const len = Math.hypot(o.x - k.x, o.y - k.y) || 1;
    const ax = (o.x - k.x) / len;
    const ay = (o.y - k.y) / len;
    let nx = -ay;
    let ny = ax;
    if (nx * (mx - k.x) + ny * (my - k.y) < 0) {
      nx = -nx;
      ny = -ny;
    }
    for (const t of [0.25, 0.35, 0.45]) {
      const q = bil(g, w, h, k.x + ax * len * t + nx * 3, k.y + ay * len * t + ny * 3);
      if (q !== null) ins.push(q);
    }
  }
  ins.sort((a, b) => a - b);
  const inn = ins[ins.length >> 1];
  const d = inn - out;
  return ins.length > 0 && Math.sign(d) === Math.sign(step) && Math.abs(d) > 1e-6 && (v - out) / d >= CORNER_FILL_MIN;
}

/**
 * The edge search: straight pieces of edge (thin, one direction each, the bright side known), then rectangles
 * of four of them with the bright side inwards, in the ratio of an A4 sheet, each measured again with
 * refineQuad. margin -1 marks these candidates.
 * @returns {Candidate[]}
 */
function edgePieces(
  /** @type {Float32Array} */ g,
  /** @type {number} */ w,
  /** @type {number} */ h,
  /** @type {{gx: Float32Array, gy: Float32Array, mag: Float32Array, T: number, Tq: number}} */ G,
  /** @type {any} */ dbg,
) {
  const T = Math.min(G.Tq, G.T * SEG_T_SHARE);
  if (dbg) dbg.segT = Math.round(T * 10) / 10;
  const segs = edgeSegments(g, w, h, G, T);
  if (dbg) dbg.segs = segs.length;
  segs.sort((a, b) => b.len - a.len);
  // a room has many long edges (door frames, stairs): keep enough that a small sheet's sides stay in
  if (segs.length > 400) segs.length = 400;
  // pairs of opposite sides: parallel, bright sides facing each other, overlapping along their length
  /** @type {Array<{a: number, b: number, dist: number, d: Pt}>} */ const pairs = [];
  const sinPar = Math.sin((12 * Math.PI) / 180);
  for (let i = 0; i < segs.length; i++) {
    for (let j = i + 1; j < segs.length; j++) {
      const A = segs[i];
      const B = segs[j];
      if (Math.abs(A.d.x * B.d.y - A.d.y * B.d.x) > sinPar || A.nIn.x * B.nIn.x + A.nIn.y * B.nIn.y > -0.8) continue;
      const ma = { x: A.p.x + (A.d.x * (A.t0 + A.t1)) / 2, y: A.p.y + (A.d.y * (A.t0 + A.t1)) / 2 };
      const mb = { x: B.p.x + (B.d.x * (B.t0 + B.t1)) / 2, y: B.p.y + (B.d.y * (B.t0 + B.t1)) / 2 };
      const dist = (mb.x - ma.x) * A.nIn.x + (mb.y - ma.y) * A.nIn.y;
      if (dist < 6) continue; // B lies on A's bright side
      if ((ma.x - mb.x) * B.nIn.x + (ma.y - mb.y) * B.nIn.y < 6) continue;
      const bt0 = (B.p.x + B.d.x * B.t0 - A.p.x) * A.d.x + (B.p.y + B.d.y * B.t0 - A.p.y) * A.d.y;
      const bt1 = (B.p.x + B.d.x * B.t1 - A.p.x) * A.d.x + (B.p.y + B.d.y * B.t1 - A.p.y) * A.d.y;
      const ov = Math.min(A.t1, Math.max(bt0, bt1)) - Math.max(A.t0, Math.min(bt0, bt1));
      if (ov < 0.3 * Math.min(A.len, B.len)) continue;
      pairs.push({ a: i, b: j, dist, d: A.d });
    }
  }
  if (dbg) dbg.pairs = pairs.length;
  // two pairs at right angles in the ratio of an A4 sheet: a rectangle; scored by how much of its sides the pieces
  // cover
  /** @type {Array<{K: Pt[], short: number, cover: number, rank: number}>} */ const quads = [];
  const cosPerp = Math.cos((75 * Math.PI) / 180);
  for (let i = 0; i < pairs.length; i++) {
    for (let j = i + 1; j < pairs.length; j++) {
      const P = pairs[i];
      const Q = pairs[j];
      if (Math.abs(P.d.x * Q.d.x + P.d.y * Q.d.y) > cosPerp) continue;
      const ratio = Math.max(P.dist, Q.dist) / Math.min(P.dist, Q.dist);
      if (Math.abs(ratio - A4_RATIO) / A4_RATIO > 0.25) continue;
      const s1 = segs[P.a];
      const s2 = segs[Q.a];
      const s3 = segs[P.b];
      const s4 = segs[Q.b];
      const order = [s1, s2, s3, s4];
      /** @type {Pt[]} */ const K = [];
      for (let k = 0; k < 4; k++) {
        const x = cross(order[(k + 3) % 4], order[k]);
        if (!x) break;
        K.push(x);
      }
      if (K.length < 4 || K.some(k => k.x < 1 || k.y < 1 || k.x > w - 2 || k.y > h - 2)) continue;
      // each side (from K[k] to K[k+1], on order[k]) is covered enough by the pieces of edge that lie on it with
      // the same bright side: an edge broken by a flower of nearly the sheet's colour, or by a fold, is several
      // pieces on one line
      let cover = 0;
      let ok = true;
      for (let k = 0; k < 4 && ok; k++) {
        const c = sideCover(segs, order[k], K[k], K[(k + 1) % 4]);
        if (c < SEG_COVER_MIN) ok = false;
        cover += c / 4;
      }
      if (!ok) continue;
      const area = Math.abs(shoelace(K));
      if (area < AREA_MIN * w * h || area > AREA_MAX * w * h) continue;
      // well covered and near the ratio of a sheet first (lines of print make rectangles too)
      const rank = cover * Math.max(0, 1 - Math.abs(ratio - A4_RATIO) / A4_RATIO / 0.25);
      if (quads.some(o => o.K.every((k, z) => Math.hypot(k.x - K[z].x, k.y - K[z].y) < 2))) continue;
      quads.push({ K, short: Math.min(P.dist, Q.dist), cover, rank });
    }
  }
  if (dbg) dbg.quads = quads.length;
  quads.sort((a, b) => b.rank - a.rank);
  /** @type {Candidate[]} */ const out = [];
  for (const q of quads.slice(0, SEG_MAX_QUADS)) {
    const c = refineQuad(g, w, h, q.K, q.short, null, 0, -1, dbg);
    if (c) out.push(c);
  }
  return out;
}

/**
 * Straight pieces of edge: thin edge pixels (the largest change across the edge, at least T) grouped while
 * their direction stays within SEG_ANGLE_TOL_DEG, each fitted with a straight line; pieces shorter than
 * SEG_MIN_PX or not straight are dropped. nIn points towards the brighter side.
 * @param {Float32Array} g @param {number} w @param {number} h @param {{gx: Float32Array, gy: Float32Array, mag:
 *   Float32Array}} G @param {number} T
 * @returns {Array<{p: Pt, d: Pt, nIn: Pt, t0: number, t1: number, len: number}>}
 */
function edgeSegments(g, w, h, G, T) {
  const n = w * h;
  const { gx, gy, mag } = G;
  // thin edges: a pixel is kept where the change is largest across the edge
  const thin = new Uint8Array(n);
  for (let y = 2; y < h - 2; y++) {
    for (let x = 2; x < w - 2; x++) {
      const i = y * w + x;
      const m = mag[i];
      if (m < T) continue;
      const ax = Math.abs(gx[i]);
      const ay = Math.abs(gy[i]);
      let j;
      if (ax > 2.414 * ay) j = 1;
      else if (ay > 2.414 * ax) j = w;
      else j = gx[i] > 0 === gy[i] > 0 ? w + 1 : w - 1;
      if (m >= mag[i - j] && m > mag[i + j]) thin[i] = 1;
    }
  }
  // pieces of edge: neighbouring thin pixels whose direction stays within SEG_ANGLE_TOL_DEG of the piece's
  const cosTol = Math.cos((SEG_ANGLE_TOL_DEG * Math.PI) / 180);
  const used = new Uint8Array(n);
  const stack = new Int32Array(n);
  /** @type {Array<{p: Pt, d: Pt, nIn: Pt, t0: number, t1: number, len: number}>} */ const segs = [];
  for (let s0 = 0; s0 < n; s0++) {
    if (!thin[s0] || used[s0]) continue;
    let sx = gx[s0] / mag[s0];
    let sy = gy[s0] / mag[s0];
    let sp = 0;
    /** @type {number[]} */ const px = [];
    const py = [];
    stack[sp++] = s0;
    used[s0] = 1;
    while (sp) {
      const p = stack[--sp];
      const x = p % w;
      const y = (p / w) | 0;
      px.push(x);
      py.push(y);
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const q = p + dy * w + dx;
          if (q < 0 || q >= n || !thin[q] || used[q]) continue;
          const ux = gx[q] / mag[q];
          const uy = gy[q] / mag[q];
          const L = Math.hypot(sx, sy);
          if ((ux * sx + uy * sy) / L < cosTol) continue;
          used[q] = 1;
          stack[sp++] = q;
          sx += ux;
          sy += uy;
        }
      }
    }
    if (px.length < SEG_MIN_PX) continue;
    const L = fitLine(px, py, null);
    let t0 = Infinity;
    let t1 = -Infinity;
    let ss = 0;
    for (let k = 0; k < px.length; k++) {
      const t = (px[k] - L.p.x) * L.d.x + (py[k] - L.p.y) * L.d.y;
      const r = (px[k] - L.p.x) * -L.d.y + (py[k] - L.p.y) * L.d.x;
      if (t < t0) t0 = t;
      if (t > t1) t1 = t;
      ss += r * r;
    }
    const len = t1 - t0 + 1;
    if (len < SEG_MIN_PX || Math.sqrt(ss / px.length) > STRAIGHT_MAX_PX) continue;
    const nl = Math.hypot(sx, sy);
    segs.push({ p: L.p, d: L.d, nIn: { x: sx / nl, y: sy / nl }, t0, t1, len }); // nIn: towards the brighter side
  }
  return segs;
}

/**
 * The straight pieces of edge of a picture (for other finders: the broad jump take-off tape). The same as the
 * A4 finder's edge search uses.
 * @param {ArrayLike<number>} gray @param {number} w @param {number} h
 * @returns {Array<{x0: number, y0: number, x1: number, y1: number, len: number, step: number}>} ends in px;
 *   step: the change across the edge (grey levels)
 */
export function lineSegments(gray, w, h) {
  const g = blur3(gray, w, h);
  const G = gradient(g, w, h);
  const T = Math.min(G.Tq, G.T * SEG_T_SHARE);
  return edgeSegments(g, w, h, G, T).map(q => {
    const mx = q.p.x + (q.d.x * (q.t0 + q.t1)) / 2;
    const my = q.p.y + (q.d.y * (q.t0 + q.t1)) / 2;
    const a = bil(g, w, h, mx + q.nIn.x * 2, my + q.nIn.y * 2);
    const b = bil(g, w, h, mx - q.nIn.x * 2, my - q.nIn.y * 2);
    return {
      x0: q.p.x + q.d.x * q.t0,
      y0: q.p.y + q.d.y * q.t0,
      x1: q.p.x + q.d.x * q.t1,
      y1: q.p.y + q.d.y * q.t1,
      len: q.len,
      step: a === null || b === null ? 0 : Math.abs(a - b),
    };
  });
}

/**
 * The share of the side from a to b covered by pieces of edge on its line (within 1.5 px and 4 degrees) with
 * the same bright side as S.
 * @param {Array<{p: Pt, d: Pt, nIn: Pt, t0: number, t1: number}>} segs @param {{nIn: Pt}} S @param {Pt} a
 *   @param {Pt} b
 */
function sideCover(segs, S, a, b) {
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  if (len < 1) return 0;
  const ux = (b.x - a.x) / len;
  const uy = (b.y - a.y) / len;
  const sin4 = Math.sin((4 * Math.PI) / 180);
  /** @type {Array<[number, number]>} */ const iv = [];
  for (const q of segs) {
    if (Math.abs(q.d.x * uy - q.d.y * ux) > sin4 || q.nIn.x * S.nIn.x + q.nIn.y * S.nIn.y < 0.9) continue;
    const e0 = { x: q.p.x + q.d.x * q.t0, y: q.p.y + q.d.y * q.t0 };
    const e1 = { x: q.p.x + q.d.x * q.t1, y: q.p.y + q.d.y * q.t1 };
    if (
      Math.abs((e0.x - a.x) * -uy + (e0.y - a.y) * ux) > 1.5 ||
      Math.abs((e1.x - a.x) * -uy + (e1.y - a.y) * ux) > 1.5
    )
      continue;
    const s0 = (e0.x - a.x) * ux + (e0.y - a.y) * uy;
    const s1 = (e1.x - a.x) * ux + (e1.y - a.y) * uy;
    const lo = Math.max(0, Math.min(s0, s1));
    const hi = Math.min(len, Math.max(s0, s1));
    if (hi > lo) iv.push([lo, hi]);
  }
  iv.sort((p, q) => p[0] - q[0]);
  let tot = 0;
  let cs = -1;
  let ce = -1;
  for (const [lo, hi] of iv) {
    if (lo > ce) {
      tot += ce - cs;
      cs = lo;
      ce = hi;
    } else ce = Math.max(ce, hi);
  }
  tot += ce - cs;
  return tot / len;
}

const half = (/** @type {Pt} */ a, /** @type {Pt} */ b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

const shoelace = (/** @type {Pt[]} */ p) =>
  p.reduce((t, a, i) => {
    const b = p[(i + 1) % p.length];
    return t + (a.x * b.y - b.x * a.y) / 2;
  }, 0);

/** Where two lines (a point and a direction each) meet; null when they are nearly parallel. */
function cross(/** @type {{p: Pt, d: Pt}} */ a, /** @type {{p: Pt, d: Pt}} */ b) {
  const den = a.d.x * b.d.y - a.d.y * b.d.x;
  if (Math.abs(den) < 1e-6) return null;
  const t = ((b.p.x - a.p.x) * b.d.y - (b.p.y - a.p.y) * b.d.x) / den;
  return { x: a.p.x + a.d.x * t, y: a.p.y + a.d.y * t };
}

/**
 * One side measured again: at points along the side, the place across it where the picture changes most (to a
 * fraction of a pixel), then the straight line through those places.
 * @returns {{p: Pt, d: Pt, rms: number, inV: number, outV: number}|null}
 */
function measureSide(
  /** @type {Float32Array} */ g,
  /** @type {number} */ w,
  /** @type {number} */ h,
  /** @type {Pt} */ a,
  /** @type {Pt} */ b,
  /** @type {number} */ cx,
  /** @type {number} */ cy,
  /** @type {number} */ shortSide,
  /** @type {boolean} */ fromEdges = false,
) {
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  if (len < 4) return null;
  let nx = (a.y - b.y) / len;
  let ny = (b.x - a.x) / len;
  if (((a.x + b.x) / 2 - cx) * nx + ((a.y + b.y) / 2 - cy) * ny < 0) {
    nx = -nx;
    ny = -ny;
  } // outward
  const R = fromEdges ? 3 : Math.max(3, Math.min(8, shortSide * 0.12));
  const STEP = 0.5;
  const m = Math.round((2 * R) / STEP) + 1; // the edge search's corners are already within a pixel or two
  const n = Math.max(8, Math.min(80, Math.floor(len / 1.5)));
  /** @type {number[]} */ const xs = [];
  /** @type {number[]} */ const ys = [];
  let inT = 0;
  let outT = 0;
  let nIO = 0;
  const prof = new Float32Array(m);
  for (let k = 0; k < n; k++) {
    const t = 0.12 + (0.76 * (k + 0.5)) / n;
    const px = a.x + (b.x - a.x) * t;
    const py = a.y + (b.y - a.y) * t;
    let ok = true;
    for (let j = 0; j < m; j++) {
      const s = -R + j * STEP;
      const v = bil(g, w, h, px + nx * s, py + ny * s);
      if (v === null) {
        ok = false;
        break;
      }
      prof[j] = v;
    }
    if (!ok) continue;
    inT += prof[0];
    outT += prof[m - 1];
    nIO++;
    const sgn = prof[0] >= prof[m - 1] ? 1 : -1;
    // the strongest change, but of the strong ones the one nearest the rough side (print just inside the sheet can
    // change as strongly as the sheet's edge)
    let best = -1;
    let bj = -1;
    for (let j = 1; j < m - 1; j++) {
      const d = sgn * (prof[j - 1] - prof[j + 1]);
      if (d > best) best = d;
    }
    for (let j = 2; j < m - 2; j++) {
      const d = sgn * (prof[j - 1] - prof[j + 1]);
      if (
        d >= 0.6 * best &&
        d >= sgn * (prof[j - 2] - prof[j]) &&
        d >= sgn * (prof[j] - prof[j + 2]) &&
        (bj < 0 || Math.abs(j - (m - 1) / 2) < Math.abs(bj - (m - 1) / 2))
      )
        bj = j;
    }
    if (bj >= 0) best = sgn * (prof[bj - 1] - prof[bj + 1]);
    if (bj < 2 || bj > m - 3 || best <= 1) continue;
    // the middle of the change: the weighted centre of the run around the strongest change (a blurred edge changes
    // evenly over 2 or 3 px, so the strongest single place would sit at one end of that run and read every side
    // short)
    let lo = bj;
    let hi = bj;
    const half = best / 2;
    while (lo > 1 && sgn * (prof[lo - 2] - prof[lo]) >= half) lo--;
    while (hi < m - 2 && sgn * (prof[hi] - prof[hi + 2]) >= half) hi++;
    let sw = 0;
    let sj = 0;
    for (let j = lo; j <= hi; j++) {
      const d = sgn * (prof[j - 1] - prof[j + 1]) - half;
      if (d > 0) {
        sw += d;
        sj += d * j;
      }
    }
    const s = -R + (sw > 0 ? sj / sw : bj) * STEP;
    xs.push(px + nx * s);
    ys.push(py + ny * s);
  }
  if (xs.length < SIDE_SEEN_MIN * n || !nIO) return null;
  // a straight line through the points, then again without the points far from it (a hand, a shadow, a fold over
  // the edge)
  let L = fitLine(xs, ys, null);
  const res = xs.map((x, i) => Math.abs((x - L.p.x) * -L.d.y + (ys[i] - L.p.y) * L.d.x));
  const sorted = [...res].sort((p, q) => p - q);
  const lim = Math.max(1.5, 3 * sorted[sorted.length >> 1]);
  const keep = res.map(r => r <= lim);
  if (keep.filter(Boolean).length < SIDE_SEEN_MIN * n) return null;
  L = fitLine(xs, ys, keep);
  let ss = 0;
  let nk = 0;
  for (let i = 0; i < xs.length; i++)
    if (keep[i]) {
      const r = (xs[i] - L.p.x) * -L.d.y + (ys[i] - L.p.y) * L.d.x;
      ss += r * r;
      nk++;
    }
  return { p: L.p, d: L.d, rms: Math.sqrt(ss / nk), inV: inT / nIO, outV: outT / nIO };
}

/** The straight line closest to the points (total least squares): a point on it and its direction. */
function fitLine(/** @type {number[]} */ xs, /** @type {number[]} */ ys, /** @type {boolean[]|null} */ keep) {
  let n = 0;
  let mx = 0;
  let my = 0;
  for (let i = 0; i < xs.length; i++)
    if (!keep || keep[i]) {
      mx += xs[i];
      my += ys[i];
      n++;
    }
  mx /= n;
  my /= n;
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  for (let i = 0; i < xs.length; i++)
    if (!keep || keep[i]) {
      const dx = xs[i] - mx;
      const dy = ys[i] - my;
      sxx += dx * dx;
      syy += dy * dy;
      sxy += dx * dy;
    }
  const th = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  return { p: { x: mx, y: my }, d: { x: Math.cos(th), y: Math.sin(th) } };
}

/** The picture's value between pixels (bilinear); null outside the picture. */
function bil(
  /** @type {Float32Array} */ g,
  /** @type {number} */ w,
  /** @type {number} */ h,
  /** @type {number} */ x,
  /** @type {number} */ y,
) {
  if (x < 0 || y < 0 || x > w - 1 || y > h - 1) return null;
  const x0 = Math.min(w - 2, Math.floor(x));
  const y0 = Math.min(h - 2, Math.floor(y));
  const fx = x - x0;
  const fy = y - y0;
  const i = y0 * w + x0;
  return g[i] * (1 - fx) * (1 - fy) + g[i + 1] * fx * (1 - fy) + g[i + w] * (1 - fx) * fy + g[i + w + 1] * fx * fy;
}

/**
 * How sharp the sheet's edges are: for each side, the median step between 3 px inside and 3 px outside along
 * the middle of the side; the smallest of the four. A reflection or a patch of light fades slowly and gives a
 * small or soft step.
 */
function edgeStep(
  /** @type {Float32Array} */ g,
  /** @type {number} */ w,
  /** @type {number} */ h,
  /** @type {Pt[]} */ c,
) {
  const cx = (c[0].x + c[1].x + c[2].x + c[3].x) / 4;
  const cy = (c[0].y + c[1].y + c[2].y + c[3].y) / 4;
  const sideMin = Math.min(...[0, 1, 2, 3].map(i => Math.hypot(c[(i + 1) % 4].x - c[i].x, c[(i + 1) % 4].y - c[i].y)));
  const d = Math.max(1.5, Math.min(3, sideMin / 4));
  /** @type {number[]} */ const steps = [];
  for (let i = 0; i < 4; i++) {
    const a = c[i];
    const b = c[(i + 1) % 4];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    let nx = (a.y - b.y) / (len || 1);
    let ny = (b.x - a.x) / (len || 1);
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2;
    if ((mx - cx) * nx + (my - cy) * ny < 0) {
      nx = -nx;
      ny = -ny;
    }
    /** @type {number[]} */ const v = [];
    const soft = [];
    const back = [];
    const n = Math.max(3, Math.floor(len / 2));
    for (let k = 0; k < n; k++) {
      const t = 0.15 + (0.7 * (k + 0.5)) / n;
      const px = a.x + (b.x - a.x) * t;
      const py = a.y + (b.y - a.y) * t;
      const inn = bil(g, w, h, px - nx * d, py - ny * d);
      const out = bil(g, w, h, px + nx * d, py + ny * d);
      const far = bil(g, w, h, px + nx * 6, py + ny * 6);
      if (inn !== null && out !== null) {
        const st = Math.abs(inn - out);
        v.push(st);
        if (far !== null && st > 0) {
          soft.push(Math.max(0, Math.sign(inn - out) * (out - far)) / st);
          back.push(Math.max(0, Math.sign(inn - out) * (far - out)) / st);
        }
      } // only a fade that goes on the same way is soft (a reflection); a pattern next to the sheet changes either way
    }
    if (!v.length) return 0;
    v.sort((p, q) => p - q);
    soft.sort((p, q) => p - q);
    if (soft.length && soft[soft.length >> 1] > SOFT_MAX) return 0; // a soft edge: a reflection or a patch of light
    back.sort((p, q) => p - q);
    // the outside goes back to paper just past the edge: a line of print on the sheet, not the sheet's side
    if (back.length && back[back.length >> 1] > BACK_MAX) return 0;
    steps.push(v[v.length >> 1]);
  }
  return Math.min(...steps);
}

/**
 * The smallest rectangle (any angle) around some points: its corners (in order round the rectangle) and its
 * sides. Only a first guess: the sides are then measured again.
 * @param {number[]} pts x, y, x, y ...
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
  const at2 = (/** @type {number} */ u, /** @type {number} */ v) => ({ x: u * c - v * s, y: u * s + v * c });
  const corners = [at2(u0 - 0.5, v0 - 0.5), at2(u1 + 0.5, v0 - 0.5), at2(u1 + 0.5, v1 + 0.5), at2(u0 - 0.5, v1 + 0.5)];
  const du = u1 - u0 + 1;
  const dv = v1 - v0 + 1;
  return { corners, long: Math.max(du, dv), short: Math.min(du, dv) };
}
