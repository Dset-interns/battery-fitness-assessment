// Sit-ups, after the recording: the pictures of the set are read again one after the other, enlarged around the
// athlete, who is the one with the hips where they were at "go" (never the partner). The phone's tilt is taken out
// of every point, the floor is found under the lying body, and small grey pictures are kept for the second count
// (src/tests/sit-ups/secondCount.js). The pictures stay on the phone.
import { drawSquare, fromSquare } from "../../camera/athleteCrop.js";
import { openFrames } from "../../camera/mp4Frames.js";
import { median } from "../../shared/numeric.js";
import { rearOfBodyX } from "../../vision/bodyOutline.js";
import { ray } from "../../vision/ray.js";
import { upright } from "../../vision/upright.js";
import { ELBOW_LAND_WAIT_MS, TOP_TORSO_MIN_DEG } from "./counter.js";
import { athleteOf, lockOn } from "./guide.js";
/** @typedef {import("./judge.js").Look} Look */

/**
 * A picture is read this long (ms) after the one before it, so about 15 of the 30 in a second: a sit-up takes
 * over a second. The set is read from this long before "go". Own design.
 */
export const LOOK_MS = 60;
export const BEFORE_GO_MS = 1200;

/**
 * The square around the athlete: so many times as wide as they lie, with this share of it under the feet,
 * enlarged to this (px). Own design.
 */
export const SQUARE_WIDE = 1.35;
export const SQUARE_UNDER = 0.12;
export const SQUARE_PX = 512;

/** So often the model may read somebody else before the one that looks for two people takes over. Own design. */
export const WRONG_MOST = 5;

/**
 * Least visibility of a point that is used; the four points of the body, and the others. The live check uses
 * the same.
 */
const BODY_SEEN = 0.38;
const POINT_SEEN = 0.35;

/** Between elbow and knee this much background, as a share of the thigh (about 5 cm), is a gap. Own design. */
export const GAP_SHARE = 0.12;

/**
 * Side of a small grey picture, and the size of a kept picture (px) and the part of the square over it that is
 * left out.
 */
const GREY_PX = 32;
export const TILE_W = 448;
export const TILE_H = 358;
const TILE_FROM = 0.2;

/**
 * A picture is kept from this back angle on (degrees), one for each time the back came down by TILE_FALL from
 * its highest. Own design.
 */
const TILE_FROM_DEG = 30;
const TILE_FALL = 12;

/** The floor is read in so many pictures of the lying athlete. Own design. */
const FLOOR_PICTURES = 12;

/** The seat is read in the first pictures of the athlete sitting up. Own design. */
const SEAT_PICTURES = 30;

/** @typedef {{x: number, y: number}} Pt */
/** @typedef {{t: number, canvas: HTMLCanvasElement, torso: number}} Tile */
/**
 * @typedef {{t: number, pts: Record<string, Pt & {v: number}>|null, gap: boolean|null}} Raw pts: px, the
 *   phone's tilt taken out
 */
/**
 * A line on the floor: y at x = 0 and its rise for each px.
 * @typedef {{y0: number, slope: number, byOutline: boolean}} FloorLine
 */

/**
 * The square that holds the athlete lying and sitting up, from the points while lying.
 * @param {any[]} lm 0 to 1 of the picture
 * @param {number} W
 * @param {number} H
 */
export function situpSquare(lm, W, H) {
  const xs = [0, 11, 12, 23, 24, 25, 26, 27, 28, 29, 30].map(i => lm[i].x * W);
  const low = Math.max(...[11, 12, 23, 24, 27, 28, 29, 30].map(i => lm[i].y * H));
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const side = SQUARE_WIDE * (x1 - x0);
  return { x: (x0 + x1) / 2 - side / 2, y: low - (1 - SQUARE_UNDER) * side, side };
}

/**
 * Is there a gap in the outline between two points?
 * @param {{data: ArrayLike<number>, w: number, h: number, thr: number}} m
 * @param {number} N px the points are in
 * @param {Pt} a
 * @param {Pt} b
 * @param {number} least px
 */
export function gapBetween(m, N, a, b, least) {
  const d = Math.hypot(b.x - a.x, b.y - a.y);
  const n = Math.max(2, Math.ceil(d / 2));
  let run = 0;
  let most = 0;
  for (let i = 0; i <= n; i++) {
    const c = Math.floor(((a.x + ((b.x - a.x) * i) / n) * m.w) / N);
    const r = Math.floor(((a.y + ((b.y - a.y) * i) / n) * m.h) / N);
    if (c >= 0 && r >= 0 && c < m.w && r < m.h && m.data[r * m.w + c] < m.thr) {
      run += d / n;
      most = Math.max(most, run);
    } else run = 0;
  }
  return most >= least;
}

