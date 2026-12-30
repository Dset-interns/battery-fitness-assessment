// Standing Broad Jump rules 2a (owner, 11 Dec 2026): no rule may reject an attempt on a single noisy frame; sustained
// evidence only, and when unsure
// the result is amber with a reason, never a foul. Handbook (KHOJ Test 5): "The athlete stands behind a line marked
// on the ground with feet slightly
// apart", "landing on both feet without falling backward". Pure functions on synthetic numbers; no footage.
import { describe, it, expect } from "vitest";
import {
  BJ_WALKUP_WINDOW_MS,
  BJ_WALKUP_REJECT_CM,
  BJ_WALKUP_AMBER_CM,
  BJ_WALKUP_SHARE,
  BJ_WALKUP_MIN_FRAMES,
  assessWalkUp,
  BJ_LANDING_SETTLE_MS,
  BJ_LANDING_SPREAD_FRAMES,
  BJ_LANDING_SPREAD_MIN_FRAMES,
  BJ_LANDING_SPREAD_LIMIT_CM,
  landingSpread,
  BJ_STEPBACK_WINDOW_MS,
  BJ_STEPBACK_REJECT_CM,
  BJ_STEPBACK_AMBER_CM,
  BJ_STEPBACK_PCT,
  BJ_STEPBACK_MIN_FRAMES,
  assessStepBack,
} from "@src/tests/broad-jump/measure.js";
import {
  BJ_TOE_OVER_SHARE,
  BJ_TOE_OVER_LINE_REJECT_CM,
  assessTakeOffLine,
  nearToeAtTakeOff,
} from "@src/tests/broad-jump/takeOffLine.js";

const CM = 0.25; // cm per pixel
const DT = 1000 / 30; // 30 fps
const codes = (/** @type {{reasons: Array<{code: string}>}} */ a) => a.reasons.map(r => r.code);

describe("B4 stepping back after landing: judged only in a window after landing, on a low percentile", () => {
  // Landed at frame 90 (x = 800 px, jumping right), the clip runs 8 s. `mod(i, t)` changes the ankle x px.
  const run = (/** @type {(i: number, tMs: number) => number} */ mod, o = {}) => {
    const n = 240,
      tMs = Array.from({ length: n }, (_, i) => i * DT),
      ankX = tMs.map((t, i) => 800 + mod(i, t));
    return assessStepBack({ ankX, tMs, landIdx: 90, dir: 1, cmPerPx: CM, ...o });
  };
  const landT = 90 * DT;
  it("named constants: window 1500 ms, reject 15 cm, amber from 8 cm, 10th percentile (own design, docs/development/TUNABLES.md)", () => {
    expect([BJ_STEPBACK_WINDOW_MS, BJ_STEPBACK_REJECT_CM, BJ_STEPBACK_AMBER_CM, BJ_STEPBACK_PCT]).toEqual([
      1500, 15, 8, 0.1,
    ]);
    expect(BJ_STEPBACK_MIN_FRAMES).toBeGreaterThanOrEqual(5);
  });
  it("standing still after landing: nothing", () => {
    expect(run(() => 0)).toEqual({ state: "none", cm: 0 });
  });
  it("a slow walk back to the line starting 2 s after landing is not a foul and not amber (the window is over)", () => {
    const a = run((_, t) => (t > landT + 2000 ? (-((t - landT - 2000) / 1000) * 40) / CM : 0)); // 40 cm per second, backwards, for 3.5 s
    expect(a.state).toBe("none");
  });
  it("a walk back that starts inside the window and goes on after it counts only for what was in the window", () => {
    const a = run((_, t) => (t > landT + 1400 ? (-((t - landT - 1400) / 1000) * 100) / CM : 0)); // only 0.1 s inside the window: under 10 % of it
    expect(a.state).toBe("none");
  });
  it("a one-frame backward spike inside the window is not a foul (nor amber)", () => {
    expect(run(i => (i === 100 ? -100 / CM : 0)).state).toBe("none");
  });
  it("a spike of a few frames (under the share of the percentile) is not a foul either", () => {
    expect(run(i => (i >= 100 && i < 103 ? -100 / CM : 0)).state).toBe("none");
  });
  it("a real step back of 20 cm held through the window is the foul, with the distance", () => {
    const a = run(i => (i > 95 ? -20 / CM : 0));
    expect(a.state).toBe("foul");
    expect(a.cm).toBeCloseTo(20, 1);
  });
  it("10 cm back held through the window is amber (between the amber and the reject limit), with the distance", () => {
    const a = run(i => (i > 95 ? -10 / CM : 0));
    expect(a.state).toBe("unsure");
    expect(a.cm).toBeCloseTo(10, 1);
  });
  it("under the amber distance is nothing", () => {
    expect(run(i => (i > 95 ? -6 / CM : 0)).state).toBe("none");
  });
  it("exactly the reject distance is not over it (strictly more than)", () => {
    expect(run(i => (i > 95 ? -BJ_STEPBACK_REJECT_CM / CM : 0)).state).toBe("unsure");
  });
  it("stepping forward after landing is not a step back", () => {
    expect(run(i => (i > 95 ? 30 / CM : 0)).state).toBe("none");
  });
  it("jumping left is the same, mirrored", () => {
    const n = 240,
      tMs = Array.from({ length: n }, (_, i) => i * DT),
      ankX = tMs.map((_, i) => 800 + (i > 95 ? 20 / CM : 0));
    expect(assessStepBack({ ankX, tMs, landIdx: 90, dir: -1, cmPerPx: CM }).state).toBe("foul");
  });
  it("a clip that ends before enough frames of the window exist cannot be judged: nothing (not a foul)", () => {
    const tMs = Array.from({ length: 90 + BJ_STEPBACK_MIN_FRAMES - 1 }, (_, i) => i * DT),
      ankX = tMs.map(() => 800 - 40 / CM);
    expect(assessStepBack({ ankX, tMs, landIdx: 90, dir: 1, cmPerPx: CM }).state).toBe("none");
  });
});

