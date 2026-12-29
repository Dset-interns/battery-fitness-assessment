// Ball throw, after the recording: from the swing to the ground, everything that moves in the picture, and the hands.
import { drawSquare, fromSquare } from "../../camera/athleteCrop.js";
import { picturesAt } from "../../camera/readPictures.js";
import { upright } from "../../vision/upright.js";
import { BALL_CM } from "./flight3d.js";
import { movingSpots } from "./movingSpots.js";
import { pixelsOf } from "./place.js";

/** @typedef {import("../../camera/athleteCrop.js").Square} Square */
/** @typedef {import("./flight3d.js").Spot} Spot */
/** @typedef {import("./read.js").Recording} Recording */
/** @typedef {import("./read.js").ThrowOptions} ThrowOptions */
/** @typedef {import("./stand.js").World} World */
/** @typedef {{data: Uint8ClampedArray, w: number, h: number}} Pic */
/**
 * @typedef {{t: number, at: Array<{a: number, b: number}>, apart: number|null, heelX: number, near: number}} Hands t
 * in s;
 *   at: both wrists; apart: cm between them; heelX, near: the heels and the nose, cm
 */

/**
 * The ball is looked for from this long before the guide saw the hands go up to this long after (ms), each
 * picture against those this many before and after it. Own design: in 4 pictures the ball moves over 40 cm.
 */
export const BEFORE_MS = 900;
export const AFTER_MS = 3300;
export const LAG = 4;

/** The hands are only said to be apart when both wrists are at least this sure. Own design. */
export const WRIST_SURE = 0.6;

/** How long the recording is looked at (ms), or null when the guide saw no throw. @param {ThrowOptions} o */
export function watchTimes({ releaseMs, swingMs }) {
  const span = releaseMs !== null ? [releaseMs, releaseMs] : swingMs;
  return span ? { from: span[0] - BEFORE_MS, to: span[1] + AFTER_MS, handsTo: span[1] + 500 } : null;
}

/** How big the ball may be in the picture (px). @param {World} w */
export const ballPx = w => ({ least: w.wide(BALL_CM[0]), most: w.wide(BALL_CM[1]) });

/**
 * A spot of the picture as the flight wants it.
 * @param {{x: number, y: number, size: number}} p
 * @param {number} t ms
 * @param {World} w
 */
export const spotOf = (p, t, w) => ({ t: t / 1000, ...w.dirOf(p.x, p.y), row: p.y / w.H - 0.5, size: p.size / w.fPx });

/** @param {any[]} p points, 0 to 1 of the picture @param {number} t ms @param {World} w @returns {Hands} */
function handsOf(p, t, w) {
  const dir = (/** @type {number} */ i) => w.dirOf(p[i].x * w.W, p[i].y * w.H);
  const L = dir(15);
  const R = dir(16);
  const sure = Math.min(p[15].visibility ?? 0, p[16].visibility ?? 0) >= WRIST_SURE;
  return {
    t: t / 1000,
    at: [L, R],
    apart: sure ? Math.hypot(L.a - R.a, L.b - R.b) * w.depth : null,
    heelX: (dir(29).a * w.depth + dir(30).a * w.depth) / 2,
    near: dir(0).b * w.depth,
  };
}

/**
 * Every picture from the swing on: its moving spots (against LAG pictures before and after it), and the hands.
 * @param {Recording} rec @param {ThrowOptions} o @param {World} w @param {Square} square
 * @param {{to: number, from: number, handsTo: number}} span
 */
export async function watchThrow({ blob, film, times }, o, w, square, { from, to, handsTo }) {
  const inside = times.filter(t => t >= from && t <= to);
  const up = document.createElement("canvas");
  const cut = document.createElement("canvas");
  const ring = /** @type {Array<{t: number, pic: Pic}>} */ ([]);
  const frames = /** @type {Array<{t: number, spots: Spot[]}>} */ ([]);
  const hands = /** @type {Hands[]} */ ([]);
  const look = ballPx(w);
  // the arms and the ball over the head stay in it
  const reach = { ...square, y: square.y - 0.15 * w.wide(o.heightCm) };
  let done = 0;
  let poseT = -1;
  await picturesAt(blob, film, inside, async (c, t) => {
    upright(c, o.turn, up);
    ring.push({ t, pic: { data: pixelsOf(up).data, w: w.W, h: w.H } });
    if (ring.length > 2 * LAG + 1) ring.shift();
    if (ring.length === 2 * LAG + 1) {
      const { t: at, pic } = ring[LAG];
      const spots = movingSpots(pic, ring[0].pic, ring[2 * LAG].pic, look).map(p => spotOf(p, at, w));
      frames.push({ t: at / 1000, spots });
    }
    if (t <= handsTo) {
      poseT = Math.max(poseT + 1, Math.round(t)); // the model wants rising times
      const lm = (o.pose.detectForVideo(drawSquare(up, reach, cut), poseT).landmarks || [])[0];
      if (lm) hands.push(handsOf(fromSquare(lm, reach, w.W, w.H), t, w));
    }
    done++;
    if (o.onProgress) o.onProgress(0.15 + (0.7 * done) / Math.max(1, inside.length));
    if (done % 4 === 0) await new Promise(r => setTimeout(r, 0));
  });
  return { inside, frames, hands };
}
