// Smoothing the points of the body, only where it is held still (src/vision/landmarkSmoother.js).
import { describe, it, expect } from "vitest";
import * as S from "@src/vision/landmarkSmoother.js";

/** A 33-landmark body standing still at (0.5, 0.5 + landmark index * 0.01), plus an offset for the test. */
const body = (/** @type {number} */ dx = 0, /** @type {number} */ dy = 0) =>
  Array.from({ length: 33 }, (_, i) => ({ x: 0.5 + dx, y: 0.1 + i * 0.02 + dy, z: 0, visibility: 0.9 }));
/** A repeatable noise from -1 to 1 (no random numbers in a test). */
const noise = (/** @type {number} */ k) => Math.sin(k * 12.9898) * 0.5 + Math.sin(k * 78.233) * 0.5;
const std = (/** @type {number[]} */ a) => {
  const m = a.reduce((s, x) => s + x, 0) / a.length;
  return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / a.length);
};

describe("smoothing is only for tests where the body is held still", () => {
  it("only height is smoothed; sit and reach (a foul-judged test), the timed and the jumping tests are read raw", () => {
    expect(S.newSmoother("height", { enabled: true }).params).not.toBeNull();
    for (const k of [
      "sit_and_reach",
      "vertical_jump",
      "broad_jump",
      "sprint_30m",
      "shuttle_run",
      "endurance_run",
      "medicine_ball_throw",
      "sit_ups",
    ])
      expect(S.newSmoother(k, { enabled: true }).params, k).toBeNull();
  });
  it("sit and reach landmarks pass through unchanged: the very same array object, frame after frame", () => {
    const st = S.newSmoother("sit_and_reach", { enabled: true });
    for (let k = 0; k < 5; k++) {
      const lm = body(noise(k) * 0.01, 0);
      expect(S.smoothLandmarks(st, lm, k * 33.3)).toBe(lm);
    }
  });
  it("the switch: with smoothing off even height is read raw (the same array object)", () => {
    const st = S.newSmoother("height", { enabled: false }),
      lm = body();
    expect(st.params).toBeNull();
    expect(S.smoothLandmarks(st, lm, 0)).toBe(lm);
    expect(S.LANDMARK_SMOOTHING_ENABLED).toBe(false); // OFF for the 13 Dec freeze (CTO condition, senior R2-1): Height reads raw landmarks like the calibration build until the owner picks A, B or off in writing
  });
  it("a landmark that is not a number does not poison the filter: the frame is passed through and the next frames start again", () => {
    const st = S.newSmoother("height", { enabled: true });
    for (let k = 0; k < 10; k++) S.smoothLandmarks(st, body(), k * 33);
    const bad = body();
    bad[5].x = NaN;
    expect(S.smoothLandmarks(st, bad, 10 * 33)).toBe(bad);
    const after = S.smoothLandmarks(st, body(0.01, 0.01), 11 * 33);
    expect(after.every(q => Number.isFinite(q.x) && Number.isFinite(q.y))).toBe(true);
    expect(after[0].x).toBeCloseTo(0.51, 6);
  });
  it("a test that is not smoothed gets its own landmarks back", () => {
    const st = S.newSmoother("sprint_30m"),
      lm = body();
    expect(S.smoothLandmarks(st, lm, 0)).toBe(lm);
  });
});

describe("smoothLandmarks", () => {
  it("removes jitter from a still body: the spread of the output is a fraction of the spread of the input", () => {
    const st = S.newSmoother("height", { enabled: true }),
      raw = [],
      out = [];
    for (let k = 0; k < 150; k++) {
      const j = noise(k) * 0.006,
        lm = body(j, j);
      const r = S.smoothLandmarks(st, lm, k * 33.3);
      if (k >= 30) {
        raw.push(lm[0].y);
        out.push(r[0].y);
      }
    }
    expect(std(out)).toBeLessThan(std(raw) * 0.5);
  });
  it("follows a real movement: after a step of 0.1 the output is within 0.005 of it within half a second", () => {
    const st = S.newSmoother("height", { enabled: true });
    for (let k = 0; k < 30; k++) S.smoothLandmarks(st, body(), k * 33.3);
    let last = 0;
    for (let k = 30; k < 45; k++) last = S.smoothLandmarks(st, body(0, 0.1), k * 33.3)[0].y; // 15 frames, 0.5 s
    expect(Math.abs(last - (0.1 + 0.1))).toBeLessThan(0.005);
  });
  it("does not change the input and keeps the visibility as it was", () => {
    const st = S.newSmoother("height", { enabled: true }),
      lm = body(),
      copy = JSON.parse(JSON.stringify(lm));
    S.smoothLandmarks(st, lm, 0);
    const out = S.smoothLandmarks(st, body(0.01, 0.01), 33);
    expect(lm).toEqual(copy);
    expect(out.every(q => q.visibility === 0.9)).toBe(true);
    expect(out).toHaveLength(33);
  });
  it("starts again after a gap, so a stale position does not drag the first new frame", () => {
    const st = S.newSmoother("height", { enabled: true });
    for (let k = 0; k < 10; k++) S.smoothLandmarks(st, body(), k * 33);
    const out = S.smoothLandmarks(st, body(0.3, 0.3), 10 * 33 + S.RESET_AFTER_GAP_MS + 100);
    expect(out[0].x).toBeCloseTo(0.8, 6);
    expect(st.resets).toBe(1);
  });
  it("starts again when the body jumps, which is another person or a lost track", () => {
    const st = S.newSmoother("height", { enabled: true });
    for (let k = 0; k < 10; k++) S.smoothLandmarks(st, body(), k * 33);
    const out = S.smoothLandmarks(st, body(0.4, 0), 10 * 33);
    expect(out[0].x).toBeCloseTo(0.9, 6);
    expect(st.resets).toBe(1);
  });
  it("starts again when the clock does not move forward", () => {
    const st = S.newSmoother("height", { enabled: true });
    S.smoothLandmarks(st, body(), 100);
    const out = S.smoothLandmarks(st, body(0.01, 0), 100);
    expect(out[0].x).toBeCloseTo(0.51, 6);
  });
  it("returns an empty list as it is", () => {
    const st = S.newSmoother("height", { enabled: true });
    expect(S.smoothLandmarks(st, [], 0)).toEqual([]);
  });
  it("handles landmarks with no depth", () => {
    const st = S.newSmoother("height", { enabled: true }),
      lm = body().map(({ x, y }) => ({ x, y }));
    const out = S.smoothLandmarks(st, lm, 0);
    expect(out[0]).not.toHaveProperty("z");
    expect(S.smoothLandmarks(st, lm, 33)[0].x).toBeCloseTo(0.5, 6);
  });
});