describe("B5 toe over the take-off line: a foul only when a sustained share of the take-off frames has the camera-side toe over", () => {
  // Line at 400 px, jumping right. `xs`: the camera-side toe x in each pre-take-off frame. The median is passed as
  // the page does.
  const med = (/** @type {number[]} */ v) => {
    const s = [...v].sort((a, b) => a - b),
      m = s.length >> 1;
    return s.length % 2 ? s[m] : 0.5 * (s[m - 1] + s[m]);
  };
  const run = (/** @type {number[]} */ xs) =>
    assessTakeOffLine({
      line: { status: "ok", xPx: 400 },
      dir: 1,
      startToeX: med(xs),
      nearToeX: med(xs),
      nearToeXs: xs,
      nearToeFrames: xs.length,
      landHeelX: 1000,
      cmPerPx: CM,
      toesSeen: true,
      heelsSeen: true,
    });
  const over = (/** @type {number} */ cm) => 400 + cm / CM,
    behind = 400 - 8 / CM;
  const mix = (/** @type {number} */ nOver, /** @type {number} */ total, cm = 10) =>
    Array.from({ length: total }, (_, i) => (i < nOver ? over(cm) : behind));
  it("named constants: share 0.75 (own design, docs/development/TUNABLES.md), the limit is the existing 3 cm", () => {
    expect([BJ_TOE_OVER_SHARE, BJ_TOE_OVER_LINE_REJECT_CM]).toEqual([0.75, 3]);
  });
  it("every frame 10 cm over the line: the foul", () => {
    expect(run(mix(12, 12)).foul?.code).toBe("BJ_TOE_OVER_LINE");
  });
  it("exactly three quarters of the frames over the limit: the foul (the share is at least)", () => {
    expect(run(mix(9, 12)).foul?.code).toBe("BJ_TOE_OVER_LINE");
  });
  it("a median over the limit with under three quarters of the frames over (7 of 12): not a foul, amber with a reason and the distance", () => {
    const a = run(mix(7, 12));
    expect(a.foul).toBeNull();
    expect(codes(a)).toEqual(["BJ_TOE_OVER_UNSURE"]);
    expect(a.reasons[0].params).toEqual({ cm: 10, tolCm: BJ_TOE_OVER_LINE_REJECT_CM });
  });
  it("one frame over (a landmark glitch): neither a foul nor a reason", () => {
    const a = run(mix(1, 12));
    expect([a.foul, codes(a)]).toEqual([null, []]);
  });
  it("frames 2 cm over (within the pose error) in every frame: amber BJ_TOE_NEAR_LINE as before, not a foul", () => {
    const a = run(mix(12, 12, 2));
    expect([a.foul, codes(a)]).toEqual([null, ["BJ_TOE_NEAR_LINE"]]);
  });
  it("the limit is strict: frames exactly 3 cm over are not over it", () => {
    expect(run(mix(12, 12, BJ_TOE_OVER_LINE_REJECT_CM)).foul).toBeNull();
  });
  it("a toe not read in some of the frames counts as not over: 9 over, 3 unread of 12 is the foul, 8 over of 12 is not", () => {
    const f = (/** @type {number} */ nOver) =>
      assessTakeOffLine({
        line: { status: "ok", xPx: 400 },
        dir: 1,
        startToeX: over(10),
        nearToeX: over(10),
        nearToeXs: Array(nOver).fill(over(10)),
        nearToeFrames: 12,
        landHeelX: 1000,
        cmPerPx: CM,
        toesSeen: true,
        heelsSeen: true,
      });
    expect([f(9).foul?.code, f(8).foul]).toEqual(["BJ_TOE_OVER_LINE", null]);
  });
  it("jumping left is the same, mirrored", () => {
    const xs = Array(12).fill(600 - 10 / CM);
    expect(
      assessTakeOffLine({
        line: { status: "ok", xPx: 600 },
        dir: -1,
        startToeX: xs[0],
        nearToeX: xs[0],
        nearToeXs: xs,
        nearToeFrames: 12,
        landHeelX: 0,
        cmPerPx: CM,
        toesSeen: true,
        heelsSeen: true,
      }).foul?.code,
    ).toBe("BJ_TOE_OVER_LINE");
  });
  it("the far toe never fouls and the not-seen fallback is unchanged", () => {
    const a = assessTakeOffLine({
      line: { status: "ok", xPx: 400 },
      dir: 1,
      startToeX: over(10),
      nearToeX: null,
      nearToeXs: [],
      nearToeFrames: 12,
      landHeelX: 1000,
      cmPerPx: CM,
      toesSeen: true,
      heelsSeen: true,
    });
    expect([a.foul, codes(a)]).toEqual([null, ["BJ_FAR_TOE_OVER_LINE", "BJ_TOE_NOT_SEEN"]]);
  });
  it("nearToeAtTakeOff hands over the camera-side toe of every frame it was read in, and the number of frames", () => {
    const fr = Array.from({ length: 6 }, (_, i) => ({
      toeLX: 100 + i,
      toeRX: 500,
      toeLSeen: i !== 2,
      toeRSeen: true,
      footZL: -0.1,
      footZR: 0.1,
      footVisL: 0.9,
      footVisR: 0.9,
    }));
    const r = nearToeAtTakeOff(fr);
    expect([r.side, r.xs, r.frames]).toEqual(["L", [100, 101, 103, 104, 105], 6]);
  });
});

