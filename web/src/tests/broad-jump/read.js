// The broad jump, after the recording: a few sharp pictures are read (src/tests/shared/sidePicture.js): standing
// straight
// for the size, the feet just before the take-off for line 1, the feet just after the landing for line 2. The pose
// model
// finds the still moments and says where to look (look.js); the edges of the feet come from the pictures (shots.js,
// align.js). The pictures stay on the phone.
import { openFrames } from "../../camera/mp4Frames.js";
import { median } from "../../shared/numeric.js";
import { floorFromSide, floorToPicture, jumpOnFloor, tallOnFloor } from "../shared/sidePicture.js";
import { toB } from "../shared/matchPictures.js";
import { alignShots } from "./align.js";
import { lookAlong } from "./look.js";
import { stillMoments } from "./moments.js";
import { shotTimes, takeShots } from "./shots.js";

/** @typedef {import("../../vision/upright.js").Look} Look */
/** @typedef {import("./align.js").Aligned} Aligned */
/** @typedef {import("./align.js").Edged} Edged */
/** @typedef {import("./shots.js").Shot} Shot */
/** @typedef {import("../sit-reach/handAndHeels.js").Floor} Floor */
/** @typedef {import("../shared/sidePicture.js").Pt} Pt */
/** @typedef {NonNullable<Awaited<ReturnType<typeof openFrames>>>} Film */
/** @typedef {NonNullable<ReturnType<typeof jumpOnFloor>> & {a: Edged, b: Edged}} Pair */
/**
 * @typedef {{pose: any, still: any, readMask: (m: any) => any, turn: number, standMs: number, airMs: number,
 *   landedMs: number, heightCm: number, pitchUpDeg: number, rollDeg: number, fPx: number, onProgress?: (p:
 *   number) => void, onFallback?: (m: string) => void}} BroadOptions pose: the model for a film; still: for single
 *   pictures, with outline; standMs: when the still stand was done, airMs, landedMs: as the guide saw them (ms in the
 *   recording)
 */

/** After the landing the athlete was low (sat or fell back) in at least so many looks. Own design. */
export const LOW_PICTURES = 3;

/** At least so many pairs of pictures must give a number. Own design. */
export const PAIRS_MIN = 4;

/**
 * This share of the pairs at each end is left out when it is asked how well the pictures agree: one picture
 * with a wrong edge must not spoil the others. Own design.
 */
export const PAIRS_OUT = 0.25;

const r1 = (/** @type {number} */ v) => Math.round(v * 10) / 10;

/** @param {string} why @param {Record<string, unknown>} note */
const bad = (why, note) => ({ ok: /** @type {const} */ (false), why, note });

/** @param {Blob} blob @param {BroadOptions} o @returns {Promise<Film|null>} null: the player shows the pictures */
async function openFilm(blob, { onFallback = () => {} }) {
  try {
    const film = await openFrames(blob);
    if (!film) onFallback("not readable frame by frame");
    return film;
  } catch (e) {
    onFallback(String(e));
    return null;
  }
}

/**
 * The floor, from the athlete's known height in the pictures of the stand.
 * @param {Edged[]} sizes
 * @param {Aligned} al
 * @param {BroadOptions} o
 */
function floorOf(sizes, al, { heightCm, pitchUpDeg, rollDeg, fPx }) {
  const floors = /** @type {Floor[]} */ ([]);
  for (const { s, e } of sizes) {
    if (!e || !s.head) continue;
    const head = al.toBase(s, s.head);
    const f = floorFromSide({ heightCm, head, sole: e.sole, pitchUpDeg, rollDeg, fPx, w: al.W, h: al.H });
    if (f) floors.push(f);
  }
  return floors.length ? { ...floors[0], camH: median(floors.map(f => f.camH)) } : null;
}

/**
 * Every picture before the jump with every picture after it.
 * @param {Edged[]} start
 * @param {Edged[]} end
 * @param {Floor} floor
 * @param {number} heightCm
 */
function pairsOf(start, end, floor, heightCm) {
  const pairs = /** @type {Pair[]} */ ([]);
  for (const a of start)
    for (const b of end) {
      const j = a.e && b.e && jumpOnFloor(a.e, b.e, floor, heightCm);
      if (j) pairs.push({ ...j, a, b });
    }
  return pairs;
}

/**
 * How tall the athlete is after the landing (cm), or null.
 * @param {Edged[]} end
 * @param {Aligned} al
 * @param {Floor} floor
 * @param {number} heightCm
 */
function tallAfter(end, al, floor, heightCm) {
  const talls = /** @type {number[]} */ ([]);
  for (const { s, e } of end) {
    const v = e && s.head ? tallOnFloor(al.toBase(s, s.head), e.sole, floor, heightCm) : null;
    if (v !== null) talls.push(v);
  }
  return talls.length ? Math.max(...talls) : null;
}

/**
 * The second opinion on each line: the model's own toe and heel points, which know nothing of the edges. How far (cm)
 * the
 * line lies outside the outermost point, along the jump.
 * @param {Edged[]} list @param {Pt} line on the floor @param {number[]} ids which points @param {1|-1} out 1: ahead
 * @param {{al: Aligned, floor: Floor, along: Pt}} o
 */
