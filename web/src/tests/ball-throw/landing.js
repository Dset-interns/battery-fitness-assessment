// Ball throw, after the recording: the first touch of the ground.
import { picturesAt } from "../../camera/readPictures.js";
import { upright } from "../../vision/upright.js";
import { touchDown } from "./flight3d.js";
import { placeAt } from "./flightFit.js";
import { movingSpots } from "./movingSpots.js";
import { dirPx, pictureOf, pixelsOf } from "./place.js";
import { ballPx, spotOf } from "./watch.js";

/** @typedef {import("./flight3d.js").Spot} Spot */
/** @typedef {import("./flightFit.js").Path} Path */
/** @typedef {import("./read.js").Recording} Recording */
/** @typedef {import("./read.js").ThrowOptions} ThrowOptions */
/** @typedef {import("./stand.js").World} World */
/** @typedef {{path: Path, last: Spot, size: number}} Flight last: the last spot in the air; size: of the ball, cm */

/**
 * After the touch the ball may stop dead, so it is looked for against one picture from before it came, near
 * where it fell: from, to (s after the last spot in the air), and how far around (cm). Own design.
 */
export const REST_BEFORE_S = 0.17;
export const REST_AFTER_S = 0.3;
export const REST_AROUND_CM = 130;

/** The ball leaves the picture when its last spot is nearer to the edge than this share of the width. Own design. */
export const EDGE = 0.03;

/** Where the ball fell, about: only there it is looked for. @param {Flight} f @param {World} w */
function boxAround({ path, last }, w) {
  const guess = placeAt(path, last.t + 0.03);
  const g = pictureOf({ ...guess, d: Math.min(guess.d, w.camH) }, w.cam);
  const around = w.wide(REST_AROUND_CM);
  return { x0: g.x - around, x1: g.x + around, y0: g.y - around, y1: g.y + 0.6 * around };
}

/**
 * The spot that can be the ball: on its way, no further than it can have come, and the nearest of those.
 * @param {Spot[]} spots @param {Spot} prev @param {number} t ms @param {Path} path @param {number} depth
 */
function nextSpot(spots, prev, t, path, depth) {
  const dir = Math.sign(path.vx) || 1;
  const most = (Math.abs(path.vx) * (t / 1000 - prev.t) * 1.4 + 15) / depth;
  let hit = null;
  let near = Infinity;
  for (const p of spots) {
    const on = (p.a - prev.a) * dir;
    const d = Math.hypot(p.a - prev.a, p.b - prev.b);
    if (on > -10 / depth && on < most && d < near) {
      near = d;
      hit = p;
    }
  }
  return hit;
}

/**
 * The ball after its last spot in the air, against a picture from before it came: it may have stopped dead.
 * @param {Recording} rec @param {ThrowOptions} o @param {World} w @param {Flight} f @returns {Promise<Spot[]>}
 */
async function spotsAfter({ blob, film, times }, o, w, f) {
  const at = (/** @type {number} */ s) => 1000 * (f.last.t + s);
  const base = times.filter(t => t <= at(-REST_BEFORE_S)).pop();
  if (base === undefined) return [];
  const tail = times.filter(t => t > at(0.001) && t <= at(REST_AFTER_S));
  const look = { ...ballPx(w), box: boxAround(f, w) };
  const up = document.createElement("canvas");
  const after = /** @type {Spot[]} */ ([]);
  let before = /** @type {import("./watch.js").Pic|null} */ (null);
  await picturesAt(blob, film, [base, ...tail], (c, t) => {
    upright(c, o.turn, up);
    const pic = { data: pixelsOf(up).data, w: w.W, h: w.H };
    if (Math.abs(t - base) < 1) {
      before = pic;
      return;
    }
    if (!before) return;
    const spots = movingSpots(pic, before, null, look).map(q => spotOf(q, t, w));
    const hit = nextSpot(spots, after[after.length - 1] || f.last, t, f.path, w.depth);
    if (hit) after.push(hit);
  });
  return after;
}

/**
 * @param {Recording} rec @param {ThrowOptions} o @param {World} w @param {Flight} f
 * @returns {Promise<{land: ReturnType<typeof touchDown>, after: number, left: boolean}>} land: null when the touch was
 *   not found; after: so many spots after it; left: the ball flew out of the picture
 */
export async function findLanding(rec, o, w, f) {
  const after = await spotsAfter(rec, o, w, f);
  const px = dirPx(f.last, w.cam);
  if (!after.length && (px.x < EDGE * w.W || px.x > (1 - EDGE) * w.W)) return { land: null, after: 0, left: true };
  const floorD = w.camH - f.size / 2;
  // the first of them may lie before or after the touch: it is on the path, or it is not
  const inAir = (/** @type {Spot} */ q) => {
    const { d } = placeAt(f.path, q.t);
    return d < floorD - 5 && Math.abs(d - q.b * w.depth) < 0.25 * f.size;
  };
  while (after.length && inAir(after[0])) after.shift();
  return { land: touchDown(f.path, f.last, after, floorD), after: after.length, left: false };
}
