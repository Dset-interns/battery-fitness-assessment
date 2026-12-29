// The 30 m and shuttle time from the saved clip (src/tests/timed/timedClip.js), on made-up runs.
import { describe, it, expect } from "vitest";
import { timeFromClip, clipClock, anchorKeeper, cellsApart, liveStands, ANCHOR_MAX, CLIP_CLOCK_MAX_DRIFT_MS } from "@src/tests/timed/timedClip.js";
import { sprintAnalyze, shuttleAnalyze } from "@src/measure/motionTiming.js";
import { renderReason } from "@src/core/reasons.js";
import { motionFrames, overrunAt, shuttleAt, linearTorso } from "../helpers/gen.js";

const LINES = { startX: 0.1, finishX: 0.9 }, TRUE_S = 5;
const run = () => motionFrames({ seconds: 10, at: overrunAt({ T: TRUE_S, lead: 0.02 }) });
/** @param {any[]} fr */
const score = fr => { const a = /** @type {any} */ (sprintAnalyze(fr, LINES)); return a.err ? { valid: false, code: a.err } : { valid: true, value: a.time, confidence: a.finishSource === "pose" ? "GREEN" : "AMBER", reasons: [] }; };
const LIVE = { valid: true, value: 5.7, confidence: "GREEN", reasons: [] };
/** @param {any} [o] */
const go = (o = {}) => {
  const frames = o.frames || run(), torso = linearTorso({ T: TRUE_S }), asked = /** @type {number[][]} */ ([]), fills = /** @type {number[][]} */ ([]);
  const clipOf = (/** @type {any[]} */ f) => ({ frames: f, apart: f.map(() => []), durationMs: o.durationMs ?? 10000, fetched: 0, readMs: 1 });
  return timeFromClip({ live: LIVE, anchors: [], wallMs: 10000, lines: LINES, shuttle: false, score,
    play: async () => clipOf(frames), fill: async (from, to) => { fills.push([from, to]); return clipOf(o.whole || frames); },
    readTorso: async times => { asked.push(times); return new Map(times.map(t => [t, torso(t / 1000)])); }, ...o.with }).then(r => ({ ...r, asked, fills }));
};

