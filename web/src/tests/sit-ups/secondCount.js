// Sit-ups counted a second time, from the movement in the picture alone: no body points. Small grey pictures of
// the place where the athlete lies are taken through the set; what changes most between them (their first
// principal component) is the body going up and down, and its swings are counted. Pure: numbers in, numbers out.
import { median, pct } from "../../shared/numeric.js";

/** A swing is a move when it is this share of a full one. Own design. */
export const MOVE_SHARE = 0.5;

/**
 * The full swing must be so many times the restlessness of the picture while the athlete lies still, or there
 * is nothing to count. Own design.
 */
export const OVER_NOISE = 5;

/**
 * Lying still is read from this long before "go" to this long after it (ms); fewer pictures than this in the
 * set are not enough. Own design.
 */
export const STILL_BEFORE_MS = 1000;
export const STILL_AFTER_MS = 300;
export const LEAST_PICTURES = 60;

/** Steps of the power iteration; more change nothing. */
const STEPS = 30;

/** @typedef {{t: number, v: number}} Dot */
/** @typedef {Dot & {high: boolean, open: boolean}} Turn  open: the series ended before the value turned back */

/**
 * The highs and lows of a series, each at least `swing` from the one before it.
 * @param {Dot[]} dots in time order
 * @param {number} swing
 * @returns {Turn[]}
 */
export function turns(dots, swing) {
  const out = /** @type {Turn[]} */ ([]);
  if (!dots.length) return out;
  let dir = 0;
  let lo = dots[0];
  let hi = dots[0];
  for (const p of dots) {
    if (dir <= 0 && p.v < lo.v) lo = p;
    if (dir >= 0 && p.v > hi.v) hi = p;
    if (dir <= 0 && p.v - lo.v >= swing) {
      out.push({ ...lo, high: false, open: false });
      dir = 1;
      hi = p;
    } else if (dir >= 0 && hi.v - p.v >= swing) {
      out.push({ ...hi, high: true, open: false });
      dir = -1;
      lo = p;
    }
  }
  if (dir) out.push({ ...(dir > 0 ? hi : lo), high: dir > 0, open: true });
  return out;
}

/**
 * What changes most in a row of pictures of one size, as one number for each. The brightness of a whole picture
 * is taken out first.
 * @param {ArrayLike<number>[]} pics
 * @returns {number[]|null}
 */
export function mainChange(pics) {
  const n = pics.length;
  const d = n ? pics[0].length : 0;
  if (n < 2 || !d) return null;
  const rows = pics.map(p => {
    let s = 0;
    for (let i = 0; i < d; i++) s += p[i];
    const m = s / d;
    const r = new Float32Array(d);
    for (let i = 0; i < d; i++) r[i] = p[i] - m;
    return r;
  });
  const mean = new Float32Array(d);
  for (const r of rows) for (let i = 0; i < d; i++) mean[i] += r[i] / n;
  for (const r of rows) for (let i = 0; i < d; i++) r[i] -= mean[i];
  // start: the picture furthest from the mean
  const size = (/** @type {Float32Array} */ r) => {
    let s = 0;
    for (let i = 0; i < d; i++) s += r[i] * r[i];
    return Math.sqrt(s);
  };
  let w = rows.reduce((a, b) => (size(b) > size(a) ? b : a)).slice();
  let len = size(w);
  if (!(len > 0)) return null;
  const on = () =>
    rows.map(r => {
      let s = 0;
      for (let i = 0; i < d; i++) s += r[i] * w[i];
      return s;
    });
  for (let i = 0; i < d; i++) w[i] /= len;
  for (let k = 0; k < STEPS; k++) {
    const a = on();
    const next = new Float32Array(d);
    rows.forEach((r, j) => {
      for (let i = 0; i < d; i++) next[i] += a[j] * r[i];
    });
    len = size(next);
    if (!(len > 0)) return null;
    for (let i = 0; i < d; i++) next[i] /= len;
    w = next;
  }
  return on();
}

/**
 * How many times a series left its rest and went up, from "go" to the end; a rise still going on at the end is
 * one. Null: nothing that can be counted.
 * @param {Dot[]} dots
 * @param {number} goMs
 * @param {number} endMs
 * @returns {number|null}
 */
export function moves(dots, goMs, endMs) {
  const still = dots.filter(p => p.t >= goMs - STILL_BEFORE_MS && p.t <= goMs + STILL_AFTER_MS).map(p => p.v);
  const set = dots.filter(p => p.t >= goMs && p.t <= endMs);
  if (still.length < 3 || set.length < LEAST_PICTURES) return null;
  const rest = median(still);
  const noise = median(still.map(v => Math.abs(v - rest)));
  const v3 = set.map((p, i) => ({ t: p.t, v: median(set.slice(Math.max(0, i - 1), i + 2).map(q => q.v)) - rest }));
  const all = v3.map(p => p.v);
  const up = pct(all, 0.975);
  const down = -pct(all, 0.025);
  const sign = up >= down ? 1 : -1;
  const full = Math.max(up, down);
  if (!(full > OVER_NOISE * noise) || !(full > 0)) return null;
  const T = turns(
    v3.map(p => ({ t: p.t, v: sign * p.v })),
    MOVE_SHARE * full,
  );
  return T.filter((q, i) => q.high && i > 0).length;
}
