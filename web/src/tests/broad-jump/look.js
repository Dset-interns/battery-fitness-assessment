// Broad jump, after the recording: the pose model looks along the film and says where the feet are in each picture.
import { picturesAt } from "../../camera/readPictures.js";
import { upright } from "../../vision/upright.js";
import { HAND_LOW, HIPS_LOW, lookTimes } from "./moments.js";

/** @typedef {import("../../vision/upright.js").Look} Look */
/** @typedef {import("./read.js").Film} Film */
/** @typedef {import("./read.js").BroadOptions} BroadOptions */

/** The pictures of the film nearest to these times. @param {Film|null} film @param {number[]} times */
function nearest(film, times) {
  if (!film) return times;
  const near = (/** @type {number} */ t) => film.times.reduce((a, b) => (Math.abs(b - t) < Math.abs(a - t) ? b : a));
  return [...new Set(times.map(near))];
}

/**
 * What one picture shows. `full` is the tallest the athlete was seen so far (px).
 * @param {any[]} lm @param {number} t @param {{width: number, height: number}} size @param {number} full
 * @returns {Look}
 */
function lookOf(lm, t, { width, height }, full) {
  const X = [27, 28, 29, 30, 31, 32].map(i => lm[i].x * width);
  const ahead = Math.sign(X[4] + X[5] - X[2] - X[3]) || 1;
  const heel = ahead > 0 ? Math.min(X[2], X[3]) : Math.max(X[2], X[3]);
  const low = Math.max(lm[29].y, lm[30].y, lm[31].y, lm[32].y) * height;
  const over = (/** @type {number} */ i) => low - lm[i].y * height;
  const hand = [15, 16].some(
    i => (lm[i].visibility ?? 0) >= 0.5 && over(i) < HAND_LOW * full && ahead * (heel - lm[i].x * width) > 0,
  );
  const tall = low - lm[0].y * height;
  const hips = (over(23) + over(24)) / 2;
  return { t, tall, x: X.reduce((a, b) => a + b, 0) / 6, low: hand || hips < HIPS_LOW * Math.max(full, tall) };
}

/**
 * @param {Blob} blob @param {Film|null} film @param {BroadOptions} o
 * @returns {Promise<{looks: Look[], of: number}>} of: so many pictures were looked at
 */
export async function lookAlong(blob, film, o) {
  const grid = nearest(film, lookTimes(o));
  const up = document.createElement("canvas");
  const looks = /** @type {Look[]} */ ([]);
  let ts = -1;
  let done = 0;
  let full = 0;
  await picturesAt(blob, film, grid, async (c, t) => {
    upright(c, o.turn, up);
    ts = Math.max(ts + 1, Math.round(t)); // the model wants rising times
    const lm = (o.pose.detectForVideo(up, ts).landmarks || [])[0];
    done++;
    if (o.onProgress) o.onProgress((0.6 * done) / grid.length);
    if (done % 4 === 0) await new Promise(r => setTimeout(r, 0));
    if (!lm) return;
    const look = lookOf(lm, t, up, full);
    full = Math.max(full, look.tall);
    looks.push(look);
  });
  return { looks, of: grid.length };
}
