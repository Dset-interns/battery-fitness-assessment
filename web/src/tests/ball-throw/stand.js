// Ball throw, after the recording: the athlete's size, the floor and the heels, from the still stand.
import { drawSquare, fromSquare, newAthleteCrop, squareAround } from "../../camera/athleteCrop.js";
import { picturesAt } from "../../camera/readPictures.js";
import { median } from "../../shared/numeric.js";
import { maskTopInBand } from "../../vision/heightVertex.js";
import { onFloor, ray } from "../../vision/ray.js";
import { upright } from "../../vision/upright.js";
import { feetOf, floorFromSide } from "../shared/sidePicture.js";
import { FOOT_EDGE, FOOT_MID } from "../shared/standingSize.js";
import { DEPTH_SHARE } from "./flight3d.js";

/** @typedef {import("../../camera/athleteCrop.js").Square} Square */
/** @typedef {import("./read.js").Recording} Recording */
/** @typedef {import("./read.js").ThrowOptions} ThrowOptions */
/** @typedef {NonNullable<ReturnType<typeof standOf>>} Stand */
/** @typedef {{stands: Stand[], square: Square|null, W: number, H: number, of: number}} StandRead */
/** @typedef {NonNullable<ReturnType<typeof worldOf>>} World */

/**
 * The stand is read in so many pictures over so long (ms) before the guide called it done; at least so many
 * must be readable. Own design.
 */
export const STAND_PICTURES = 5;
export const STAND_MS = 700;
export const STAND_LEAST = 2;

/** The square with the athlete is enlarged to this for the outline (px). Own design. */
export const STAND_PX = 768;

/**
 * The athlete standing side-on, from the outline in the enlarged square. All in px of the whole picture.
 * @param {any[]} lm points, 0 to 1 of the square @param {{w: number, h: number, data: ArrayLike<number>, thr:
 *   number}} mask @param {Square} sq @returns {{head: {x: number, y: number}, sole: {x: number, y: number},
 *   heels: Array<{x: number, y: number}>, faces: number, byEdge: boolean}|null}
 */
export function standOf(lm, mask, sq) {
  const N = STAND_PX;
  const P = (/** @type {number} */ i) => ({ x: lm[i].x * N, y: lm[i].y * N });
  const pts = [29, 30, 31, 32].map(P);
  const low = Math.max(...pts.map(p => p.y));
  const tall = low - P(0).y;
  if (!(tall > 0.2 * N)) return null;
  const out = (/** @type {{x: number, y: number}} */ p) => ({
    x: sq.x + (p.x * sq.side) / N,
    y: sq.y + (p.y * sq.side) / N,
  });
  const hx = (P(7).x + P(8).x) / 2;
  const top = maskTopInBand(mask, N, N, hx, 0.05 * tall, P(0).y - 0.25 * tall, P(0).y);
  if (top === null) return null;
  const is = (/** @type {number} */ x, /** @type {number} */ y) => {
    const c = Math.floor(((x + 0.5) * mask.w) / N);
    const r = Math.floor(((y + 0.5) * mask.h) / N);
    return c >= 0 && r >= 0 && c < mask.w && r < mask.h && mask.data[r * mask.w + c] > mask.thr;
  };
  const shins = [25, 26]
    .map(i => ({ x: P(i).x + 0.7 * (P(i + 2).x - P(i).x), y: P(i).y + 0.7 * (P(i + 2).y - P(i).y) }))
    .concat([P(27), P(28)]);
  const f = feetOf(is, pts, shins, tall);
  const faces = Math.sign(pts[2].x + pts[3].x - pts[0].x - pts[1].x) || 1;
  if (f && f.heels.length)
    return { head: out({ x: hx, y: top }), sole: out(f.sole), heels: f.heels.map(out), faces, byEdge: true };
  return {
    head: out({ x: hx, y: top }),
    sole: out({ x: (pts[0].x + pts[2].x) / 2, y: low + 0.01 * tall }),
    heels: [out({ x: (faces > 0 ? Math.min : Math.max)(pts[0].x, pts[1].x) - faces * 0.02 * tall, y: low })],
    faces,
    byEdge: false,
  };
}

/** The times of the pictures of the stand. @param {number[]} times @param {number} standMs */
function standTimes(times, standMs) {
  const inStand = times.filter(t => t >= standMs - STAND_MS && t <= standMs);
  const step = Math.max(1, (inStand.length - 1) / (STAND_PICTURES - 1));
  const at = Array.from(
    { length: STAND_PICTURES },
    (_, i) => inStand[Math.min(inStand.length - 1, Math.round(i * step))],
  );
  return [...new Set(at.filter(t => t !== undefined))];
}