describe("B2 walk-up before take-off: judged in the 1.5 s before take-off, on a share of that window, never on the start of the clip", () => {
  // Take-off at frame 150 (5 s), the ankle at 800 px; `mod(i, t)` is the ankle x offset in px (negative: behind its
  // take-off place).
  const run = (/** @type {(i: number, tMs: number) => number} */ mod, o = {}) => {
    const n = 240,
      tMs = Array.from({ length: n }, (_, i) => i * DT),
      ankX = tMs.map((t, i) => 800 + mod(i, t));
    return assessWalkUp({ ankX, tMs, takeIdx: 150, startAnkX: 800, dir: 1, cmPerPx: CM, ...o });
  };
  const takeT = 150 * DT;
  it("named constants: window 1500 ms, limit 25 cm (the old one), amber from half of it, share 0.6, at least 5 frames (own design, docs/development/TUNABLES.md)", () => {
    expect([
      BJ_WALKUP_WINDOW_MS,
      BJ_WALKUP_REJECT_CM,
      BJ_WALKUP_AMBER_CM,
      BJ_WALKUP_SHARE,
      BJ_WALKUP_MIN_FRAMES,
    ]).toEqual([1500, 25, 12.5, 0.6, 5]);
  });
  it("standing still, then jumping: nothing", () => {
    expect(run(() => 0)).toEqual({ state: "none", cm: 0 });
  });
  it("stepping to the line and settling the feet in the first seconds of the clip, then standing for 2 s: not a walk-up", () => {
    expect(run((_, t) => (t < 1000 ? (-(1 - t / 1000) * 200) / CM : 0)).state).toBe("none");
  });
  it("a one-frame jump of the ankle x inside the window is not a walk-up", () => {
    expect(run(i => (i === 120 ? -400 / CM : 0)).state).toBe("none");
  });
  it("a few frames (under the share) 40 cm behind are not a walk-up either", () => {
    expect(run(i => (i >= 120 && i < 126 ? -40 / CM : 0)).state).toBe("none");
  });
  it("a real walk-up through the window (100 cm per second) is the foul", () => {
    const a = run((_, t) => (t > takeT - 1500 ? ((-(takeT - t) / 1000) * 100) / CM : 0));
    expect(a.state).toBe("foul");
    expect(a.cm).toBeGreaterThan(BJ_WALKUP_REJECT_CM);
  });
  it("a 15 cm shift held through the window is amber, with the distance", () => {
    const a = run(() => -15 / CM);
    expect(a.state).toBe("unsure");
    expect(a.cm).toBeCloseTo(15, 1);
  });
  it("under half the limit is nothing; exactly the limit is not over it", () => {
    expect(run(() => -10 / CM).state).toBe("none");
    expect(run(() => -BJ_WALKUP_REJECT_CM / CM).state).toBe("unsure");
  });
  it("jumping left is the same, mirrored", () => {
    const n = 240,
      tMs = Array.from({ length: n }, (_, i) => i * DT),
      ankX = tMs.map(() => 800 + 40 / CM);
    expect(assessWalkUp({ ankX, tMs, takeIdx: 150, startAnkX: 800, dir: -1, cmPerPx: CM }).state).toBe("foul");
  });
  it("too few frames before take-off to judge (the recording starts at the jump): nothing, never a foul", () => {
    const tMs = Array.from({ length: 200 }, (_, i) => i * DT),
      ankX = tMs.map(() => 800 - 60 / CM);
    expect(
      assessWalkUp({ ankX, tMs, takeIdx: BJ_WALKUP_MIN_FRAMES - 1, startAnkX: 800, dir: 1, cmPerPx: CM }).state,
    ).toBe("none");
  });
});

