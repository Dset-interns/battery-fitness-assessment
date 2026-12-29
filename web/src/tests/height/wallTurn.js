// Height: how far the phone is turned to one side, read from the room itself. A phone that does not look straight
// at the wall sees one end of the wall larger than the other, and the A4 sheet and the athlete stand at different
// places along it, so the sheet's scale is wrong for the athlete. On 27 Dec 2026 the same athlete was read as
// 167.5 cm and, two minutes later with the phone standing straighter, as 164.2 cm; the turn read here explains 2.4
// cm of that. A tilt sensor cannot give this turn, and the sheet is too small for it (sheetShape.js). How: edges
// that are level in the room and run along the wall (the floor line, a rail, the ceiling) look parallel only to a
// phone that faces the wall. Turned, they fan out: the slant of each grows evenly with how high or low it lies in
// the picture. A straight line through "slant against row" gives the turn, and the phone's sideways lean drops
// out. Pure: numbers in, numbers out.
import { focalPx } from "../../vision/sheet/levelScale.js";

/**
 * An edge counts when it is at least this long (share of the picture's width) and slants less than this (rows
 * per column). Own design.
 */
export const TURN_EDGE_MIN = 0.12;
export const TURN_SLANT_MAX = 0.12;

/**
 * Edges on one fan differ from it by at most this much slant. Own design, from nine recordings in one room (27
 * Dec 2026).
 */
export const TURN_FIT_TOL = 0.005;

/**
 * The fan must be held by edges high and low in the picture this far apart (in focal lengths), each end with
 * this much edge (share of the picture's width). Own design.
 */
export const TURN_ROWS_APART = 0.5;
export const TURN_END_MIN = 0.35;

/**
 * Edges further off their fan than this (as a turn) say nothing: the slats of a shutter at one side of the
 * picture read 5.2 degrees for 3.5 (27 Dec 2026, 0.022; clean rooms stayed under 0.008). Own design.
 */
export const TURN_ERROR_MAX = 0.012;

/** The phone cannot lean sideways more than this (slant) here: the set-up refuses more than 3 degrees. */
export const TURN_LEAN_MAX = 0.07;

/** @typedef {{x0: number, y0: number, x1: number, y1: number, len: number}} Edge */
/**
 * @typedef {{turn: number, lean: number, edges: number, error: number}} WallTurn turn: tangent of the turn, +
 *   when the wall is nearer at the right of the picture; lean: slant of a level line in the middle; error: how
 *   far the slants are off the fan, as a turn
 */

/**
 * @param {Edge[]} segs straight pieces of edge (lineSegments of src/vision/sheet/a4Find.js) @param {number} W @param
 * {number} H
 * @returns {WallTurn|null} null when the picture has no edges that show it
 */
export function wallTurn(segs, W, H) {
  const f = focalPx(W, H);
  const E = segs
    .map(q => {
      const s = (q.y1 - q.y0) / (q.x1 - q.x0 || 1e-9);
      const x = (q.x0 + q.x1) / 2 - W / 2;
      return { s, y: ((q.y0 + q.y1) / 2 - H / 2 - s * x) / f, w: q.len / W };
    })
    .filter(e => e.w >= TURN_EDGE_MIN && Math.abs(e.s) <= TURN_SLANT_MAX);
  /** @type {{on: typeof E, score: number}|null} */ let best = null;
  for (let i = 0; i < E.length; i++) {
    for (let j = i + 1; j < E.length; j++) {
      if (Math.abs(E[i].y - E[j].y) < TURN_ROWS_APART) continue;
      const t = (E[i].s - E[j].s) / (E[i].y - E[j].y);
      const c = E[i].s - t * E[i].y;
      if (Math.abs(c) > TURN_LEAN_MAX) continue;
      const on = E.filter(e => Math.abs(e.s - c - t * e.y) <= TURN_FIT_TOL);
      // by the square: one edge right across the wall says more than many short ones close together
      const score = on.reduce((a, e) => a + e.w * e.w, 0);
      if (!best || score > best.score) best = { on, score };
    }
  }
  if (!best) return null;
  const on = best.on;
  const w = best.score;
  const my = on.reduce((a, e) => a + e.w * e.w * e.y, 0) / w;
  const ms = on.reduce((a, e) => a + e.w * e.w * e.s, 0) / w;
  const end = (/** @type {number} */ side) => on.filter(e => side * (e.y - my) > 0).reduce((a, e) => a + e.w, 0);
  const vy = on.reduce((a, e) => a + e.w * e.w * (e.y - my) ** 2, 0) / w;
  if (end(1) < TURN_END_MIN || end(-1) < TURN_END_MIN || !(vy > 0)) return null;
  const turn = on.reduce((a, e) => a + e.w * e.w * (e.y - my) * (e.s - ms), 0) / w / vy;
  const lean = ms - turn * my;
  const off = Math.sqrt(on.reduce((a, e) => a + e.w * e.w * (e.s - lean - turn * e.y) ** 2, 0) / w);
  const error = off / Math.sqrt(vy);
  return error <= TURN_ERROR_MAX ? { turn, lean, edges: on.length, error } : null;
}

/**
 * How many cm the turn adds to the height: the wall at the athlete is nearer (or farther) than at the sheet.
 * @param {number} turn @param {number} sheetX @param {number} bodyX columns, px @param {number} cm the height
 *   read @param {number} W @param {number} H
 */
export function turnCm(turn, sheetX, bodyX, cm, W, H) {
  const f = focalPx(W, H);
  const at = (/** @type {number} */ x) => 1 + (turn * (x - W / 2)) / f;
  return cm * (1 - at(sheetX) / at(bodyX));
}
