// Broad jump, after the recording: the few sharp pictures that are measured, each with the athlete's outline.
import { picturesAt } from "../../camera/readPictures.js";
import { maskTopInBand } from "../../vision/heightVertex.js";
import { upright } from "../../vision/upright.js";
import { PICK_FROM, STAND_AFTER_MS, STAND_BEFORE_MS } from "./moments.js";

/** @typedef {import("../../vision/upright.js").Look} Look */
/** @typedef {import("./read.js").BroadOptions} BroadOptions */
/** @typedef {import("../shared/sidePicture.js").Pt} Pt */
/** @typedef {import("../shared/sidePicture.js").Box} Box */
/**
 * @typedef {{t: number, pic: ImageData, head: Pt|null, tall: number, points: Pt[], shins: Pt[], box: Box}} Shot px of
 *   the upright picture; points: heels, then toes, of both feet; box: around the athlete
 */
/** @typedef {{size: number[], feet: number[], land: number[]}} ShotTimes */

/** So many pictures of each kind. Own design. */
export const PICTURES = 5;
export const SIZE_PICTURES = 3;

/** @param {Look[]} looks @param {boolean} end from the end of these looks, else from their start */
function spread(looks, end) {
  const n = looks.length;
  const k = Math.min(n, PICK_FROM);
  const part = end ? looks.slice(n - k) : looks.slice(0, k);
  const step = Math.max(1, (k - 1) / (PICTURES - 1));
  return [...new Set(Array.from({ length: PICTURES }, (_, i) => part[Math.min(k - 1, Math.round(i * step))].t))];
}

/**
 * Which pictures are measured. The size needs the athlete straight: the pictures at the end of the guide's stand, as
 * far
 * as the feet are still where they left from.
 * @param {Look[]} looks @param {{before: Look[], after: Look[]}} still @param {number} standMs @returns {ShotTimes}
 */
export function shotTimes(looks, still, standMs) {
  const straight = looks.filter(l => l.t <= standMs + STAND_AFTER_MS && l.t >= standMs - STAND_BEFORE_MS);
  const size = [...(straight.length >= SIZE_PICTURES ? straight : still.before)]
    .sort((a, b) => b.tall - a.tall)
    .slice(0, SIZE_PICTURES)
    .map(l => l.t);
  return { size, feet: spread(still.before, true), land: spread(still.after, false) };
}

/** @param {any[]} lm @param {any} mask @param {HTMLCanvasElement} up @param {number} t @returns {Shot} */
function shotOf(lm, mask, up, t) {
  const W = up.width;
  const H = up.height;
  const P = (/** @type {number} */ i) => ({ x: lm[i].x * W, y: lm[i].y * H });
  const low = Math.max(P(29).y, P(30).y, P(31).y, P(32).y);
  const nose = P(0).y;
  const tall = low - nose;
  const headX = (P(7).x + P(8).x) / 2;
  const top = maskTopInBand(mask, W, H, headX, 0.05 * tall, nose - 0.25 * tall, nose);
  const xs = lm.map(p => p.x * W);
  const shin = (/** @type {number} */ i) => ({
    x: P(i).x + 0.7 * (P(i + 2).x - P(i).x),
    y: P(i).y + 0.7 * (P(i + 2).y - P(i).y),
  });
  return {
    t,
    pic: /** @type {CanvasRenderingContext2D} */ (up.getContext("2d")).getImageData(0, 0, W, H),
    head: top === null ? null : { x: headX, y: top },
    tall,
    points: [P(29), P(30), P(31), P(32)],
    shins: [shin(25), shin(26), P(27), P(28)],
    box: {
      x0: Math.min(...xs) - 0.12 * tall,
      x1: Math.max(...xs) + 0.12 * tall,
      y0: nose - 0.2 * tall,
      y1: low + 0.08 * tall,
    },
  };
}

/**
 * @param {Blob} blob @param {import("./read.js").Film|null} film @param {ShotTimes} times @param {BroadOptions} o
 * @returns {Promise<{size: Shot[], feet: Shot[], land: Shot[]}>} those in which the athlete was found
 */
export async function takeShots(blob, film, times, o) {
  const all = [...new Set([...times.size, ...times.feet, ...times.land])];
  const up = document.createElement("canvas");
  const shots = /** @type {Map<number, Shot>} */ (new Map());
  await picturesAt(blob, film, all, (c, t) => {
    upright(c, o.turn, up);
    const r = o.still.detect(up);
    const lm = (r.landmarks || [])[0];
    const masks = /** @type {any[]} */ (r.segmentationMasks || []);
    try {
      if (!lm || !masks[0]) return;
      shots.set(t, shotOf(lm, o.readMask(masks[0]), up, t));
    } finally {
      masks.forEach(q => q.close && q.close());
    }
    if (o.onProgress) o.onProgress(0.6 + (0.25 * shots.size) / all.length);
  });
  const of = (/** @type {number[]} */ v) =>
    v.map(t => shots.get(t)).filter(/** @returns {s is Shot} */ s => s !== undefined);
  return { size: of(times.size), feet: of(times.feet), land: of(times.land) };
}
