// The path of a thrown ball with gravity and air, fitted to where it was seen.
import { LEAN_CM_S2, READOUT_S, SIDE_CM_S, SPOT_PX } from "./flight3d.js";

/** @typedef {import("./flight3d.js").Spot} Spot */
/** @typedef {import("./flight3d.js").Path} Path */

/** The pull of the earth, cm/s². */
export const G = 981;

/** The air: its weight (g/cm³) and the drag of a ball (a sphere at this speed, textbook value 0.47). */
const AIR = 0.0012;

const DRAG = 0.47;

/** How strongly the air slows the ball, 1/cm. @param {number} kg @param {number} cm  diameter */
export const dragOf = (kg, cm) => (0.5 * AIR * DRAG * Math.PI * (cm / 2) ** 2) / (1000 * kg);

/**
 * What the air took from the place at each time (cm), against the same throw without air.
 * @param {Path} p
 * @param {number[]} ts s after t0, any order
 * @returns {Array<{x: number, d: number}>}
 */
function airLoss(p, ts) {
  const step = 0.005;
  const to = Math.max(0, ...ts);
  const back = Math.min(0, ...ts);
  const table = /** @type {Map<number, {x: number, d: number}>} */ (new Map([[0, { x: 0, d: 0 }]]));
  for (const way of [1, -1]) {
    let x = 0;
    let d = 0;
    let ux = 0;
    let ud = 0;
    for (let i = 1; i <= Math.ceil((way > 0 ? to : -back) / step) + 1; i++) {
      const s = way * i * step;
      const vx = p.vx + ux;
      const vd = p.vd + G * s + ud;
      const v = Math.hypot(vx, vd, p.vz);
      const h = way * step;
      ux -= p.k * v * vx * h;
      ud -= p.k * v * vd * h;
      x += ux * h;
      d += ud * h;
      table.set(way * i, { x, d });
    }
  }
  return ts.map(t => {
    const q = t / step;
    const i = Math.floor(q);
    const f = q - i;
    const A = table.get(i) || { x: 0, d: 0 };
    const B = table.get(i + 1) || A;
    return { x: A.x + f * (B.x - A.x), d: A.d + f * (B.d - A.d) };
  });
}

/** Where the ball is at time t (s). @param {Path} p @param {number} t */
export function placeAt(p, t) {
  const s = t - p.t0;
  const l = p.k ? airLoss(p, [s])[0] : { x: 0, d: 0 };
  return {
    x: p.x0 + p.vx * s + (p.lean * s * s) / 2 + l.x,
    d: p.d0 + p.vd * s + (G * s * s) / 2 + l.d,
    z: p.z0 + p.vz * s,
  };
}

/**
 * Its direction, as a camera that reads its rows one after the other sees it.
 * @param {Path} p
 * @param {number} t
 * @param {number} row
 */
export function seenAt(p, t, row) {
  const q = placeAt(p, t + p.read * row);
  return { a: q.x / q.z, b: q.d / q.z };
}

/** Solves A x = b and gives the inverse. @param {number[][]} A @param {number[]} b */
function solve(A, b) {
  const n = b.length;
  const M = A.map((r, i) => [...r, ...r.map((_, j) => (i === j ? 1 : 0)), b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (!(Math.abs(M[p][c]) > 1e-14)) return null;
    [M[c], M[p]] = [M[p], M[c]];
    const q = M[c][c];
    for (let j = c; j <= 2 * n; j++) M[c][j] /= q;
    for (let r = 0; r < n; r++)
      if (r !== c) {
        const f = M[r][c];
        if (f) for (let j = c; j <= 2 * n; j++) M[r][j] -= f * M[c][j];
      }
  }
  return { x: M.map(r => r[2 * n]), inv: M.map(r => r.slice(n, 2 * n)) };
}

/**
 * The path through the spots of the ball in the air.
 * @param {Spot[]} spots @param {{depth: number, depthSd: number, fPx: number, k: number}} o depth: the
 *   athlete's distance (cm) and how well it is known; fPx: the lens; k: dragOf
 * @returns {{path: Path, cov: number[][], errPx: number}|null} cov: of x0, vx, d0, vd, z0, vz, read, lean
 */
export function fitFlight(spots, { depth, depthSd, fPx, k }) {
  if (spots.length < 5) return null;
  const t0 = spots[0].t;
  let path = /** @type {Path} */ ({ x0: 0, vx: 0, d0: 0, vd: 0, z0: depth, vz: 0, read: 0, lean: 0, t0, k: 0 });
  let cov = /** @type {number[][]} */ ([]);
  for (let round = 0; round < 6; round++) {
    const A = Array.from({ length: 8 }, () => new Array(8).fill(0));
    const y = new Array(8).fill(0);
    const ts = spots.map(p => p.t - t0 + path.read * p.row);
    const loss = path.k ? airLoss(path, ts) : ts.map(() => ({ x: 0, d: 0 }));
    const put = (/** @type {number[]} */ row, /** @type {number} */ v, /** @type {number} */ sd) => {
      const w = 1 / (sd * sd);
      for (let i = 0; i < 8; i++)
        if (row[i]) {
          y[i] += w * row[i] * v;
          for (let j = 0; j < 8; j++) A[i][j] += w * row[i] * row[j];
        }
    };
    spots.forEach((p, i) => {
      // x = a z and d = b z, straight in the unknowns; the read-out shifts the time, so it goes in with the speed
      // of the round before
      const s = p.t - t0;
      const z = path.z0 + path.vz * s;
      const sd = (SPOT_PX * z) / fPx;
      const r = p.row;
      const ux = path.vx - p.a * path.vz;
      const ud = path.vd + G * s - p.b * path.vz;
      put([1, s, 0, 0, -p.a, -p.a * s, ux * r, (s * s) / 2], -loss[i].x, sd);
      put([0, 0, 1, s, -p.b, -p.b * s, ud * r, 0], (-G * s * s) / 2 - loss[i].d, sd);
    });
    put([0, 0, 0, 0, 1, 0, 0, 0], depth, depthSd);
    put([0, 0, 0, 0, 0, 1, 0, 0], 0, SIDE_CM_S);
    put([0, 0, 0, 0, 0, 0, 1, 0], 0, READOUT_S);
    put([0, 0, 0, 0, 0, 0, 0, 1], 0, LEAN_CM_S2);
    const q = solve(A, y);
    if (!q || !q.x.every(Number.isFinite) || !(q.x[4] > 50)) return null;
    const [x0, vx, d0, vd, z0, vz, read, lean] = q.x;
    path = { x0, vx, d0, vd, z0, vz, read, lean, t0, k };
    cov = q.inv;
  }
  const err = spots.map(p => {
    const q = seenAt(path, p.t, p.row);
    return Math.hypot(q.a - p.a, q.b - p.b) * fPx;
  });
  return { path, cov, errPx: Math.sqrt(err.reduce((s, v) => s + v * v, 0) / err.length) };
}

/**
 * The spread of a number that follows from the path.
 * @param {(p: Path) => number} f
 * @param {Path} p
 * @param {number[][]} cov
 */
export function spreadOf(f, p, cov) {
  const keys = /** @type {const} */ (["x0", "vx", "d0", "vd", "z0", "vz", "read", "lean"]);
  const g = keys.map((k, i) => {
    const h = 0.1 * Math.sqrt(cov[i][i]) || 1e-9;
    return (f({ ...p, [k]: p[k] + h }) - f({ ...p, [k]: p[k] - h })) / (2 * h);
  });
  let v = 0;
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) v += g[i] * g[j] * cov[i][j];
  return Math.sqrt(Math.max(0, v));
}
