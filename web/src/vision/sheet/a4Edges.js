// The A4 search: straight edges, and four of them that make a sheet.
import { A4_RATIO } from "./a4Detect.js";
import {
  AREA_MAX,
  AREA_MIN,
  SEG_ANGLE_TOL_DEG,
  SEG_COVER_MIN,
  SEG_MAX_QUADS,
  SEG_MIN_PX,
  SEG_T_SHARE,
  STRAIGHT_MAX_PX,
} from "./a4Find.js";
import { bil, fitLine, refineQuad } from "./a4Refine.js";
import { blur3, gradient } from "./a4Plane.js";

/** @typedef {import("./a4Find.js").Pt} Pt */
/** @typedef {import("./a4Find.js").Candidate} Candidate */

/**
 * The edge search: straight pieces of edge (thin, one direction each, the bright side known), then rectangles
 * of four of them with the bright side inwards, in the ratio of an A4 sheet, each measured again with
 * refineQuad. margin -1 marks these candidates.
 * @returns {Candidate[]}
 */
export function edgePieces(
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

export const half = (/** @type {Pt} */ a, /** @type {Pt} */ b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

export const shoelace = (/** @type {Pt[]} */ p) =>
  p.reduce((t, a, i) => {
    const b = p[(i + 1) % p.length];
    return t + (a.x * b.y - b.x * a.y) / 2;
  }, 0);

/** Where two lines (a point and a direction each) meet; null when they are nearly parallel. */
export function cross(/** @type {{p: Pt, d: Pt}} */ a, /** @type {{p: Pt, d: Pt}} */ b) {
  const den = a.d.x * b.d.y - a.d.y * b.d.x;
  if (Math.abs(den) < 1e-6) return null;
  const t = ((b.p.x - a.p.x) * b.d.y - (b.p.y - a.p.y) * b.d.x) / den;
  return { x: a.p.x + a.d.x * t, y: a.p.y + a.d.y * t };
}
