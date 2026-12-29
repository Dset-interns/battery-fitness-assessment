// The broad jump, after the recording: a few sharp pictures are read (src/tests/shared/sidePicture.js): standing
// straight
// for the size, the feet just before the take-off for line 1, the feet just after the landing for line 2. The pose
// model finds the still moments and says where to look; the edges of the feet come from the picture. The pictures
// stay on the phone.
import { openFrames } from "../../camera/mp4Frames.js";
import { picturesAt } from "../../camera/readPictures.js";
import { median } from "../../shared/numeric.js";
import { maskTopInBand } from "../../vision/heightVertex.js";
import { upright } from "../../vision/upright.js";
import { athleteAt, feetOf, floorFromSide, floorToPicture, jumpOnFloor, tallOnFloor } from "../shared/sidePicture.js";
import { back, matchPictures, toB } from "../shared/matchPictures.js";
import { HAND_LOW, HIPS_LOW, lookTimes, stillMoments } from "./moments.js";

/** @typedef {import("../../vision/upright.js").Look} Look */

export const LOW_PICTURES = 3;

/** So many pictures of each kind; at least so many pairs must give a number. Own design. */
export const PICTURES = 5;
export const PAIRS_MIN = 4;
export const SIZE_PICTURES = 3;

/** The pictures are spread over so many looks next to the jump. Own design. */
export const PICK_FROM = 8;

/**
 * This share of the pairs at each end is left out when it is asked how well the pictures agree: one picture
 * with a wrong edge must not spoil the others. Own design.
 */
export const PAIRS_OUT = 0.25;

/**
 * Without the guide's word the jump is the longest way of the feet within this time (ms); it starts at the
 * first share of the way and has landed at the second. Own design.
 */
export const MOVE_MS = 900;
export const MOVE_FROM = 0.15;
export const MOVE_TO = 0.9;

/** The stand is looked at this long before and after the guide called it done (ms). Own design. */
export const STAND_BEFORE_MS = 600;
export const STAND_AFTER_MS = 200;

const pick = (/** @type {Look[]} */ v, /** @type {boolean} */ end) => {
  const n = v.length;
  const k = Math.min(n, PICK_FROM);
  const part = end ? v.slice(n - k) : v.slice(0, k);
  const step = Math.max(1, (k - 1) / (PICTURES - 1));
  return [...new Set(Array.from({ length: PICTURES }, (_, i) => part[Math.min(k - 1, Math.round(i * step))].t))];
};

/**
 * @param {Blob} blob
 * @param {{pose: any, still: any, readMask: (m: any) => any, turn: number, standMs: number, airMs: number,
 *   landedMs: number, heightCm: number, pitchUpDeg: number, rollDeg: number, fPx: number, onProgress?: (p:
 *   number) => void, onFallback?: (m: string) => void}} o pose: the model for a film; still: for single pictures,
 *   with outline; standMs: when the still stand was done, airMs, landedMs: as the guide saw them (ms in the
 *   recording)
 */
