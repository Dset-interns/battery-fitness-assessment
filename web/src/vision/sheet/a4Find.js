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
import { edgePieces } from "./a4Edges.js";
import { bump, near, outlinePieces, pieces, r2 } from "./a4Pieces.js";
import { blur3, gradient, localMean } from "./a4Plane.js";
import { refineQuad } from "./a4Refine.js";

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

/**
 * Is this piece a sheet? Its rough box first, then each side measured again along the side, then the shape
 * tests on the measured sides.
 * @returns {Candidate|null}
 */
export function checkSheet(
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