function gapTo(list, line, ids, out, { al, floor, along }) {
  const px = floorToPicture(line, floor);
  const to = floorToPicture({ x: line.x + 10 * along.x, y: line.y + 10 * along.y }, floor);
  const way = Math.sign(to.x - px.x) || 1;
  const gap = (/** @type {Shot} */ s) => {
    const xs = ids.map(i => way * al.toBase(s, s.points[i]).x);
    return (out * (way * px.x - out * Math.max(...xs.map(x => out * x))) * 10) / Math.abs(to.x - px.x);
  };
  return median(list.filter(q => q.e).map(q => gap(q.s)));
}

/** @param {Array<number|null>} v @returns {number|null} */
function middle(v) {
  const n = v.filter(/** @returns {x is number} */ x => x !== null);
  return n.length ? r1(median(n)) : null;
}

/** How far the pairs lie apart, without those at each end. @param {Pair[]} pairs */
function spreadOf(pairs) {
  const sorted = pairs.map(p => p.cm).sort((p, q) => p - q);
  const cut = Math.floor(PAIRS_OUT * sorted.length);
  return sorted[sorted.length - 1 - cut] - sorted[cut];
}

/** How the phone moved until this picture. @param {Aligned} al @param {Shot} last */
function movedUntil(al, last) {
  const m = /** @type {import("../shared/sidePicture.js").Match} */ (al.moveOf(last));
  const centre = toB({ x: al.W / 2, y: al.H / 2 }, m);
  const px = Math.hypot(centre.x - al.W / 2, centre.y - al.H / 2);
  return { move: m, px, turnedDeg: (Math.atan2(m.s, m.c) * 180) / Math.PI };
}

/**
 * The numbers of the jump, from the pairs.
 * @param {{pairs: Pair[], start: Edged[], end: Edged[], al: Aligned, floor: Floor, fell: boolean, heightCm: number,
 *   info: Record<string, unknown>}} o
 */
function result({ pairs, start, end, al, floor, fell, heightCm, info }) {
  const cm = median(pairs.map(p => p.cm));
  const mid = pairs.reduce((p, q) => (Math.abs(q.cm - cm) < Math.abs(p.cm - cm) ? q : p));
  const last = mid.b.s;
  const moved = movedUntil(al, last);
  const lines = { al, floor, along: mid.along };
  const read = {
    cm,
    spreadCm: spreadOf(pairs),
    footFromCm: middle(pairs.map(p => p.footFrom)),
    footToCm: middle(pairs.map(p => p.footTo)),
    toeGapCm: gapTo(start, mid.line1, [2, 3], 1, lines),
    heelGapCm: gapTo(end, mid.line2, [0, 1], -1, lines),
    camHeightCm: floor.camH,
    tallLandCm: tallAfter(end, al, floor, heightCm),
    movedShare: moved.px / al.W,
    turnedDeg: moved.turnedDeg,
    fell,
  };
  const note = {
    ...info,
    cm: r1(cm),
    spreadCm: r1(read.spreadCm),
    pairs: pairs.length,
    footFromCm: read.footFromCm,
    footToCm: read.footToCm,
    toeGapCm: r1(read.toeGapCm),
    heelGapCm: r1(read.heelGapCm),
    fell,
    nearerCm: r1(median(pairs.map(p => p.nearerCm))),
    camHeightCm: r1(floor.camH),
    distCm: r1(mid.line1.y),
    tallLandCm: read.tallLandCm === null ? null : r1(read.tallLandCm),
    movedPx: r1(moved.px),
    turnedDeg: r1(read.turnedDeg),
    matched: moved.move.n,
  };
  return {
    ok: /** @type {const} */ (true),
    cm,
    floor,
    mid,
    pictures: { land: last.pic, move: moved.move },
    read,
    note,
  };
}

/** So many edges were found in each picture. @param {Edged[]} list */
const edgeCounts = list => list.map(q => (q.e ? q.e.heels.length + q.e.toes.length : 0));

/** @param {Blob} blob @param {BroadOptions} o */
export async function readBroad(blob, o) {
  const film = await openFilm(blob, o);
  const { looks, of } = await lookAlong(blob, film, o);
  const still = stillMoments(looks);
  const counts = { looks: looks.length, of, by: film ? "frames" : "player" };
  if (!still) return bad("still", counts);
  const times = shotTimes(looks, still, o.standMs);
  const { feet, land, size } = await takeShots(blob, film, times, o);
  if (!feet.length || !land.length || !size.length) return bad("feet", counts);

  const base = feet[feet.length - 1];
  const landed = land[land.length - 1];
  const al = alignShots(base, [...feet, ...land, ...size]);
  const start = al.withEdges(feet, landed);
  const end = al.withEdges(land, base);
  const sizes = al.withEdges(size, landed);
  const info = {
    ...counts,
    times,
    pictures: [feet.length, land.length, size.length],
    edges: [edgeCounts(start), edgeCounts(end), edgeCounts(sizes)],
    lost: al.lost,
  };
  const floor = floorOf(sizes, al, o);
  if (!floor) return bad(al.lost ? "moved" : "size", info);
  const pairs = pairsOf(start, end, floor, o.heightCm);
  if (pairs.length < Math.min(PAIRS_MIN, feet.length * land.length)) return bad(al.lost ? "moved" : "feet", info);
  const fell = looks.filter(l => l.t >= still.after[0].t && l.low).length >= LOW_PICTURES;
  const out = result({ pairs, start, end, al, floor, fell, heightCm: o.heightCm, info });
  if (o.onProgress) o.onProgress(1);
  return out;
}
