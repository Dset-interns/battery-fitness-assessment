// The 30 m run and the shuttle timed from the saved clip, read again after the recording (src/ui/timedClipReader.js reads it). The live pass misses frames on a
// slow phone: with the page held 330 ms a frame a run of 4.45 s was saved as 4.99 s (browser test camera-sprint-slow, 1 run, 25 Dec 2026). The clip has the
// frames the live pass missed, so the phone's speed no longer matters. When the clip gives no time, or its clock does not agree with the camera's, the live
// result stands, amber, and says why.
//
// No DOM here: the reader and the scorer are handed in.
import { median } from "../../core/numeric.js";
import { reason, withReasons } from "../../core/reasons.js";
import { sprintAnalyze, shuttleAnalyze } from "../../measure/motionTiming.js";
import { POSE_WINDOW_MS, POSE_MAX_GAP_MS } from "../../measure/sprintFinish.js";
import { longestStallMs } from "../../core/frozenPicture.js";
import { DURATION_TOLERANCE_FLOOR_MS, DURATION_TOLERANCE_SHARE } from "../../integrity/continuity.js";

/** While recording, one live picture is kept every this many ms (only pictures with movement), to check the clip's clock against the camera's. TUNABLES.md. */
export const ANCHOR_EVERY_MS = 400;
/** At most this many live pictures are kept (about 37 KB each, in memory only, for the length of the attempt). TUNABLES.md. */
export const ANCHOR_MAX = 90;
/** A live picture is kept when at least this many cells of it moved: the number the start of a run needs too (sprPrelude in src/measure/motionTiming.js). */
export const ANCHOR_MIN_MOVED = 6;
/** Two cells of the small grey pictures differ when their brightness is further apart than this: the same as sprMotion's limit. */
export const ANCHOR_CELL_DIFF = 22;
/** A live picture is looked for this far to each side of where the other pictures say it is. TUNABLES.md. */
export const ANCHOR_SEARCH_MS = 500;
/** Every picture further than this from the match (three frames) must differ in at least ANCHOR_MIN_CELLS more cells, or the match says nothing about time. TUNABLES.md. */
export const ANCHOR_SIDE_MS = 100;
export const ANCHOR_MIN_CELLS = 4;
/** Between the first and the last third of the matched pictures the clip's clock may move this much against the camera's: three frames, one for each match and one spare. TUNABLES.md. */
export const CLIP_CLOCK_MAX_DRIFT_MS = 100;
/** With a longer gap than this inside the run (one and a half frames at 30 fps) the missing frames are fetched from the clip one by one. TUNABLES.md. */
export const CLIP_FILL_GAP_MS = 50;
/** They are fetched from this long before the start to this long after the finish that the first reading gave. TUNABLES.md. */
export const CLIP_FILL_AROUND_MS = 1000;

/** Of the places in the clip where one live picture fits equally well, at most this many are tried (a shuttle has four). TUNABLES.md. */
const OFFSET_TRIES = 8;
/** The first guess of the offset comes from about this many of the live pictures; all of them judge it. TUNABLES.md. */
const OFFSET_PICTURES = 12;

/** @typedef {import("../../core/types.js").MotionFrame} MotionFrame */
/** @typedef {{t: number, g: Uint8Array, w: number, h: number}} Anchor  a small grey picture the live pass saw, with its time on the camera's clock */

/** Keeps the live pictures of one recording. */
export function anchorKeeper() {
  /** @type {Anchor[]} */ const list = [];
  return {
    list,
    /** @param {{g: Uint8Array, w: number, h: number}} pic @param {number} t @param {number} moved */
    add(pic, t, moved) {
      if (moved < ANCHOR_MIN_MOVED || list.length >= ANCHOR_MAX || (list.length && t - list[list.length - 1].t < ANCHOR_EVERY_MS)) return;
      list.push({ t, g: pic.g, w: pic.w, h: pic.h });
    },
  };
}