export async function readBroad(blob, o) {
  const bad = (/** @type {string} */ why, /** @type {Record<string, unknown>} */ note = {}) => ({
    ok: /** @type {const} */ (false),
    why,
    note,
  });
  let film = null;
  try {
    film = await openFrames(blob);
    if (!film && o.onFallback) o.onFallback("not readable frame by frame");
  } catch (e) {
    if (o.onFallback) o.onFallback(String(e));
  }
  const near = (/** @type {number[]} */ ts) => {
    const F = film;
    return F ? [...new Set(ts.map(t => F.times.reduce((a, b) => (Math.abs(b - t) < Math.abs(a - t) ? b : a))))] : ts;
  };
  const grid = near(lookTimes(o));
  const up = document.createElement("canvas");
  const looks = /** @type {Look[]} */ ([]);
  let ts = -1;
  let done = 0;
  let full = 0;
  await picturesAt(blob, film, grid, async (c, t) => {
    upright(c, o.turn, up);
    ts = Math.max(ts + 1, Math.round(t));
    const lm = (o.pose.detectForVideo(up, ts).landmarks || [])[0];
    done++;
    if (o.onProgress) o.onProgress((0.6 * done) / grid.length);
    if (done % 4 === 0) await new Promise(r => setTimeout(r, 0));
    if (!lm) return;
    const X = [27, 28, 29, 30, 31, 32].map(i => lm[i].x * up.width);
    const ahead = Math.sign(X[4] + X[5] - X[2] - X[3]) || 1;
    const heel = ahead > 0 ? Math.min(X[2], X[3]) : Math.max(X[2], X[3]);
    const low = Math.max(lm[29].y, lm[30].y, lm[31].y, lm[32].y) * up.height;
    const over = (/** @type {number} */ i) => low - lm[i].y * up.height;
    const hand = [15, 16].some(
      i => (lm[i].visibility ?? 0) >= 0.5 && over(i) < HAND_LOW * full && ahead * (heel - lm[i].x * up.width) > 0,
    );
    full = Math.max(full, low - lm[0].y * up.height);
    looks.push({
      t,
      tall: low - lm[0].y * up.height,
      x: X.reduce((a, b) => a + b, 0) / 6,
      low: hand || (over(23) + over(24)) / 2 < HIPS_LOW * full,
    });
  });
  const S = stillMoments(looks);
  const counts = { looks: looks.length, of: grid.length, by: film ? "frames" : "player" };
  if (!S) return bad("still", counts);
  // The size needs the athlete straight: the pictures at the end of the guide's stand, as far as the feet are
  // still where they left from
  const straight = looks.filter(l => l.t <= o.standMs + STAND_AFTER_MS && l.t >= o.standMs - STAND_BEFORE_MS);
  const tallest = [...(straight.length >= SIZE_PICTURES ? straight : S.before)]
    .sort((a, b) => b.tall - a.tall)
    .slice(0, SIZE_PICTURES)
    .map(l => l.t);
  const T = { size: tallest, feet: pick(S.before, true), land: pick(S.after, false) };
  const all = [...new Set([...T.size, ...T.feet, ...T.land])];
  const shots = /** @type {Map<number, any>} */ (new Map());
  await picturesAt(blob, film, all, (c, t) => {
    upright(c, o.turn, up);
    const W = up.width;
    const H = up.height;
    const r = o.still.detect(up);
    const lm = (r.landmarks || [])[0];
    const raw = (r.segmentationMasks || [])[0];
    try {
      if (!lm || !raw) return;
      const P = (/** @type {number} */ i) => ({ x: lm[i].x * W, y: lm[i].y * H });
      const low = Math.max(P(29).y, P(30).y, P(31).y, P(32).y);
      const tall = low - P(0).y;
      const m = o.readMask(raw);
      const top = maskTopInBand(m, W, H, (P(7).x + P(8).x) / 2, 0.05 * tall, P(0).y - 0.25 * tall, P(0).y);
      const xs = lm.map((/** @type {any} */ p) => p.x * W);
      shots.set(t, {
        t,
        pic: /** @type {CanvasRenderingContext2D} */ (up.getContext("2d")).getImageData(0, 0, W, H),
        head: top === null ? null : { x: (P(7).x + P(8).x) / 2, y: top },
        tall,
        points: [P(29), P(30), P(31), P(32)],
        shins: [25, 26]
          .map(i => ({ x: P(i).x + 0.7 * (P(i + 2).x - P(i).x), y: P(i).y + 0.7 * (P(i + 2).y - P(i).y) }))
          .concat([P(27), P(28)]),
        box: {
          x0: Math.min(...xs) - 0.12 * tall,
          x1: Math.max(...xs) + 0.12 * tall,
          y0: P(0).y - 0.2 * tall,
          y1: low + 0.08 * tall,
        },
      });
    } finally {
      (r.segmentationMasks || []).forEach((/** @type {any} */ q) => q.close && q.close());
    }
    if (o.onProgress) o.onProgress(0.6 + (0.25 * shots.size) / all.length);
  });
  const of = (/** @type {number[]} */ v) => v.map(t => shots.get(t)).filter(Boolean);
  const feet = of(T.feet);
  const land = of(T.land);
  const size = of(T.size);
  if (!feet.length || !land.length || !size.length) return bad("feet", counts);
  // Everything is brought into the px of one picture, the last one before the take-off
  const base = feet[feet.length - 1];
  const W = base.pic.width;
  const H = base.pic.height;
  const pic = (/** @type {any} */ s) => ({ data: s.pic.data, w: W, h: H });
  const hand = { x0: 0, x1: 0, y0: 0, y1: 0 };
  const moves = /** @type {Map<any, any>} */ (new Map([[base, { c: 1, s: 0, x: 0, y: 0, n: 999, share: 1 }]]));
  for (const s of [...feet, ...land, ...size])
    if (!moves.has(s)) moves.set(s, matchPictures(pic(base), pic(s), [base.box, s.box, hand])); // base to s
  const edgesOf = (/** @type {any} */ s, /** @type {any} */ empty) => {
    const ms = moves.get(s);
    const me = moves.get(empty);
    if (!ms || !me) return null;
    const inv = back(ms);
    const over = {
      c: me.c * inv.c - me.s * inv.s,
      s: me.s * inv.c + me.c * inv.s,
      ...toB({ x: inv.x, y: inv.y }, me),
      n: 0,
      share: 0,
    };
    const is = athleteAt(pic(s), pic(empty), over);
    const e = feetOf(is, s.points, s.shins, s.tall);
    if (!e) return null;
    const to = (/** @type {{x: number, y: number}} */ p) => toB(p, inv);
    return {
      sole: to(e.sole),
      near: { heel: e.near.heel && to(e.near.heel), toe: e.near.toe && to(e.near.toe) },
      heels: e.heels.map(to),
      toes: e.toes.map(to),
    };
  };
  const start = feet.map(s => ({ s, e: edgesOf(s, land[land.length - 1]) }));
  const end = land.map(s => ({ s, e: edgesOf(s, base) }));
  const sizes = size.map(s => ({ s, e: edgesOf(s, land[land.length - 1]) }));
  const floors = sizes
    .map(({ s, e }) => {
      if (!e || !s.head) return null;
      const inv = back(moves.get(s));
      return floorFromSide({
        heightCm: o.heightCm,
        head: toB(s.head, inv),
        sole: e.sole,
        pitchUpDeg: o.pitchUpDeg,
        rollDeg: o.rollDeg,
        fPx: o.fPx,
        w: W,
        h: H,
      });
    })
    .filter(/** @returns {f is NonNullable<ReturnType<typeof floorFromSide>>} */ f => f !== null);
  const lost = [...moves.values()].filter(m => !m).length;
  const info = {
    ...counts,
    times: T,
    pictures: [feet.length, land.length, size.length],
    edges: [
      start.map(q => (q.e ? q.e.heels.length + q.e.toes.length : 0)),
      end.map(q => (q.e ? q.e.heels.length + q.e.toes.length : 0)),
      sizes.map(q => (q.e ? q.e.heels.length + q.e.toes.length : 0)),
    ],
    lost,
  };
  if (!floors.length) return bad(lost ? "moved" : "size", info);
  const camH = median(floors.map(f => f.camH));
  const floor = { ...floors[0], camH };
  const pairs = [];
  for (const a of start)
    for (const b of end)
      if (a.e && b.e) {
        const j = jumpOnFloor(a.e, b.e, floor, o.heightCm);
        if (j) pairs.push({ ...j, a, b });
      }
  if (pairs.length < Math.min(PAIRS_MIN, feet.length * land.length)) return bad(lost ? "moved" : "feet", info);
  const cm = median(pairs.map(p => p.cm));
  const mid = pairs.reduce((p, q) => (Math.abs(q.cm - cm) < Math.abs(p.cm - cm) ? q : p));
  const last = /** @type {any} */ (mid.b).s;
  const m = moves.get(last);
  const talls = end
    .map(({ s, e }) => {
      if (!e || !s.head) return null;
      const inv = back(moves.get(s));
      return tallOnFloor(toB(s.head, inv), e.sole, floor, o.heightCm);
    })
    .filter(/** @returns {v is number} */ v => v !== null);
  const r1 = (/** @type {number} */ v) => Math.round(v * 10) / 10;
  // The second opinion on each line: the model's own toe and heel points, which know nothing of the edges. How far
  // (cm) the line lies outside the outermost point, along the jump
  const gapOf = (
    /** @type {any} */ s,
    /** @type {{x: number, y: number}} */ line,
    /** @type {number[]} */ ids,
    /** @type {number} */ out,
  ) => {
    const inv = back(moves.get(s));
    const px = floorToPicture(line, floor);
    const to = floorToPicture({ x: line.x + 10 * mid.along.x, y: line.y + 10 * mid.along.y }, floor);
    const way = Math.sign(to.x - px.x) || 1;
    const xs = ids.map(i => way * toB(s.points[i], inv).x);
    return (out * (way * px.x - out * Math.max(...xs.map(x => out * x))) * 10) / Math.abs(to.x - px.x);
  };
  const toeGap = median(start.filter(q => q.e).map(q => gapOf(q.s, mid.line1, [2, 3], 1)));
  const heelGap = median(end.filter(q => q.e).map(q => gapOf(q.s, mid.line2, [0, 1], -1)));
  const mean = (/** @type {Array<number|null>} */ v) => {
    const n = v.filter(/** @returns {x is number} */ x => x !== null);
    return n.length ? r1(median(n)) : null;
  };
  const footFrom = mean(pairs.map(p => p.footFrom));
  const footTo = mean(pairs.map(p => p.footTo));
  const sorted = pairs.map(p => p.cm).sort((p, q) => p - q);
  const cut = Math.floor(PAIRS_OUT * sorted.length);
  const spreadCm = sorted[sorted.length - 1 - cut] - sorted[cut];
  const centre = toB({ x: W / 2, y: H / 2 }, m);
  const movedPx = Math.hypot(centre.x - W / 2, centre.y - H / 2);
  const turnedDeg = (Math.atan2(m.s, m.c) * 180) / Math.PI;
  const fell = looks.filter(l => l.t >= S.after[0].t && l.low).length >= LOW_PICTURES;
  if (o.onProgress) o.onProgress(1);
  return {
    ok: /** @type {const} */ (true),
    cm,
    floor,
    mid,
    pictures: { land: last.pic, move: m },
    read: {
      cm,
      spreadCm,
      footFromCm: footFrom,
      footToCm: footTo,
      toeGapCm: toeGap,
      heelGapCm: heelGap,
      camHeightCm: camH,
      tallLandCm: talls.length ? Math.max(...talls) : null,
      movedShare: movedPx / W,
      turnedDeg,
      fell,
    },
    note: {
      ...info,
      cm: r1(cm),
      spreadCm: r1(spreadCm),
      pairs: pairs.length,
      footFromCm: footFrom,
      footToCm: footTo,
      toeGapCm: r1(toeGap),
      heelGapCm: r1(heelGap),
      fell,
      nearerCm: r1(median(pairs.map(p => p.nearerCm))),
      camHeightCm: r1(camH),
      distCm: r1(mid.line1.y),
      tallLandCm: talls.length ? r1(Math.max(...talls)) : null,
      movedPx: r1(movedPx),
      turnedDeg: r1(turnedDeg),
      matched: m.n,
    },
  };
}