/**
 * The lower end of the outline straight under a point (px), or null.
 * @param {{data: ArrayLike<number>, w: number, h: number, thr: number}} m
 * @param {number} N
 * @param {Pt} p
 */
export function under(m, N, p) {
  const c = Math.floor((p.x * m.w) / N);
  let r = Math.floor((p.y * m.h) / N);
  if (c < 0 || c >= m.w || r < 0 || r >= m.h || m.data[r * m.w + c] < m.thr) return null;
  while (r + 1 < m.h && m.data[(r + 1) * m.w + c] >= m.thr) r++;
  return r + 1 >= m.h ? null : { x: p.x, y: ((r + 1) * N) / m.h };
}

/**
 * The floor from the places where the lying body rests on it; without the outline a level line through the
 * heel.
 * @param {Array<{head: Pt, feet: Pt}>} rests
 * @param {number[]} heels y
 * @returns {FloorLine|null}
 */
export function floorOf(rests, heels) {
  if (rests.length >= 3) {
    const m = (/** @type {"head"|"feet"} */ k, /** @type {"x"|"y"} */ c) => median(rests.map(r => r[k][c]));
    const dx = m("feet", "x") - m("head", "x");
    if (Math.abs(dx) > 1) {
      const slope = (m("feet", "y") - m("head", "y")) / dx;
      return { y0: m("head", "y") - slope * m("head", "x"), slope, byOutline: true };
    }
  }
  return heels.length ? { y0: median(heels), slope: 0, byOutline: false } : null;
}

/**
 * From points to what the judge reads.
 * @param {Raw[]} raws
 * @param {FloorLine|null} floor
 * @returns {{looks: Look[], legPx: number|null}}
 */
export function looksOf(raws, floor) {
  const D = (/** @type {Pt} */ a, /** @type {Pt} */ b) => Math.hypot(a.x - b.x, a.y - b.y);
  const have = raws.flatMap(r => (r.pts ? [r.pts] : []));
  if (!have.length) return { looks: raws.map(r => blank(r.t)), legPx: null };
  const thigh = Math.max(1, median(have.map(p => D(p.hip, p.kn))));
  const back = Math.max(1, median(have.map(p => D(p.sh, p.hip))));
  const ok = (/** @type {Pt & {v: number}} */ p) => p.v >= POINT_SEEN;
  const looks = raws.map(r => {
    const p = r.pts;
    if (!p) return blank(r.t);
    const a = Math.atan2(p.hip.y - p.kn.y, p.hip.x - p.kn.x);
    const b = Math.atan2(p.an.y - p.kn.y, p.an.x - p.kn.x);
    const k = (Math.abs(a - b) * 180) / Math.PI;
    return {
      t: r.t,
      torso: (Math.atan2(Math.max(0, p.hip.y - p.sh.y), Math.abs(p.sh.x - p.hip.x) + 1e-6) * 180) / Math.PI,
      knee: k > 180 ? 360 - k : k,
      reach: ok(p.el) ? D(p.el, p.kn) / thigh : null,
      gap: ok(p.el) ? r.gap : null,
      hand: ok(p.wr) && ok(p.ear) ? D(p.wr, p.ear) / back : null,
      handSure: Math.min(p.wr.v, p.ear.v),
      elbow: ok(p.el) && floor ? (floor.y0 + floor.slope * p.el.x - p.el.y) / back : null,
      elbowSure: p.el.v,
    };
  });
  return { looks, legPx: median(have.map(p => D(p.hip, p.kn) + D(p.kn, p.an))) };
}

/** @param {number} t @returns {Look} */
const blank = t => ({
  t,
  torso: null,
  knee: 0,
  reach: null,
  gap: null,
  hand: null,
  elbow: null,
  elbowSure: 0,
  handSure: 0,
});

/**
 * @param {Blob} blob
 * @param {{pose: any, openTwo: () => Promise<any>, readMask: (m: any) => any, turn: number, goMs: number,
 *   windowSec: number, lying: any[], frameW: number, pitchUpDeg: number, rollDeg: number, fPx: number,
 *   onProgress?: (p: number) => void, onFallback?: (m: string) => void}} o goMs: "go" in the recording; lying:
 *   the athlete's points at "go", 0 to 1 of the live picture; frameW: its width, for which fPx holds; openTwo: a
 *   model for two people and single pictures, opened only when needed
 */