/** How many cells of two grey pictures differ, looking at every second cell of every second row. @param {{g: Uint8Array, w: number, h: number}} a @param {{g: Uint8Array, w: number, h: number}} b */
export function cellsApart(a, b) {
  if (a.w !== b.w || a.h !== b.h) return Infinity;
  let n = 0;
  for (let y = 0; y < a.h; y += 2) for (let i = y * a.w, e = i + a.w; i < e; i += 2) { const d = a.g[i] - b.g[i]; if (d > ANCHOR_CELL_DIFF || d < -ANCHOR_CELL_DIFF) n++; }
  return n;
}

/**
 * Does the clip's clock run like the camera's? Each live picture is found again in the clip; camera time minus clip time must be the same at the start and at the end.
 * @param {ReadonlyArray<number>} clipT  the clip's frame times, ms
 * @param {ReadonlyArray<{t: number, apart: ReadonlyArray<number>}>} anchors  per live picture its time and how far each clip frame is from it (cellsApart)
 * @returns {{ok: boolean|null, driftMs: number|null, matched: number}}  ok null: too few pictures could be matched to say
 */
export function clipClock(clipT, anchors) {
  const none = { ok: null, driftMs: null, matched: 0 };
  if (!clipT.length || !anchors.length) return none;
  /** @param {{t: number, apart: ReadonlyArray<number>}} a @param {number} from @param {number} to */
  const best = (a, from, to) => {
    let m = Infinity; for (let i = 0; i < clipT.length; i++) if (clipT[i] >= from && clipT[i] <= to) m = Math.min(m, a.apart[i]);
    const at = clipT.filter((t, i) => t >= from && t <= to && a.apart[i] === m);
    return m < Infinity ? { m, at, t: (at[0] + at[at.length - 1]) / 2 } : null;
  };
  // A shuttle passes the same place four times, so one picture can match in four places: the offset taken is the one that suits all the pictures best
  let offset = NaN, cost = Infinity;
  const every = Math.ceil(anchors.length / OFFSET_PICTURES);
  for (const a of anchors.filter((_, i) => i % every === 0)) {
    const b = best(a, -Infinity, Infinity); if (!b) continue;
    for (const at of b.at.slice(0, OFFSET_TRIES)) {
      const o = a.t - at;
      let c = 0; for (const x of anchors) { const y = best(x, x.t - o - ANCHOR_SIDE_MS, x.t - o + ANCHOR_SIDE_MS); c += y ? y.m : x.apart.reduce((p, q) => Math.max(p, q), 0); }
      if (c < cost) { cost = c; offset = o; }
    }
  }
  if (!Number.isFinite(offset)) return none;
  const offsets = [];
  for (const a of anchors) {
    const b = best(a, a.t - offset - ANCHOR_SEARCH_MS, a.t - offset + ANCHOR_SEARCH_MS); if (!b) continue;
    // A turn shows the same picture twice, a slow start many times: a picture that also fits well further away says nothing about time
    const mid = a.t - offset, unclear = clipT.some((t, i) => Math.abs(t - mid) <= ANCHOR_SEARCH_MS && Math.abs(t - b.t) > ANCHOR_SIDE_MS && a.apart[i] < b.m + ANCHOR_MIN_CELLS);
    if (!unclear) offsets.push(a.t - b.t);
  }
  if (offsets.length < 3) return { ...none, matched: offsets.length };
  const k = Math.ceil(offsets.length / 3), driftMs = Math.abs(median(offsets.slice(-k)) - median(offsets.slice(0, k)));
  return { ok: driftMs <= CLIP_CLOCK_MAX_DRIFT_MS, driftMs: Math.round(driftMs), matched: offsets.length };
}

