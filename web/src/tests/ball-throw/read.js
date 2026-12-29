// The backward ball throw, after the recording: the athlete's size and heels from the still stand (stand.js), the
// ball in
// every picture from the swing to the ground (watch.js), its flight (flight3d.js), the landing (landing.js), and the
// moment the ball left the hands. Two distances come out: from the heels (the score; user, 28 Dec 2026) and from the
// point
// of release. The pictures stay on the phone.
import { openFrames } from "../../camera/mp4Frames.js";
import { picturesAt } from "../../camera/readPictures.js";
import { median } from "../../shared/numeric.js";
import { upright } from "../../vision/upright.js";
import { BALL_CM, findFlight, releaseOf } from "./flight3d.js";
import { dragOf, fitFlight, placeAt, spreadOf } from "./flightFit.js";
import { findLanding } from "./landing.js";
import { pixelsOf } from "./place.js";
import { STAND_LEAST, readStand, worldOf } from "./stand.js";
import { watchThrow, watchTimes } from "./watch.js";

/** @typedef {import("../../camera/athleteCrop.js").Square} Square */
/** @typedef {import("./flight3d.js").Spot} Spot */
/** @typedef {import("./stand.js").World} World */
/** @typedef {import("./stand.js").Stand} Stand */
/** @typedef {import("./watch.js").Hands} Hands */
/** @typedef {NonNullable<Awaited<ReturnType<typeof openFrames>>>} Film */
/** @typedef {{blob: Blob, film: Film, times: number[]}} Recording times: of its pictures, in order */
/** @typedef {NonNullable<ReturnType<typeof flightOf>>} Flight */
/** @typedef {NonNullable<ReturnType<typeof import("./flight3d.js").touchDown>>} Landing */
/**
 * @typedef {{pose: any, still: any, readMask: (m: any) => any, turn: number, standMs: number, swingMs:
 *   number[]|null, releaseMs: number|null, heightCm: number, pitchUpDeg: number, rollDeg: number, fPx: number,
 *   kg: number, square: (Square & {w: number})|null, onProgress?: (p: number) => void, onFallback?: (m: string)
 *   => void}} ThrowOptions standMs: when the still stand was done; swingMs: from when to when the hands moved;
 * releaseMs:
 *   about when the ball was let go, as the guide saw it, null when it did not (ms in the recording); kg: the
 *   ball; square: where the athlete stood, from the live picture
 */

const r1 = (/** @type {number} */ v) => Math.round(v * 10) / 10;
const orNull = (/** @type {number|null} */ v) => (v === null ? null : r1(v));

/** @param {string} why @param {Record<string, unknown>} [note] */
const bad = (why, note = {}) => ({ ok: /** @type {const} */ (false), why, note });

/** @param {Blob} blob @param {ThrowOptions} o @returns {Promise<Recording|null>} */
async function openRecording(blob, { onFallback = () => {} }) {
  try {
    const film = await openFrames(blob);
    if (film) return { blob, film, times: [...film.times].sort((a, b) => a - b) };
    onFallback("not readable frame by frame");
  } catch (e) {
    onFallback(String(e));
  }
  return null;
}

/**
 * The flight of the ball: with the athlete's distance as known, and once more with it left free, as a check on gravity.
 * @param {Spot[]} all the spots of the flight; the last may be the touch @param {World} w @param {number} kg
 */
function flightOf(all, w, kg) {
  const air = all.slice(0, -1);
  const size = median(air.map(p => (p.size || 0) * w.depth));
  const k = dragOf(kg, Math.min(BALL_CM[1], Math.max(BALL_CM[0], size)));
  const fit = fitFlight(air, { depth: w.depth, depthSd: w.depthSd, fPx: w.fPx, k });
  const free = fitFlight(air, { depth: w.depth, depthSd: 0.4 * w.depth, fPx: w.fPx, k });
  if (!fit || !free) return null;
  const { path } = fit;
  return { air, last: air[air.length - 1], size, fit, free, path, dir: Math.sign(path.vx) || 1 };
}

/**
 * The hands and the feet at the release.
 * @param {Hands[]} hands
 * @param {ReturnType<typeof releaseOf>} rel
 * @param {number} from ms
 * @param {number} dir
 */
function bodyAtRelease(hands, rel, from, dir) {
  if (!rel) return { handsApartCm: null, overHeadCm: null, stepCm: null };
  const at = hands.reduce((p, q) => (Math.abs(q.t - rel.t) < Math.abs(p.t - rel.t) ? q : p));
  const still = hands.filter(q => q.t * 1000 < from + 300);
  return {
    handsApartCm: at.apart,
    overHeadCm: at.near - rel.d,
    stepCm: still.length ? (at.heelX - median(still.map(q => q.heelX))) * dir : null,
  };
}

/**
 * The two distances and what is checked about them.
 * @param {{f: Flight, w: World, land: Landing, rel: ReturnType<typeof releaseOf>, hands: Hands[], stands: Stand[],
 *   from: number}} o
 */
