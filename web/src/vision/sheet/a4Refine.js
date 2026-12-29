// The A4 search: the sides and corners of a found sheet to a fraction of a pixel.
import { A4_RATIO } from "./a4Detect.js";
import { cross, half, shoelace } from "./a4Edges.js";
import {
  BACK_MAX,
  CORNERS_EMPTY_MAX,
  CORNER_FILL_MIN,
  CORNER_TOL_DEG,
  EDGE_MIN,
  FILL_UPRIGHT,
  RATIO_TOL,
  SEG_PAPER_MIN,
  SIDES_TOL,
  SIDE_SEEN_MIN,
  SOFT_MAX,
  STRAIGHT_MAX_PX,
  STRAIGHT_MAX_SHARE,
} from "./a4Find.js";
import { bump, near, r2 } from "./a4Pieces.js";

/** @typedef {import("./a4Find.js").Pt} Pt */
/** @typedef {import("./a4Find.js").Candidate} Candidate */

/**
 * A rough four-sided shape (corners in order round it) measured again: each side along its length, then the
 * shape tests on the measured sides. filled: the piece's area (holes of print counted) for the share it fills;
 * null for the edge search, which reads the inside instead (the share of points as bright as paper).
 * @returns {Candidate|null}
 */
export function refineQuad(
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
export function fitLine(/** @type {number[]} */ xs, /** @type {number[]} */ ys, /** @type {boolean[]|null} */ keep) {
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
export function bil(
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
