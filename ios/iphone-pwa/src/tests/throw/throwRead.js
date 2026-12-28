// The backward ball throw, after the recording: the athlete's size and heels from the still stand, the ball in every picture from the swing to the ground, its flight (src/core/ballFlight3d.js), the landing, and the moment the
// ball left the hands. Two distances come out: from the heels (the score; user, 28 Dec 2026) and from the point of release. The pictures stay on the phone.
import { openFrames } from "../../ui/mp4Frames.js";
import { picturesAt } from "../../ui/jumpReader.js";
import { drawSquare, fromSquare, squareAround, newAthleteCrop } from "../../ui/athleteCrop.js";
import { maskTopInBand } from "../../measure/heightVertex.js";
import { ray, onFloor } from "../../measure/reachPicture.js";
import { median } from "../../core/numeric.js";
import { floorFromSide, feetOf } from "../../core/broadPicture.js";
import { FOOT_EDGE, FOOT_MID } from "../../core/jumpSize.js";
import { movingSpots } from "../../core/ballPicture.js";
import { BALL_CM, DEPTH_SHARE, dragOf, findFlight, fitFlight, touchDown, releaseOf, placeAt, spreadOf } from "../../core/ballFlight3d.js";
import { upright } from "../bjump/bjumpRead.js";

/** @typedef {import("../../ui/athleteCrop.js").Square} Square */
/** @typedef {import("../../core/ballFlight3d.js").Spot} Spot */
/** The stand is read in so many pictures over so long (ms) before the guide called it done; at least so many must be readable. Own design. */
export const STAND_PICTURES = 5, STAND_MS = 700, STAND_LEAST = 2;
/** The square with the athlete is enlarged to this for the outline (px). Own design. */
export const STAND_PX = 768;
/** The ball is looked for from this long before the guide saw the hands go up to this long after (ms), each picture against those this many before and after it. Own design: in 4 pictures the ball moves over 40 cm. */
export const BEFORE_MS = 900, AFTER_MS = 3300, LAG = 4;
/** After the touch the ball may stop dead, so it is looked for against one picture from before it came, near where it fell: from, to (s after the last spot in the air), and how far around (cm). Own design. */
export const REST_BEFORE_S = 0.17, REST_AFTER_S = 0.3, REST_AROUND_CM = 130;
/** The hands are only said to be apart when both wrists are at least this sure. Own design. */
export const WRIST_SURE = 0.6;
/** The ball leaves the picture when its last spot is nearer to the edge than this share of the width. Own design. */
export const EDGE = 0.03;

/** The camera, as ray() wants it. @typedef {{fPx: number, pitch: number, roll: number, w: number, h: number}} Cam */

/**
 * The athlete standing side-on, from the outline in the enlarged square. All in px of the whole picture.
 * @param {any[]} lm  points, 0 to 1 of the square @param {{w: number, h: number, data: ArrayLike<number>, thr: number}} mask @param {Square} sq @returns {{head: {x: number, y: number}, sole: {x: number, y: number}, heels: Array<{x: number, y: number}>, faces: number, byEdge: boolean}|null}
 */
export function standOf(lm, mask, sq) {
  const N = STAND_PX, P = (/** @type {number} */ i) => ({ x: lm[i].x * N, y: lm[i].y * N }), pts = [29, 30, 31, 32].map(P), low = Math.max(...pts.map(p => p.y)), tall = low - P(0).y; if (!(tall > 0.2 * N)) return null;
  const out = (/** @type {{x: number, y: number}} */ p) => ({ x: sq.x + p.x * sq.side / N, y: sq.y + p.y * sq.side / N }), hx = (P(7).x + P(8).x) / 2, top = maskTopInBand(mask, N, N, hx, 0.05 * tall, P(0).y - 0.25 * tall, P(0).y); if (top === null) return null;
  const is = (/** @type {number} */ x, /** @type {number} */ y) => { const c = Math.floor((x + 0.5) * mask.w / N), r = Math.floor((y + 0.5) * mask.h / N); return c >= 0 && r >= 0 && c < mask.w && r < mask.h && mask.data[r * mask.w + c] > mask.thr; };
  const shins = [25, 26].map(i => ({ x: P(i).x + 0.7 * (P(i + 2).x - P(i).x), y: P(i).y + 0.7 * (P(i + 2).y - P(i).y) })).concat([P(27), P(28)]), f = feetOf(is, pts, shins, tall), faces = Math.sign(pts[2].x + pts[3].x - pts[0].x - pts[1].x) || 1;
  if (f && f.heels.length) return { head: out({ x: hx, y: top }), sole: out(f.sole), heels: f.heels.map(out), faces, byEdge: true };
  return { head: out({ x: hx, y: top }), sole: out({ x: (pts[0].x + pts[2].x) / 2, y: low + 0.01 * tall }), heels: [out({ x: (faces > 0 ? Math.min : Math.max)(pts[0].x, pts[1].x) - faces * 0.02 * tall, y: low })], faces, byEdge: false };
}