describe("B3 two-foot landing: the spread is read after the legs have settled, and a landing spread alone is amber", () => {
  // Landed at frame 90; `mod(i, tMs)` is the ankle spread in px.
  const run = (/** @type {(i: number, tMs: number) => number} */ mod, n = 240) => {
    const tMs = Array.from({ length: n }, (_, i) => i * DT);
    return landingSpread({ spreadPx: tMs.map((t, i) => mod(i, t)), tMs, landIdx: 90, cmPerPx: CM });
  };
  const landT = 90 * DT;
  it("named constants: settle 300 ms, 12 frames, at least 3, limit 28 cm (the old one) (own design, docs/development/TUNABLES.md)", () => {
    expect([
      BJ_LANDING_SETTLE_MS,
      BJ_LANDING_SPREAD_FRAMES,
      BJ_LANDING_SPREAD_MIN_FRAMES,
      BJ_LANDING_SPREAD_LIMIT_CM,
    ]).toEqual([300, 12, 3, 28]);
  });
  it("the legs still settling in the first 300 ms after landing (60 cm apart) are not read: the spread is that of the settled feet", () => {
    expect(run((_, t) => (t - landT < BJ_LANDING_SETTLE_MS ? 60 / CM : 10 / CM))?.cm).toBeCloseTo(10, 1);
  });
  it("the spread after the settle, the median of the next 12 frames", () => {
    expect(run((_, t) => (t - landT < BJ_LANDING_SETTLE_MS ? 0 : 35 / CM))?.cm).toBeCloseTo(35, 1);
  });
  it("a clip that ends before 3 frames after the settle exist: not read (null), never a number from the settling", () => {
    expect(run(() => 60 / CM, 90 + 9 + BJ_LANDING_SPREAD_MIN_FRAMES - 1)).toBeNull();
  });
});
