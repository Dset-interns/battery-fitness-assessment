// Gravity as the second check of a vertical jump (user, 28 Dec 2026): how long the body is in the air says how
// high it went, whatever the knees do. While it is in the air its centre of mass rises and falls at 981 cm/s2, so
// its highest point is g x T x T / 8 over the middle of where it was when the feet left the floor and when they
// came back. Those two places are read in the picture (the body is already up on its toes when it leaves), the
// rest is time only. It checks the two hand lines and never changes their number. Six recordings of one person at
// 24 to 30 pictures a second (28 Dec 2026): 0.6 cm under to 3.3 cm over the hand lines; not checked with a tape.
// Not used: the SHAPE of the fall. The first try fitted a curve to it, but near the top the body moves only a few
// px, so an error of a few px in the joints changed the size by up to half. Pure: body points in, numbers out.
import { median } from "../../shared/numeric.js";

export const G_CM = 981;

/**
 * Both feet are in the air when the lower toe is this far over its place at the standing reach. 1.5 to 6 cm
 * give the same height within 0.7 cm (six recordings, 28 Dec 2026).
 */
export const AIR_TOE_CM = 2.5;

/**
 * The two moments are read between two pictures; these may be this far apart (ms): one lost picture at 30 a
 * second. And so many pictures must show the body in the air. Own design.
 */
export const AIR_EDGE_GAP_MS = 80;
export const AIR_MIN_FRAMES = 5;

/**
 * So far the two ways may differ (cm). Up to half of it costs no points (src/scoring/confidenceMeter.js); the
 * six recordings stayed inside that half. Own design.
 */
export const AIR_AGREE_CM = 8;

/**
 * Parts of the body: share of the mass, and the place of its centre between two points (Winter, Biomechanics
 * and Motor Control of Human Movement, table of segment data: head with trunk split here into head 0.081 and
 * trunk 0.497).
 */
const HEAD = 0.081;
const TRUNK = 0.497;
const UPPER_ARM = [0.028, 0.436];
const FOREARM = [0.016, 0.43];
const HAND = 0.006;
const THIGH = [0.1, 0.433];
const SHANK = [0.0465, 0.433];
const FOOT = 0.0145;

/**
 * The row of the centre of mass (px), from the joints of both sides.
 * @param {Array<{x: number, y: number}>} lm
 * @param {number} H
 */
export function massRow(lm, H) {
  const Y = (/** @type {number} */ i) => lm[i].y * H;
  const at = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ p) => Y(a) + (Y(b) - Y(a)) * p;
  const sh = (Y(11) + Y(12)) / 2;
  const hip = (Y(23) + Y(24)) / 2;
  let y = (HEAD * (Y(7) + Y(8))) / 2 + (TRUNK * (sh + hip)) / 2;
  for (const [s, e, w, f, h, k, a, t] of [
    [11, 13, 15, 19, 23, 25, 27, 31],
    [12, 14, 16, 20, 24, 26, 28, 32],
  ])
    y +=
      UPPER_ARM[0] * at(s, e, UPPER_ARM[1]) +
      FOREARM[0] * at(e, w, FOREARM[1]) +
      HAND * Y(f) +
      THIGH[0] * at(h, k, THIGH[1]) +
      SHANK[0] * at(k, a, SHANK[1]) +
      (FOOT * (Y(a) + Y(t))) / 2;
  return y;
}

/**
 * @param {Array<{t: number, lm: Array<{x: number, y: number}>|null, camY?: number}>} frames every frame around
 *   the jump, t in ms; camY: the shift of the picture (px)
 * @param {{peakMs: number, standFromMs: number, standToMs: number, H: number, cmPerPx: number}} o peakMs: about
 *   the top of the jump; standFrom, standTo: the standing reach before it
 * @returns {{by: "air", ok: boolean, jumpCm: number|null, airMs: number|null, frames: number}} jumpCm: how far
 *   the body rose over the standing reach
 */
export function jumpByAirTime(frames, { peakMs, standFromMs, standToMs, H, cmPerPx }) {
  const none = { by: /** @type {const} */ ("air"), ok: false, jumpCm: null, airMs: null, frames: 0 };
  const rows = frames
    .filter(f => f.lm && f.lm.length >= 33)
    .map(f => {
      const lm = /** @type {Array<{x: number, y: number}>} */ (f.lm);
      const cam = f.camY || 0;
      return { t: f.t, a: lm[31].y * H - cam, b: lm[32].y * H - cam, mass: massRow(lm, H) - cam };
    });
  const stand = rows.filter(r => r.t >= standFromMs && r.t <= standToMs);
  if (!stand.length) return none;
  const footA = median(stand.map(r => r.a));
  const footB = median(stand.map(r => r.b));
  // each foot against its own place: the near one stands lower in the picture
  const mass = median(stand.map(r => r.mass));
  const up = rows.map(r => Math.min(footA - r.a, footB - r.b) * cmPerPx);
  let k = 0;
  rows.forEach((r, i) => {
    if (Math.abs(r.t - peakMs) < Math.abs(rows[k].t - peakMs)) k = i;
  });
  if (!(up[k] > AIR_TOE_CM)) return none;
  let a = k;
  let b = k;
  while (a > 0 && up[a - 1] > AIR_TOE_CM) a--;
  while (b < rows.length - 1 && up[b + 1] > AIR_TOE_CM) b++;
  if (a === 0 || b === rows.length - 1) return { ...none, frames: b - a + 1 };
  const edge = (/** @type {number} */ out, /** @type {number} */ inn) => {
    const f = (AIR_TOE_CM - up[out]) / (up[inn] - up[out]);
    const at = (/** @type {number} */ p, /** @type {number} */ q) => p + f * (q - p);
    return {
      t: at(rows[out].t, rows[inn].t),
      rise: (mass - at(rows[out].mass, rows[inn].mass)) * cmPerPx,
      gap: Math.abs(rows[inn].t - rows[out].t),
    };
  };
  const off = edge(a - 1, a);
  const on = edge(b + 1, b);
  const sec = (on.t - off.t) / 1000;
  const count = b - a + 1;
  return {
    by: "air",
    ok: off.gap <= AIR_EDGE_GAP_MS && on.gap <= AIR_EDGE_GAP_MS && count >= AIR_MIN_FRAMES,
    jumpCm: Math.round(((G_CM * sec * sec) / 8 + (off.rise + on.rise) / 2) * 10) / 10,
    airMs: Math.round(sec * 1000),
    frames: count,
  };
}
