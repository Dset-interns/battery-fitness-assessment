// The broad jump, after the recording: a few sharp pictures are read (src/tests/shared/sidePicture.js): standing straight
// for the size, the feet just before the take-off for line 1, the feet just after the landing for line 2. The pose
// model finds the still moments and says where to look; the edges of the feet come from the picture. The pictures
// stay on the phone.
import { openFrames } from "../../camera/mp4Frames.js";
import { picturesAt } from "../../camera/readPictures.js";
import { median } from "../../shared/numeric.js";
import { maskTopInBand } from "../../vision/heightVertex.js";
import { upright } from "../../vision/upright.js";
import {
  athleteAt,
  back,
  feetOf,
  floorFromSide,
  floorToPicture,
  jumpOnFloor,
  matchPictures,
  tallOnFloor,
  toB,
} from "../shared/sidePicture.js";
/** @typedef {import("../../vision/upright.js").Look} Look */

/**
 * Which part of the recording is looked at (ms): before the take-off the guide saw, and after the landing it
 * saw; and one picture in so many ms, the feet are found in each. Own design.
 */
export const LOOK_BEFORE_MS = 1600;
export const LOOK_AFTER_MS = 1300;
export const LOOK_EVERY_MS = 60;

/**
 * The feet stand still when they stay within this share of the athlete's height for so long (ms). Own design:
 * 0.012 is about 2 cm.
 */
export const STILL_SHARE = 0.012;
export const STILL_MS = 240;

/**
 * The feet are still again at most so long (ms) after they were still before the jump: longer, and something
 * else happened in between (a step after the landing). Own design; first recording: 0.8 s.
 */
export const STILL_GAP_MS = 1500;

/**
 * After the landing: the hips lower than this over the soles, or a hand this near to the floor behind the
 * heels, as shares of the height: sat or fell back. Own design.
 */
export const HIPS_LOW = 0.12;
export const HAND_LOW = 0.05;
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

/**
 * The still moments of the feet: the last before they leave and the first after they land.
 * @param {Look[]} looks in time order
 * @returns {{before: Look[], after: Look[]}|null}
 */
export function stillMoments(looks) {
  if (looks.length < 8) return null;
  const tall = median(looks.map(l => l.tall));
  const most = STILL_SHARE * tall;
  const runs = /** @type {Look[][]} */ ([]);
  // Every moment is tried as the start of a still time, and still times that touch are one: cut one after the
  // other, the last one before a jump could end too early (28 Dec 2026, attempt 6)
  for (let i = 0, end = -1; i < looks.length; i++) {
    let j = i;
    let lo = looks[i].x;
    let hi = lo;
    while (looks[j].t - looks[i].t < STILL_MS && j + 1 < looks.length) {
      j++;
      lo = Math.min(lo, looks[j].x);
      hi = Math.max(hi, looks[j].x);
    }
    if (looks[j].t - looks[i].t < STILL_MS || hi - lo > most) continue;
    if (i <= end) runs[runs.length - 1].push(...looks.slice(end + 1, j + 1));
    else runs.push(looks.slice(i, j + 1));
    end = Math.max(end, j);
  }
  let at = -1;
  let far = 0;
  for (let i = 1; i < runs.length; i++) {
    const d = Math.abs(
      median(runs[i].slice(0, PICK_FROM).map(l => l.x)) - median(runs[i - 1].slice(-PICK_FROM).map(l => l.x)),
    );
    if (d > far) {
      far = d;
      at = i;
    }
  } // the jump is the longest way between two still moments
  return at < 1 || far < 0.12 * tall || runs[at][0].t - runs[at - 1][runs[at - 1].length - 1].t > STILL_GAP_MS
    ? null
    : { before: runs[at - 1], after: runs[at] };
}

/**
 * When the athlete stood, left the floor and landed: from the guide, or, when the guide missed the jump, from
 * the feet in the live frames. All in one clock.
 * @param {{phases: Array<[string, number]>, stands: number[], frames: Array<{t: number, ankX?: number}>}} a
 * @returns {{stand: number, air: number, landed: number}|null} null: no jump after a still stand
 */
export function broadMoments({ phases, stands, frames }) {
  const last = (/** @type {string} */ p) =>
    phases.filter(q => q[0] === p).reduce((/** @type {number|null} */ m, q) => q[1], null);
  let air = last("air");
  let landed = last("landed");
  if (air !== null && (landed === null || landed < air)) landed = air + 1500;
  if (air === null) {
    const f = /** @type {Array<{t: number, ankX: number}>} */ (frames.filter(q => Number.isFinite(q.ankX)));
    let far = 0;
    let at = -1;
    let to = -1;
    for (let i = 0, j = 0; i < f.length; i++) {
      while (j + 1 < f.length && f[j + 1].t - f[i].t <= MOVE_MS) j++;
      const d = Math.abs(f[j].ankX - f[i].ankX);
      if (d > far) {
        far = d;
        at = i;
        to = j;
      }
    }
    if (at < 0) return null;
    const way = f.slice(at, to + 1);
    const gone = (/** @type {number} */ share) =>
      /** @type {{t: number}} */ (way.find(q => Math.abs(q.ankX - f[at].ankX) >= share * far)).t;
    air = gone(MOVE_FROM);
    landed = gone(MOVE_TO);
  }
  const before = stands.filter(t => t <= /** @type {number} */ (air));
  return before.length ? { stand: Math.max(...before), air, landed: /** @type {number} */ (landed) } : null;
}

/**
 * The times that are looked at: around the stand, and around the jump; not the wait between them.
 * @param {{standMs: number, airMs: number, landedMs: number}} o
 */
export function lookTimes({ standMs, airMs, landedMs }) {
  const out = [];
  const a = [Math.max(0, standMs - STAND_BEFORE_MS), standMs + STAND_AFTER_MS];
  const b = [Math.max(0, airMs - LOOK_BEFORE_MS), landedMs + LOOK_AFTER_MS];
  for (let t = Math.min(a[0], b[0]); t < b[1]; t += LOOK_EVERY_MS)
    if ((t >= a[0] && t <= a[1]) || t >= b[0]) out.push(t);
  return out;
}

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