/** What the model found, and its pictures given back. @param {any} r */
const closeMasks = r => (r.segmentationMasks || []).forEach((/** @type {any} */ m) => m.close && m.close());

/**
 * Looks for the athlete in the whole picture.
 * @param {HTMLCanvasElement} up
 * @param {any} still
 * @returns {Square|null}
 */
function findAthlete(up, still) {
  const finder = newAthleteCrop();
  for (let i = 0; i < 8; i++) {
    const r = still.detect(finder.view(up, up.width, up.height));
    closeMasks(r);
    if (finder.took((r.landmarks || [])[0], up.width, up.height, i)) return finder.square();
  }
  return null;
}

/**
 * Reads the pictures of the stand; the square follows the athlete.
 * @param {Recording} rec @param {ThrowOptions} o @returns {Promise<StandRead>}
 */
export async function readStand({ blob, film, times }, o) {
  const at = standTimes(times, o.standMs);
  const up = document.createElement("canvas");
  const cut = document.createElement("canvas");
  const out = /** @type {StandRead} */ ({ stands: [], square: null, W: 0, H: 0, of: at.length });
  await picturesAt(blob, film, at, c => {
    upright(c, o.turn, up);
    const W = (out.W = up.width);
    const H = (out.H = up.height);
    if (o.square && !out.square) {
      const q = W / o.square.w; // the live picture was smaller
      out.square = { x: q * o.square.x, y: q * o.square.y, side: q * o.square.side };
    }
    const square = out.square || findAthlete(up, o.still);
    if (!square) return;
    out.square = square;
    const r = o.still.detect(drawSquare(up, square, cut, STAND_PX));
    const lm = (r.landmarks || [])[0];
    const raw = (r.segmentationMasks || [])[0];
    try {
      if (!lm || !raw) return;
      const s = standOf(lm, o.readMask(raw), square);
      if (s) out.stands.push(s);
      out.square = squareAround(fromSquare(lm, square, W, H), W, H);
    } finally {
      closeMasks(r);
    }
  });
  return out;
}

/**
 * The room as the phone sees it: how far the athlete stands, how high the phone is, and px and cm in both directions.
 * @param {StandRead} read @param {ThrowOptions} o
 */
export function worldOf({ stands, W, H }, { heightCm, pitchUpDeg, rollDeg, fPx }) {
  const floors = /** @type {Array<{f: import("../sit-reach/handAndHeels.js").Floor, z: number, s: Stand}>} */ ([]);
  for (const s of stands) {
    const f = floorFromSide({ heightCm, head: s.head, sole: s.sole, pitchUpDeg, rollDeg, fPx, w: W, h: H });
    const g = f && onFloor(s.sole, f);
    if (f && g) floors.push({ f, z: g.z, s });
  }
  if (floors.length < STAND_LEAST) return null;
  const zs = floors.map(q => q.z);
  const nearZ = median(zs);
  const depth = nearZ + FOOT_EDGE * heightCm;
  const camH = median(floors.map(q => q.f.camH));
  const cam = { ...floors[0].f, camH };
  return {
    W,
    H,
    fPx,
    cam,
    camH,
    depth,
    depthSd: Math.hypot(DEPTH_SHARE * depth, (Math.max(...zs) - Math.min(...zs)) / 2 / Math.sqrt(zs.length)),
    /**
     * Where a place of the picture lies, as shares of the depth: a to the right, b down.
     * @param {number} x
     * @param {number} y
     */
    dirOf: (x, y) => {
      const q = ray({ x, y }, cam);
      return { a: q.x, b: q.down };
    },
    /** cm at the athlete in px. @param {number} cm */
    wide: cm => (cm * fPx) / depth,
    /** The rear heel in every picture of the stand (cm). @param {number} dir the way of the throw: 1 right, -1 left */
    heelsAt: dir =>
      floors.map(({ s }) => {
        const xs = s.heels.map(
          (h, i) => ray(h, cam).x * (nearZ + (i ? FOOT_EDGE + FOOT_MID : FOOT_EDGE - FOOT_MID) * heightCm),
        );
        return dir > 0 ? Math.max(...xs) : Math.min(...xs);
      }),
  };
}