describe("timeFromClip", () => {
  it("gives the clip's time, not the live one, with the torso read only near the finish", async () => {
    const r = await go();
    expect(Math.abs(r.scored.value - TRUE_S)).toBeLessThan(0.1);
    expect(r.scored.confidence).toBe("GREEN"); expect(r.note).toMatchObject({ source: "clip", liveValue: 5.7 }); expect(r.fills).toEqual([]);
    expect(r.asked[0].length).toBeGreaterThan(30); expect(r.asked[0].every(t => Math.abs(t - 7000) < 1000)).toBe(true);
  });
  it("fetches the frames that were missed in the run, and only around the run", async () => {
    const all = run(), holes = all.filter(f => f.t < 6500 || f.t > 6900);
    const whole = await go({ frames: holes, whole: all });
    expect(whole.fills).toHaveLength(1); expect(whole.fills[0][0]).toBeGreaterThan(800); expect(whole.fills[0][1]).toBeLessThan(8500);
    expect(Math.abs(whole.scored.value - TRUE_S)).toBeLessThan(0.1); expect(whole.note.stallMs).toBeLessThan(50);
    const same = await go({ frames: holes });
    expect(same.note.stallMs, "a gap in the recording itself stays and is told").toBeGreaterThan(300);
  });
  it("looks through the whole clip when the first reading shows no run", async () => {
    const all = run(), r = await go({ frames: all.filter((_, i) => i % 25 === 0), whole: all });
    expect(r.fills[0]).toEqual([-Infinity, Infinity]); expect(Math.abs(r.scored.value - TRUE_S)).toBeLessThan(0.1);
  });
  it("keeps the live time, amber with the reason, when the clip shows no run", async () => {
    const r = await go({ frames: run().filter(f => f.t < 5000) });
    expect(r.scored).toMatchObject({ value: 5.7, confidence: "AMBER" }); expect(r.frames).toBeNull();
    expect(r.scored.reasons).toEqual([{ code: "TIMED_LIVE", params: { why: "TIMED_LIVE_WHY_NO_RUN" } }]);
    for (const lang of /** @type {const} */ (["en", "hi"])) expect(renderReason(r.scored.reasons[0], lang)).not.toMatch(/TIMED_LIVE|\{/);
  });
  it("without a live time either, the clip says what was wrong", async () => {
    const r = await go({ frames: run().filter(f => f.t < 5000), with: { live: { valid: false } } });
    expect(r.scored).toEqual({ valid: false, code: "nofinish" });
  });
  it("does not trust a clip much longer than the recording was", async () => {
    const r = await go({ durationMs: 11500 });
    expect(r.scored.reasons[0].params.why).toBe("TIMED_LIVE_WHY_CLOCK"); expect(r.scored.value).toBe(5.7);
  });
  it("times a shuttle the same way", async () => {
    const frames = motionFrames({ seconds: 15, at: shuttleAt({ leg: 2.7 }) });
    const r = await go({ frames, with: { wallMs: 15000, shuttle: true, readTorso: async () => new Map(), score: (/** @type {any[]} */ fr) => ({ valid: true, value: /** @type {any} */ (shuttleAnalyze(fr, LINES)).time }) }, durationMs: 15000 });
    expect(Math.abs(r.scored.value - 10.8)).toBeLessThan(0.15);
  });
  it("leaves a rejected live result as it is", () => { const bad = { valid: false }; expect(liveStands(bad, "TIMED_LIVE_WHY_NOT_READ")).toBe(bad); });
});

/** A small picture with a bright bar whose left edge is at x. @param {number} x */
const pic = x => { const w = 256, h = 144, g = new Uint8Array(w * h).fill(100); for (let y = 40; y < 100; y++) for (let i = Math.max(0, Math.round(x)); i < Math.min(w, x + 18); i++) g[y * w + i] = 230; return { g, w, h }; };

describe("the clip's clock", () => {
  const FPS = 30, CAMERA_START = 91234;
  /** Where the bar is at `s` seconds. @type {Record<string, (s: number) => number>} */
  const runs = { once: s => 20 + 42 * Math.min(5, Math.max(0, s - 1)), shuttle: s => { const p = Math.max(0, s - 1) / 2.7, k = Math.floor(p), f = p - k; return 20 + 200 * (k % 2 ? 1 - f : f); } };
  /** @param {(s: number) => number} at @param {(s: number) => number} clipClockOf  what the clip's clock shows at a true second @param {number} seconds */
  const check = (at, clipClockOf, seconds) => {
    const keep = anchorKeeper(); for (let s = 1.1; s < seconds; s += 0.33) keep.add(pic(at(s)), CAMERA_START + s * 1000, 100);
    const T = Array.from({ length: seconds * FPS }, (_, i) => i / FPS), pics = T.map(s => pic(at(s)));
    return clipClock(T.map(s => clipClockOf(s) * 1000), keep.list.map(a => ({ t: a.t, apart: pics.map(p => cellsApart(a, p)) })));
  };
  for (const [name, at] of Object.entries(runs)) {
    const seconds = name === "once" ? 6 : 11;
    it(`${name}: a true clock is accepted, whatever its zero`, () => { const r = check(at, s => s + 0.4, seconds); expect(r.ok).toBe(true); expect(r.driftMs).toBeLessThanOrEqual(34); expect(r.matched).toBeGreaterThan(5); });
    it(`${name}: a clip that runs 5 percent slow, or lost 200 ms in the middle, is not`, () => {
      expect(check(at, s => s * 1.05, seconds).ok).toBe(false);
      expect(check(at, s => s > seconds / 2 ? s - 0.2 : s, seconds).ok).toBe(false);
      expect(CLIP_CLOCK_MAX_DRIFT_MS).toBeLessThan(200);
    });
  }
  it("says nothing when nothing moves or nothing was kept", () => { expect(check(() => 50, s => s, 6).ok).toBeNull(); expect(clipClock([0, 33], []).ok).toBeNull(); });
  it("keeps a bounded number of pictures, only with movement and well apart", () => {
    const k = anchorKeeper(), p = pic(0); for (let i = 0; i < 1000; i++) k.add(p, i * 200, 50);
    expect(k.list).toHaveLength(ANCHOR_MAX); expect(k.list[1].t).toBe(400);
    const q = anchorKeeper(); q.add(p, 0, 2); expect(q.list).toHaveLength(0);
  });
});