export async function readSitups(blob, o) {
  let film = null;
  try {
    film = await openFrames(blob);
    if (!film && o.onFallback) o.onFallback("not readable frame by frame");
  } catch (e) {
    if (o.onFallback) o.onFallback(String(e));
  }
  if (!film) return { ok: /** @type {const} */ (false), why: "clip" };
  const from = o.goMs - BEFORE_GO_MS;
  const to = o.goMs + o.windowSec * 1000 + ELBOW_LAND_WAIT_MS;
  const up = document.createElement("canvas");
  const cut = document.createElement("canvas");
  const tiny = document.createElement("canvas");
  const N = SQUARE_PX;
  tiny.width = tiny.height = GREY_PX;
  const tinyX = /** @type {CanvasRenderingContext2D} */ (tiny.getContext("2d", { willReadFrequently: true }));
  tinyX.imageSmoothingQuality = "high";
  const raws = /** @type {Raw[]} */ ([]);
  const greys = /** @type {Array<{t: number, px: Float32Array}>} */ ([]);
  const tiles = /** @type {Tile[]} */ ([]);
  const rests = /** @type {Array<{head: Pt, feet: Pt}>} */ ([]);
  const heels = /** @type {number[]} */ ([]);
  const seats = /** @type {number[]} */ ([]);
  const votes = { l: 0, r: 0 };
  let sq = /** @type {{x: number, y: number, side: number}|null} */ (null);
  let lock = /** @type {import("./guide.js").Lock|null} */ (null);
  let W = 0;
  let H = 0;
  let last = -Infinity;
  let ts = -1;
  let wrong = 0;
  let two = /** @type {any} */ (null);
  let best = /** @type {Tile|null} */ (null);
  let done = 0;
  let low = Infinity;
  let cam = { fPx: 1, pitch: 0, roll: 0, w: 1, h: 1 };
  const want = (/** @type {number} */ t) => {
    if (t - last < LOOK_MS) return false;
    last = t;
    return true;
  };
  await film.each(from, to, want, async (c, t) => {
    upright(c, o.turn, up);
    if (!sq) {
      W = up.width;
      H = up.height;
      sq = situpSquare(o.lying, W, H);
      lock = lockOn(o.lying, W, H);
      cam = {
        fPx: (o.fPx * W) / o.frameW,
        pitch: (o.pitchUpDeg * Math.PI) / 180,
        roll: (o.rollDeg * Math.PI) / 180,
        w: W,
        h: H,
      };
    }
    const S = sq;
    const level = (/** @type {Pt} */ p) => {
      const q = ray(p, cam);
      return { x: cam.fPx * q.x, y: cam.fPx * q.down };
    };
    const whole = (/** @type {Pt} */ p) => ({ x: S.x + (p.x * S.side) / N, y: S.y + (p.y * S.side) / N });
    drawSquare(up, S, cut, N);
    tinyX.drawImage(cut, 0, 0, GREY_PX, GREY_PX);
    const d = tinyX.getImageData(0, 0, GREY_PX, GREY_PX).data;
    const px = new Float32Array(GREY_PX * GREY_PX);
    for (let i = 0; i < px.length; i++) px[i] = 0.3 * d[4 * i] + 0.59 * d[4 * i + 1] + 0.11 * d[4 * i + 2];
    greys.push({ t, px });
    const read = (/** @type {any} */ r) => {
      const list = r.landmarks || [];
      const i = athleteOf(
        list.map((/** @type {any[]} */ lm) => fromSquare(lm, S, W, H)),
        W,
        H,
        lock,
      );
      return {
        r,
        lm: i < 0 ? null : list[i],
        raw: i < 0 ? null : (r.segmentationMasks || [])[i],
        other: list.length > 0 && i < 0,
      };
    };
    const shut = (/** @type {any} */ r) =>
      (r.segmentationMasks || []).forEach((/** @type {any} */ m) => m.close && m.close());
    ts = Math.max(ts + 1, Math.round(t));
    let R = read(two && wrong >= WRONG_MOST ? two.detect(cut) : o.pose.detectForVideo(cut, ts));
    if (R.other && !(two && wrong >= WRONG_MOST)) {
      wrong++;
      shut(R.r);
      two = two || (await o.openTwo());
      R = read(two.detect(cut));
    }
    try {
      const raw = /** @type {Raw} */ ({ t, pts: null, gap: null });
      const lm = R.lm;
      raws.push(raw);
      if (lm) {
        const see = (/** @type {number[]} */ v) => v.reduce((s, i) => s + (lm[i].visibility ?? 0), 0);
        votes.l += see([11, 13, 23, 25]);
        votes.r += see([12, 14, 24, 26]); // the side towards the phone is one and the same through the set
        const side =
          votes.l >= votes.r
            ? { sh: 11, el: 13, wr: 15, hip: 23, kn: 25, an: 27, heel: 29, ear: 7 }
            : { sh: 12, el: 14, wr: 16, hip: 24, kn: 26, an: 28, heel: 30, ear: 8 };
        const at = (/** @type {number} */ i) => ({ x: lm[i].x * N, y: lm[i].y * N });
        const v = (/** @type {number} */ i) => lm[i].visibility ?? 0;
        if ([side.sh, side.hip, side.kn, side.an].every(i => v(i) >= BODY_SEEN)) {
          const pts = Object.fromEntries(
            Object.entries(side).map(([k, i]) => [k, { ...level(whole(at(i))), v: v(i) }]),
          );
          const torso =
            (Math.atan2(Math.max(0, pts.hip.y - pts.sh.y), Math.abs(pts.sh.x - pts.hip.x) + 1e-6) * 180) / Math.PI;
          raw.pts = pts;
          const lies = torso < 15;
          const sits = torso >= TOP_TORSO_MIN_DEG - 6;
          if (lies && pts.heel.v >= POINT_SEEN && heels.length < FLOOR_PICTURES) heels.push(pts.heel.y);
          const m = R.raw && ((lies && rests.length < FLOOR_PICTURES) || sits) ? o.readMask(R.raw) : null;
          if (m && lies) {
            const a = under(m, N, at(side.sh));
            const b = under(m, N, at(side.heel));
            if (a && b) rests.push({ head: level(whole(a)), feet: level(whole(b)) });
          }
          if (m && sits) {
            if (v(side.el) >= POINT_SEEN)
              raw.gap = gapBetween(
                m,
                N,
                at(side.el),
                at(side.kn),
                GAP_SHARE * Math.hypot(at(side.hip).x - at(side.kn).x, at(side.hip).y - at(side.kn).y),
              );
            if (seats.length < SEAT_PICTURES && v(side.heel) >= POINT_SEEN) {
              const hip = at(side.hip);
              const heel = at(side.heel);
              const x = rearOfBodyX(m, N, N, hip, heel.x > hip.x ? -1 : 1, 0.04 * N);
              if (x !== null) seats.push(Math.abs(level(whole({ x, y: heel.y })).x - pts.heel.x));
            }
          }
          low = Math.min(low, torso);
          if (torso >= TILE_FROM_DEG && (best ? torso > best.torso : torso > low + TILE_FALL)) {
            const k = best ? best.canvas : document.createElement("canvas");
            drawTile(k, cut, at(side.el), at(side.kn), v(side.el) >= POINT_SEEN);
            best = { t, canvas: k, torso };
          } else if (best && torso < best.torso - TILE_FALL) {
            tiles.push(best);
            best = null;
            low = torso;
          }
        }
      }
    } finally {
      shut(R.r);
    }
    done++;
    if (o.onProgress) o.onProgress(Math.min(1, (t - from) / (to - from)));
    if (done % 4 === 0) await new Promise(r => setTimeout(r, 0));
  });
  if (best) tiles.push(best);
  if (two) two.close();
  const floor = floorOf(rests, heels);
  const L = looksOf(raws, floor);
  const seen = raws.filter(r => r.pts).length;
  const span = raws.length > 1 ? raws[raws.length - 1].t - raws[0].t : 0;
  if (!seen) return { ok: /** @type {const} */ (false), why: "clip" };
  return {
    ok: /** @type {const} */ (true),
    looks: L.looks,
    greys,
    tiles,
    legPx: L.legPx,
    seatPx: seats,
    heelSeen: raws.filter(r => r.pts && r.pts.heel.v >= POINT_SEEN).length / seen,
    note: {
      pictures: raws.length,
      seen,
      wrong,
      floorBy: floor ? (floor.byOutline ? "outline" : "heel") : null,
      floorDeg: floor ? Math.round((10 * Math.atan(floor.slope) * 180) / Math.PI) / 10 : null,
      winFps: span > 0 ? Math.round((10000 * (raws.length - 1)) / span) / 10 : null,
      tiles: tiles.length,
    },
  };
}

/** @param {HTMLCanvasElement} k @param {HTMLCanvasElement} cut @param {Pt} el @param {Pt} kn @param {boolean} seen */
function drawTile(k, cut, el, kn, seen) {
  k.width = TILE_W;
  k.height = TILE_H;
  const x = /** @type {CanvasRenderingContext2D} */ (k.getContext("2d"));
  const N = SQUARE_PX;
  const s = TILE_W / N;
  x.drawImage(cut, 0, TILE_FROM * N, N, (1 - TILE_FROM) * N, 0, 0, TILE_W, TILE_H);
  if (!seen) return;
  const P = (/** @type {Pt} */ p) => /** @type {const} */ ([p.x * s, (p.y - TILE_FROM * N) * s]);
  x.strokeStyle = "#fff";
  x.lineWidth = 2;
  x.beginPath();
  x.moveTo(...P(el));
  x.lineTo(...P(kn));
  x.stroke();
  for (const p of [el, kn]) {
    x.beginPath();
    x.arc(...P(p), 6, 0, 7);
    x.stroke();
  }
}