/** The live result, kept because the clip gave none: never green, and it says so. @param {any} live @param {string} why  a TIMED_LIVE_WHY_ code */
export function liveStands(live, why) {
  return live && live.valid ? { ...withReasons(live, reason("TIMED_LIVE", { why })), confidence: live.confidence === "GREEN" ? "AMBER" : live.confidence } : live;
}

/**
 * @typedef {{frames: MotionFrame[], apart: number[][], durationMs: number, fetched: number, readMs: number}} ClipRead
 * @param {object} o
 * @param {() => Promise<ClipRead>} o.play  the movement in the clip played once; a slow phone misses frames here too
 * @param {(from: number, to: number) => Promise<ClipRead>} o.fill  the same with the missed frames between two times (ms) added
 * @param {(times: number[], frames: MotionFrame[]) => Promise<Map<number, number>>} o.readTorso  frame time to torso x, for the frames asked for
 * @param {(frames: MotionFrame[]) => any} o.score  the page's scorer
 * @param {any} o.live  the result of the live pass
 * @param {ReadonlyArray<{t: number}>} o.anchors
 * @param {number} o.wallMs  how long was recorded, by the phone's clock
 * @param {{startX?: number|null, finishX?: number|null}|null|undefined} o.lines
 * @param {boolean} o.shuttle
 * @returns {Promise<{scored: any, frames: MotionFrame[]|null, note: Record<string, any>}>}  frames: what the result was read from, null when it is the live one
 */
export async function timeFromClip({ play, fill, readTorso, score, live, anchors, wallMs, lines, shuttle }) {
  const analyse = shuttle ? shuttleAnalyze : sprintAnalyze;
  /** @param {ClipRead} c */
  const look = c => { const an = /** @type {any} */ (analyse(c.frames, /** @type {any} */ (lines))); return { an, stallMs: an.err ? null : longestStallMs(c.frames, an.startT, an.finishT) }; };
  let clip = await play(), L = look(clip);
  if (L.stallMs === null) { clip = await fill(-Infinity, Infinity); L = look(clip); }
  if (L.stallMs !== null && L.stallMs > CLIP_FILL_GAP_MS) { clip = await fill(L.an.startT - CLIP_FILL_AROUND_MS, L.an.finishT + CLIP_FILL_AROUND_MS); L = look(clip); }
  const clock = clipClock(clip.frames.map(f => f.t), anchors.map((a, i) => ({ t: a.t, apart: clip.apart.map(row => row[i]) })));
  /** @type {Record<string, any>} */
  const note = { source: "clip", liveValue: live && live.valid ? live.value : null, readFrames: clip.frames.length, fetched: clip.fetched, readMs: clip.readMs, durationMs: Math.round(clip.durationMs),
    stallMs: L.stallMs === null ? null : Math.round(L.stallMs), clockDriftMs: clock.driftMs, clockPictures: clock.matched };
  const stay = (/** @type {string} */ why) => ({ scored: liveStands(live, why), frames: null, note: { ...note, source: "live", why } });
  if (clock.ok === false || clip.durationMs - wallMs > Math.max(DURATION_TOLERANCE_FLOOR_MS, DURATION_TOLERANCE_SHARE * wallMs)) return stay("TIMED_LIVE_WHY_CLOCK");
  if (L.an.err) {
    // The live pass may have a time all the same. Without one the clip, which has more frames, says what was wrong.
    if (live && live.valid) return stay("TIMED_LIVE_WHY_NO_RUN");
    return { scored: score(clip.frames), frames: clip.frames, note };
  }
  const near = clip.frames.filter(f => Math.abs(f.t - L.an.finishT) <= POSE_WINDOW_MS + POSE_MAX_GAP_MS).map(f => f.t);
  const torso = await readTorso(near, clip.frames);
  const frames = clip.frames.map(f => torso.has(f.t) ? { ...f, tx: torso.get(f.t) } : f);
  return { scored: score(frames), frames, note: { ...note, poseFrames: torso.size, poseAsked: near.length } };
}