function readingOf({ f, w, land, rel, hands, stands, from }) {
  const heelXs = w.heelsAt(f.dir);
  const heelX = median(heelXs);
  const to = (/** @type {number} */ x, /** @type {number} */ z) => Math.hypot(land.x - x, land.z - z);
  const read = {
    cm: to(heelX, w.depth),
    sdCm: spreadOf(p => placeAt(p, land.t).x, f.path, f.fit.cov),
    releaseCm: rel ? to(rel.x, rel.z) : null,
    gravityShare: f.free.path.z0 / w.depth - 1,
    errPx: f.fit.errPx,
    ballCm: f.size,
    air: f.air.length,
    by: land.by,
    floorOffCm: land.floorOffCm,
    camHeightCm: w.camH,
    facesThrow: median(stands.map(s => s.faces)) === f.dir,
    heelsByEdge: stands.filter(s => s.byEdge).length >= STAND_LEAST,
    heelSpreadCm: Math.max(...heelXs) - Math.min(...heelXs),
    ...bodyAtRelease(hands, rel, from, f.dir),
  };
  return { read, heelX };
}

/**
 * What the picture of the landing shows.
 * @param {Flight} f
 * @param {World} w
 * @param {Landing} land
 * @param {ReturnType<typeof releaseOf>} rel
 * @param {number} heelX
 */
function drawingOf(f, w, land, rel, heelX) {
  const start = rel ? rel.t : f.air[0].t;
  return {
    cam: w.cam,
    heel: { x: heelX, z: w.depth, d: w.camH },
    land: { x: land.x, z: land.z, d: land.d + f.size / 2 },
    release: rel ? { x: rel.x, z: rel.z, d: rel.d } : null,
    arc: Array.from({ length: 41 }, (_, i) => placeAt(f.path, start + ((land.t - start) * i) / 40)),
  };
}

/** The picture nearest to this time. @param {Recording} rec @param {number} ms @param {number} turn */
async function pictureAt({ blob, film, times }, ms, turn) {
  const at = times.reduce((a, b) => (Math.abs(b - ms) < Math.abs(a - ms) ? b : a));
  const up = document.createElement("canvas");
  let pic = /** @type {ImageData|null} */ (null);
  await picturesAt(blob, film, [at], c => {
    pic = pixelsOf(upright(c, turn, up));
  });
  return /** @type {ImageData|null} */ (pic);
}

/** Pictures a second during the flight. @param {number[]} inside @param {Flight} f */
function flightFps(inside, { air, last }) {
  const t = inside.filter(q => q >= 1000 * air[0].t && q <= 1000 * last.t);
  return t.length > 1 ? r1((1000 * (t.length - 1)) / (t[t.length - 1] - t[0])) : null;
}

/**
 * The numbers for the log.
 * @param {ReturnType<typeof readingOf>["read"]} read
 * @param {Flight} f
 * @param {World} w
 * @param {Landing} land
 * @param {ReturnType<typeof releaseOf>} rel
 */
const noteOf = (read, { path }, w, land, rel) => ({
  cm: r1(read.cm),
  sdCm: r1(read.sdCm),
  releaseCm: orNull(read.releaseCm),
  gravityShare: Math.round(1000 * read.gravityShare) / 1000,
  errPx: Math.round(100 * read.errPx) / 100,
  ballCm: r1(read.ballCm),
  by: land.by,
  floorOffCm: r1(land.floorOffCm),
  sideCm: r1(land.z - w.depth),
  landMs: Math.round(1000 * land.t),
  releaseMs: rel ? Math.round(1000 * rel.t) : null,
  speedMs: r1(Math.hypot(path.vx, path.vd) / 100),
  readoutMs: r1(1000 * path.read),
  leanCmS2: r1(path.lean),
  heelSpreadCm: r1(read.heelSpreadCm),
  heelsByEdge: read.heelsByEdge,
  facesThrow: read.facesThrow,
  handsApartCm: orNull(read.handsApartCm),
  overHeadCm: orNull(read.overHeadCm),
  stepCm: orNull(read.stepCm),
});

/** @param {Blob} blob @param {ThrowOptions} o */
export async function readThrow(blob, o) {
  const tell = o.onProgress || (() => {});
  const rec = await openRecording(blob, o);
  if (!rec) return bad("clip");
  const stand = await readStand(rec, o);
  const { stands, square } = stand;
  const info = /** @type {Record<string, any>} */ ({ stands: stands.length, of: stand.of, by: "frames" });
  const w = square && stands.length >= STAND_LEAST ? worldOf(stand, o) : null;
  if (!square || !w) return bad("stand", info);
  Object.assign(info, {
    depthCm: r1(w.depth),
    depthSdCm: r1(w.depthSd),
    camHeightCm: r1(w.camH),
    pxPerM: r1(w.wide(100)),
  });
  tell(0.15);
  const span = watchTimes(o);
  if (!span) return bad("guide", info);
  const { inside, frames, hands } = await watchThrow(rec, o, w, square, span);
  const all = findFlight(frames, { depth: w.depth, fPx: o.fPx, k: dragOf(o.kg, 20) });
  Object.assign(info, {
    looked: frames.length,
    spots: frames.reduce((s, q) => s + q.spots.length, 0),
    hands: hands.length,
    inAir: all ? all.length : 0,
  });
  const f = all && flightOf(all, w, o.kg);
  if (!f) return bad("flight", info);
  const { land, after, left } = await findLanding(rec, o, w, f);
  if (left) return bad("left", info);
  if (!land) return bad("landing", { ...info, after });
  const rel = releaseOf(f.path, hands, w.depth, f.air[0].t);
  const { read, heelX } = readingOf({ f, w, land, rel, hands, stands, from: span.from });
  const pic = await pictureAt(rec, 1000 * land.t, o.turn);
  tell(1);
  const note = { ...info, ...noteOf(read, f, w, land, rel), after, winFps: flightFps(inside, f) };
  return { ok: /** @type {const} */ (true), read, draw: drawingOf(f, w, land, rel, heelX), pic, note };
}
