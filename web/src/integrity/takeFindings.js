// What a break in a recording looks like: camera events that belong together, and gaps between frames.

/** @typedef {import("./continuity.js").TakeEvent} TakeEvent */
/** @typedef {import("./continuity.js").Finding} Finding */

/**
 * Events that open a break and the event that closes it. A break still open when the recording stops lasts
 * until the stop.
 */
export const BREAK_PAIRS = Object.freeze({
  hidden: Object.freeze({ end: "visible", code: "TAKE_APP_IN_BACKGROUND" }),
  track_muted: Object.freeze({ end: "track_unmuted", code: "TAKE_CAMERA_INTERRUPTED" }),
  recorder_paused: Object.freeze({ end: "recorder_resumed", code: "TAKE_RECORDER_PAUSED" }),
});

/** Events after which the recording cannot go on: there is no closing event. */
export const BREAK_FINAL = Object.freeze({ track_ended: "TAKE_CAMERA_LOST", recorder_error: "TAKE_RECORDER_FAILED" });

/** @param {unknown} x @returns {x is number} */
export const fin = x => typeof x === "number" && Number.isFinite(x);

/** @param {number} ms @returns {number} seconds, one decimal */
export const sec = ms => Math.round(ms / 100) / 10;

/**
 * The breaks the noted events show, inside the recording window.
 * @param {ReadonlyArray<TakeEvent>} events @param {number} t0 @param {number} t1
 * @returns {Finding[]}
 */
export function eventFindings(events, t0, t1) {
  /** @type {Finding[]} */
  const out = [];
  /** @type {Record<string, number>} */
  const open = {};
  const inWindow = events
    .filter(e => e && typeof e.type === "string" && fin(e.tMs) && e.tMs >= t0 && e.tMs < t1)
    .sort((a, b) => a.tMs - b.tMs);
  for (const e of inWindow) {
    const pairs = /** @type {Readonly<Record<string, {end: string, code: string}|undefined>>} */ (BREAK_PAIRS);
    const finals = /** @type {Readonly<Record<string, string|undefined>>} */ (BREAK_FINAL);
    const final = finals[e.type];
    if (pairs[e.type]) {
      if (open[e.type] === undefined) open[e.type] = e.tMs;
      continue;
    } // a second "hidden" before a "visible" is the same break
    if (final) {
      out.push({ code: final, params: { atSec: sec(e.tMs - t0) } });
      continue;
    }
    for (const [start, p] of Object.entries(BREAK_PAIRS)) {
      if (p.end === e.type && open[start] !== undefined) {
        out.push({ code: p.code, params: { atSec: sec(open[start] - t0), forSec: sec(e.tMs - open[start]) } });
        delete open[start];
      }
    }
  }
  for (const [start, at] of Object.entries(open))
    out.push({
      code: BREAK_PAIRS[/** @type {keyof typeof BREAK_PAIRS} */ (start)].code,
      params: { atSec: sec(at - t0), forSec: sec(t1 - at) },
    });
  return out.sort((a, b) => a.params.atSec - b.params.atSec);
}

/**
 * The gaps between frames, counting the start and the stop of the recorder as the two ends.
 * @param {ReadonlyArray<number>} times @param {number} t0 @param {number} t1 @param {number} maxGapMs
 * @returns {{finding: Finding|null, frames: number, maxGapMs: number}}
 */
export function frameGaps(times, t0, t1, maxGapMs) {
  const inside = times.filter(t => fin(t) && t >= t0 && t <= t1).sort((a, b) => a - b);
  const marks = [t0, ...inside, t1];
  let worst = 0;
  let worstAt = t0;
  let over = 0;
  for (let i = 1; i < marks.length; i++) {
    const gap = marks[i] - marks[i - 1];
    if (gap > maxGapMs) over++;
    if (gap > worst) {
      worst = gap;
      worstAt = marks[i - 1];
    }
  }
  const finding = over
    ? {
        code: "TAKE_FRAMES_STOPPED",
        params: { atSec: sec(worstAt - t0), forSec: sec(worst), gaps: over, maxSec: sec(maxGapMs) },
      }
    : null;
  return { finding, frames: inside.length, maxGapMs: worst };
}
