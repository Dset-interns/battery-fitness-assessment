// Standing Broad Jump rules 2a (owner, 11 Dec 2026): no rule may reject an attempt on a single noisy frame; sustained evidence only, and when unsure
// the result is amber with a reason, never a foul. Handbook (KHOJ Test 5): "The athlete stands behind a line marked on the ground with feet slightly
// apart", "landing on both feet without falling backward". Pure functions on synthetic numbers; no footage.
import { describe, it, expect } from "vitest";
import {
  BJ_STEPBACK_WINDOW_MS, BJ_STEPBACK_REJECT_CM, BJ_STEPBACK_AMBER_CM, BJ_STEPBACK_PCT, BJ_STEPBACK_MIN_FRAMES, assessStepBack,
} from "@src/measure/broadJump.js";

const CM = 0.25;                       // cm per pixel
const DT = 1000 / 30;                  // 30 fps

describe("B4 stepping back after landing: judged only in a window after landing, on a low percentile", () => {
  // Landed at frame 90 (x = 800 px, jumping right), the clip runs 8 s. `mod(i, t)` changes the ankle x px.
  const run = (/** @type {(i: number, tMs: number) => number} */ mod, o = {}) => {
    const n = 240, tMs = Array.from({ length: n }, (_, i) => i * DT), ankX = tMs.map((t, i) => 800 + mod(i, t));
    return assessStepBack({ ankX, tMs, landIdx: 90, refX: 800, dir: 1, cmPerPx: CM, ...o });
  };
  const landT = 90 * DT;
  it("named constants: window 1500 ms, reject 15 cm, amber from 8 cm, 10th percentile (own design, docs/TUNABLES.md)", () => {
    expect([BJ_STEPBACK_WINDOW_MS, BJ_STEPBACK_REJECT_CM, BJ_STEPBACK_AMBER_CM, BJ_STEPBACK_PCT]).toEqual([1500, 15, 8, 0.10]);
    expect(BJ_STEPBACK_MIN_FRAMES).toBeGreaterThanOrEqual(5);
  });
  it("standing still after landing: nothing", () => { expect(run(() => 0)).toEqual({ state: "none", cm: 0 }); });
  it("a slow walk back to the line starting 2 s after landing is not a foul and not amber (the window is over)", () => {
    const a = run((_, t) => (t > landT + 2000 ? -((t - landT - 2000) / 1000) * 40 / CM : 0));         // 40 cm per second, backwards, for 3.5 s
    expect(a.state).toBe("none");
  });
  it("a walk back that starts inside the window and goes on after it counts only for what was in the window", () => {
    const a = run((_, t) => (t > landT + 1400 ? -((t - landT - 1400) / 1000) * 100 / CM : 0));         // only 0.1 s inside the window: under 10 % of it
    expect(a.state).toBe("none");
  });
  it("a one-frame backward spike inside the window is not a foul (nor amber)", () => {
    expect(run(i => (i === 100 ? -100 / CM : 0)).state).toBe("none");
  });
  it("a spike of a few frames (under the share of the percentile) is not a foul either", () => {
    expect(run(i => (i >= 100 && i < 103 ? -100 / CM : 0)).state).toBe("none");
  });
  it("a real step back of 20 cm held through the window is the foul, with the distance", () => {
    const a = run((i) => (i > 95 ? -20 / CM : 0));
    expect(a.state).toBe("foul");
    expect(a.cm).toBeCloseTo(20, 1);
  });
  it("10 cm back held through the window is amber (between the amber and the reject limit), with the distance", () => {
    const a = run((i) => (i > 95 ? -10 / CM : 0));
    expect(a.state).toBe("unsure");
    expect(a.cm).toBeCloseTo(10, 1);
  });
  it("under the amber distance is nothing", () => { expect(run(i => (i > 95 ? -6 / CM : 0)).state).toBe("none"); });
  it("exactly the reject distance is not over it (strictly more than)", () => { expect(run(i => (i > 95 ? -BJ_STEPBACK_REJECT_CM / CM : 0)).state).toBe("unsure"); });
  it("stepping forward after landing is not a step back", () => { expect(run(i => (i > 95 ? 30 / CM : 0)).state).toBe("none"); });
  it("jumping left is the same, mirrored", () => {
    const n = 240, tMs = Array.from({ length: n }, (_, i) => i * DT), ankX = tMs.map((_, i) => 800 + (i > 95 ? 20 / CM : 0));
    expect(assessStepBack({ ankX, tMs, landIdx: 90, refX: 800, dir: -1, cmPerPx: CM }).state).toBe("foul");
  });
  it("a clip that ends before enough frames of the window exist cannot be judged: nothing (not a foul)", () => {
    const tMs = Array.from({ length: 90 + BJ_STEPBACK_MIN_FRAMES - 1 }, (_, i) => i * DT), ankX = tMs.map(() => 800 - 40 / CM);
    expect(assessStepBack({ ankX, tMs, landIdx: 90, refX: 800, dir: 1, cmPerPx: CM }).state).toBe("none");
  });
});