/**
 * @param {Blob} blob
 * @param {{pose: any, still: any, readMask: (m: any) => any, turn: number, standMs: number, swingMs: number[]|null, releaseMs: number|null, heightCm: number, pitchUpDeg: number, rollDeg: number, fPx: number, kg: number, square: (Square & {w: number})|null, onProgress?: (p: number) => void, onFallback?: (m: string) => void}} o
 *   standMs: when the still stand was done; swingMs: from when to when the hands moved; releaseMs: about when the ball was let go, as the guide saw it, null when it did not (ms in the recording); kg: the ball; square: where the athlete stood, from the live picture
 */
export async function readThrow(blob, o) {
  const bad = (/** @type {string} */ why, /** @type {Record<string, unknown>} */ note = {}) => ({ ok: /** @type {const} */ (false), why, note }), r1 = (/** @type {number} */ v) => Math.round(v * 10) / 10, tell = (/** @type {number} */ p) => { if (o.onProgress) o.onProgress(p); };
  let film = null; try { film = await openFrames(blob); if (!film && o.onFallback) o.onFallback("not readable frame by frame"); } catch (e) { if (o.onFallback) o.onFallback(String(e)); } if (!film) return bad("clip");
  const times = [...film.times].sort((a, b) => a - b), up = document.createElement("canvas"), cut = document.createElement("canvas"), rest = () => new Promise(r => setTimeout(r, 0));
  // 1. The stand: size, floor, heels
  const inStand = times.filter(t => t >= o.standMs - STAND_MS && t <= o.standMs), step = Math.max(1, (inStand.length - 1) / (STAND_PICTURES - 1)), at = [...new Set(Array.from({ length: STAND_PICTURES }, (_, i) => inStand[Math.min(inStand.length - 1, Math.round(i * step))]).filter(t => t !== undefined))];
  const stands = /** @type {NonNullable<ReturnType<typeof standOf>>[]} */ ([]); let square = /** @type {Square|null} */ (null), W = 0, H = 0; const finder = newAthleteCrop();
  await picturesAt(blob, film, at, (c) => {
    upright(c, o.turn, up); W = up.width; H = up.height; if (o.square && !square) { const q = W / o.square.w; square = { x: q * o.square.x, y: q * o.square.y, side: q * o.square.side }; }
    for (let i = 0; i < 8 && !square; i++) { const r = o.still.detect(finder.view(up, W, H)); (r.segmentationMasks || []).forEach((/** @type {any} */ m) => m.close && m.close()); if (finder.took((r.landmarks || [])[0], W, H, i)) square = finder.square(); }
    if (!square) return;
    const r = o.still.detect(drawSquare(up, square, cut, STAND_PX)), lm = (r.landmarks || [])[0], raw = (r.segmentationMasks || [])[0];
    try { if (lm && raw) { const s = standOf(lm, o.readMask(raw), square); if (s) stands.push(s); square = squareAround(fromSquare(lm, square, W, H), W, H); } } finally { (r.segmentationMasks || []).forEach((/** @type {any} */ m) => m.close && m.close()); }
  });
  const info = /** @type {Record<string, any>} */ ({ stands: stands.length, of: at.length, by: "frames" }); if (!square || stands.length < STAND_LEAST) return bad("stand", info);
  const floors = stands.map(s => { const f = floorFromSide({ heightCm: o.heightCm, head: s.head, sole: s.sole, pitchUpDeg: o.pitchUpDeg, rollDeg: o.rollDeg, fPx: o.fPx, w: W, h: H }), g = f && onFloor(s.sole, f); return f && g ? { f, z: g.z, s } : null; }).filter(/** @returns {q is NonNullable<typeof q>} */ q => q !== null); if (floors.length < STAND_LEAST) return bad("stand", info);
  const zs = floors.map(q => q.z), nearZ = median(zs), depth = nearZ + FOOT_EDGE * o.heightCm, camH = median(floors.map(q => q.f.camH)), cam = { ...floors[0].f, camH }, depthSd = Math.hypot(DEPTH_SHARE * depth, (Math.max(...zs) - Math.min(...zs)) / 2 / Math.sqrt(zs.length));
  const dirOf = (/** @type {number} */ x, /** @type {number} */ y) => { const q = ray({ x, y }, cam); return { a: q.x, b: q.down }; }, wide = (/** @type {number} */ cm) => cm * o.fPx / depth, k = dragOf(o.kg, 20); Object.assign(info, { depthCm: r1(depth), depthSdCm: r1(depthSd), camHeightCm: r1(camH), pxPerM: r1(wide(100)) }); tell(0.15);
  // 2. From the swing to the ground: the moving spots of every picture, and the hands
  const span = o.releaseMs !== null ? [o.releaseMs, o.releaseMs] : o.swingMs; if (!span) return bad("guide", info); const from = span[0] - BEFORE_MS, to = span[1] + AFTER_MS, handsTo = span[1] + 500, ring = /** @type {Array<{t: number, pic: {data: Uint8ClampedArray, w: number, h: number}}>} */ ([]), frames = /** @type {Array<{t: number, spots: Spot[]}>} */ ([]), hands = /** @type {Array<{t: number, at: Array<{a: number, b: number}>, apart: number|null, heelX: number, near: number}>} */ ([]), n = times.filter(t => t >= from && t <= to).length, sq = square; let done = 0, poseT = -1;
  const look = { least: wide(BALL_CM[0]), most: wide(BALL_CM[1]) }, spotOf = (/** @type {{x: number, y: number, size: number}} */ p, /** @type {number} */ t) => ({ t: t / 1000, ...dirOf(p.x, p.y), row: p.y / H - 0.5, size: p.size / o.fPx });
  const grab = () => { const d = /** @type {CanvasRenderingContext2D} */ (up.getContext("2d")).getImageData(0, 0, W, H); return { data: d.data, w: W, h: H }; };
  const tall = o.heightCm * o.fPx / depth, reach = { ...sq, y: sq.y - 0.15 * tall };      // the arms and the ball over the head stay in it
  const inside = times.filter(t => t >= from && t <= to);
  await picturesAt(blob, film, inside, async (c, t) => {
    upright(c, o.turn, up); ring.push({ t, pic: grab() }); if (ring.length > 2 * LAG + 1) ring.shift();
    if (ring.length === 2 * LAG + 1) frames.push({ t: ring[LAG].t / 1000, spots: movingSpots(ring[LAG].pic, ring[0].pic, ring[2 * LAG].pic, look).map(p => spotOf(p, ring[LAG].t)) });
    if (t <= handsTo) {
      poseT = Math.max(poseT + 1, Math.round(t)); const lm = (o.pose.detectForVideo(drawSquare(up, reach, cut), poseT).landmarks || [])[0];
      if (lm) { const p = fromSquare(lm, reach, W, H), L = dirOf(p[15].x * W, p[15].y * H), R = dirOf(p[16].x * W, p[16].y * H), heels = [29, 30].map(i => dirOf(p[i].x * W, p[i].y * H).a * depth); hands.push({ t: t / 1000, at: [L, R], apart: Math.min(p[15].visibility ?? 0, p[16].visibility ?? 0) >= WRIST_SURE ? Math.hypot(L.a - R.a, L.b - R.b) * depth : null, heelX: (heels[0] + heels[1]) / 2, near: dirOf(p[0].x * W, p[0].y * H).b * depth }); }
    }
    done++; tell(0.15 + 0.7 * done / Math.max(1, n)); if (done % 4 === 0) await rest();
  });
  const all = findFlight(frames, { depth, fPx: o.fPx, k }); Object.assign(info, { looked: frames.length, spots: frames.reduce((s, f) => s + f.spots.length, 0), hands: hands.length, inAir: all ? all.length : 0 }); if (!all) return bad("flight", info);
  const air = all.slice(0, -1), last = air[air.length - 1], size = median(air.map(p => (p.size || 0) * depth)), kAir = dragOf(o.kg, Math.min(BALL_CM[1], Math.max(BALL_CM[0], size))), fit = fitFlight(air, { depth, depthSd, fPx: o.fPx, k: kAir }), free = fitFlight(air, { depth, depthSd: 0.4 * depth, fPx: o.fPx, k: kAir }); if (!fit || !free) return bad("flight", info);
  const path = fit.path, dir = Math.sign(path.vx) || 1;
  // 3. The touch: the ball against a picture from before it came
  const toPx = (/** @type {{x: number, d: number, z: number}} */ q) => pictureOf(q, cam), T = (/** @type {number} */ s) => 1000 * (last.t + s), base = times.filter(t => t <= T(-REST_BEFORE_S)).pop(), after = /** @type {Spot[]} */ ([]); let before = /** @type {any} */ (null);
  const guess = placeAt(path, last.t + 0.03), g = toPx({ ...guess, d: Math.min(guess.d, camH) }), around = wide(REST_AROUND_CM), box = { x0: g.x - around, x1: g.x + around, y0: g.y - around, y1: g.y + 0.6 * around }, tail = times.filter(t => t > T(0.001) && t <= T(REST_AFTER_S));
  if (base !== undefined) await picturesAt(blob, film, [base, ...tail], (c, t) => {
    upright(c, o.turn, up); const pic = grab(); if (Math.abs(t - base) < 1) { before = pic; return; } if (!before) return;
    const prev = after[after.length - 1] || last, s = t / 1000 - prev.t, most = (Math.abs(path.vx) * s * 1.4 + 15) / depth; let hit = null, d0 = Infinity; for (const p of movingSpots(pic, before, null, { ...look, box }).map(q => spotOf(q, t))) { const on = (p.a - prev.a) * dir, d = Math.hypot(p.a - prev.a, p.b - prev.b); if (on > -10 / depth && on < most && d < d0) { d0 = d; hit = p; } } if (hit) after.push(hit);
  });
  const px = dirPx(last, cam); if (!after.length && (px.x < EDGE * W || px.x > (1 - EDGE) * W)) return bad("left", info);
  // the first of them may lie before or after the touch: it is on the path, or it is not
  while (after.length && placeAt(path, after[0].t).d < camH - size / 2 - 5 && Math.abs(placeAt(path, after[0].t).d - after[0].b * depth) < 0.25 * size) after.shift();
  const land = touchDown(path, last, after, camH - size / 2); if (!land) return bad("landing", { ...info, after: after.length });
  // 4. The two starts: the heels, and where the ball left the hands
  const heelXs = floors.map(({ s }) => { const xs = s.heels.map((h, i) => ray(h, cam).x * (nearZ + (i ? FOOT_EDGE + FOOT_MID : FOOT_EDGE - FOOT_MID) * o.heightCm)); return dir > 0 ? Math.max(...xs) : Math.min(...xs); }), heelX = median(heelXs), rel = releaseOf(path, hands, depth, air[0].t);
  const to2 = (/** @type {{x: number, z: number}} */ p, /** @type {number} */ x, /** @type {number} */ z) => Math.hypot(p.x - x, p.z - z), cm = to2(land, heelX, depth), sd = spreadOf(p => placeAt(p, land.t).x, path, fit.cov), relCm = rel ? to2(land, rel.x, rel.z) : null;
  const atRel = rel ? hands.reduce((p, q) => (Math.abs(q.t - rel.t) < Math.abs(p.t - rel.t) ? q : p)) : null, still = hands.filter(q => q.t * 1000 < from + 300), heel0 = still.length ? median(still.map(q => q.heelX)) : null;
  const read = { cm, sdCm: sd, releaseCm: relCm, gravityShare: free.path.z0 / depth - 1, errPx: fit.errPx, ballCm: size, air: air.length, by: land.by, floorOffCm: land.floorOffCm, camHeightCm: camH, facesThrow: median(stands.map(s => s.faces)) === dir, heelsByEdge: stands.filter(s => s.byEdge).length >= STAND_LEAST, heelSpreadCm: Math.max(...heelXs) - Math.min(...heelXs),
    handsApartCm: atRel ? atRel.apart : null, overHeadCm: rel && atRel ? atRel.near - rel.d : null, stepCm: atRel && heel0 !== null ? (atRel.heelX - heel0) * dir : null };
  // 5. The picture of the landing
  const shotAt = times.reduce((a, b) => (Math.abs(b - 1000 * land.t) < Math.abs(a - 1000 * land.t) ? b : a)), start = rel ? rel.t : air[0].t, pic = await (async () => { let q = /** @type {ImageData|null} */ (null); await picturesAt(blob, film, [shotAt], c => { upright(c, o.turn, up); q = /** @type {CanvasRenderingContext2D} */ (up.getContext("2d")).getImageData(0, 0, W, H); }); return /** @type {ImageData|null} */ (q); })(); tell(1);
  const row = (/** @type {number} */ x, /** @type {number} */ z, /** @type {number} */ d) => ({ x, z, d }), draw = { cam, heel: row(heelX, depth, camH), land: row(land.x, land.z, land.d + size / 2), release: rel ? row(rel.x, rel.z, rel.d) : null, arc: Array.from({ length: 41 }, (_, i) => placeAt(path, start + (land.t - start) * i / 40)) };
  const inFlight = inside.filter(t => t >= 1000 * air[0].t && t <= 1000 * last.t), winFps = inFlight.length > 1 ? r1(1000 * (inFlight.length - 1) / (inFlight[inFlight.length - 1] - inFlight[0])) : null;
  return { ok: /** @type {const} */ (true), read, draw, pic, note: { ...info, cm: r1(cm), sdCm: r1(sd), releaseCm: relCm === null ? null : r1(relCm), gravityShare: Math.round(1000 * read.gravityShare) / 1000, errPx: Math.round(100 * fit.errPx) / 100, ballCm: r1(size), by: land.by, after: after.length, floorOffCm: r1(land.floorOffCm), sideCm: r1(land.z - depth), landMs: Math.round(1000 * land.t), releaseMs: rel ? Math.round(1000 * rel.t) : null, speedMs: r1(Math.hypot(path.vx, path.vd) / 100), readoutMs: r1(1000 * path.read), leanCmS2: r1(path.lean),
    heelSpreadCm: r1(read.heelSpreadCm), heelsByEdge: read.heelsByEdge, facesThrow: read.facesThrow, handsApartCm: read.handsApartCm === null ? null : r1(read.handsApartCm), overHeadCm: read.overHeadCm === null ? null : r1(read.overHeadCm), stepCm: read.stepCm === null ? null : r1(read.stepCm), winFps } };
}

/** A place in the world in the picture (px): ray() the other way round. @param {{x: number, d: number, z: number}} q @param {Cam} f */
export function pictureOf(q, f) {
  const cp = Math.cos(f.pitch), sp = Math.sin(f.pitch), ahead = q.z * cp - q.d * sp, down = q.d * cp + q.z * sp, x = f.fPx * q.x / ahead, y = f.fPx * down / ahead, c = Math.cos(f.roll), s = Math.sin(f.roll); return { x: x * c + y * s + f.w / 2, y: -x * s + y * c + f.h / 2 };
}
const dirPx = (/** @type {{a: number, b: number}} */ p, /** @type {Cam} */ f) => pictureOf({ x: p.a, d: p.b, z: 1 }, f);
