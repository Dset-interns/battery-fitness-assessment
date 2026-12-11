// KHOJ Test 5: "The athlete stands behind a line marked on the ground" and takes off "from the spot": a walk-up is judged against the take-off PLACE, the ankle in the last moments
// before take-off, not against a median over a fixed number of frames (CTO gate of the 13 Dec freeze, T1: at a low analysis frame rate 12 frames span over a second of walking, so a
// 1 m/s walk-up read as standing). Pure functions on synthetic numbers; no footage.
import { describe, it, expect } from "vitest";
import { assessWalkUp, takeOffPlace, BJ_TAKEOFF_PLACE_MS, assessStepBack } from "@src/measure/broadJump.js";

const CM = 0.25;      // cm per px
/** Ankle x (px) of an athlete who walks at `speedCmS` toward the take-off place at frame `take` and then jumps; `fps` is the analysis frame rate. */
const walk = (/** @type {number} */ fps, /** @type {number} */ speedCmS, seconds = 4, takeAt = 3) => {
  const n = Math.round(seconds * fps), take = Math.round(takeAt * fps), tMs = Array.from({ length: n }, (_, i) => (i * 1000) / fps);
  const ankX = Array.from({ length: n }, (_, i) => (i <= take ? 1000 - (speedCmS * (tMs[take] - tMs[i]) / 1000) / CM : 1000 + 20 * (i - take)));
  return { n, take, tMs, ankX };
};
const judge = (/** @type {number} */ fps, /** @type {number} */ speedCmS) => {
  const w = walk(fps, speedCmS), place = takeOffPlace(w.ankX, w.tMs, w.take);
  return assessWalkUp({ ankX: w.ankX, tMs: w.tMs, takeIdx: w.take, startAnkX: place, dir: 1, cmPerPx: CM });
};

describe("the take-off place is the ankle in the last moments before take-off, whatever the frame rate", () => {
  it("is the median of the frames within BJ_TAKEOFF_PLACE_MS before take-off (250 ms): 3 frames at 15 fps, 2 at 10 fps, and at least the frame just before", () => {
    expect(BJ_TAKEOFF_PLACE_MS).toBe(250);
    const x = [0, 10, 20, 30, 40, 50, 60, 70], t15 = x.map((_, i) => i * (1000 / 15));
    expect(takeOffPlace(x, t15, 7)).toBe(50);      // frames 6, 5, 4 are within 250 ms of frame 7 (67, 133, 200 ms before; frame 3 is 267 ms before): median of 60, 50, 40
    const t10 = x.map((_, i) => i * 100);
    expect(takeOffPlace(x, t10, 7)).toBe(55);      // frames 6 and 5 (100 and 200 ms before): median 55
  });
  it("with a gap in the recording and no frame within the window, it is the frame just before take-off; at the first frame it is that frame", () => {
    expect(takeOffPlace([5, 9], [0, 2000], 1)).toBe(5);
    expect(takeOffPlace([5], [0], 0)).toBe(5);
  });
});

describe("a walk-up (1 m/s toward the line, then the jump) is the foul at every analysis frame rate", () => {
  for (const fps of [10, 12, 15, 30]) {
    it(`at ${fps} fps: foul with a move of more than 25 cm`, () => {
      const r = judge(fps, 100);
      expect(r.state, JSON.stringify(r)).toBe("foul");
      expect(r.cm).toBeGreaterThan(25);
    });
  }
  it("the old place (the median of the 12 frames before take-off) missed the 1 m/s walk-up at 10 fps: that is what this fixes", () => {
    const w = walk(10, 100), old = (() => { const v = w.ankX.slice(w.take - 12, w.take).sort((a, b) => a - b); return 0.5 * (v[5] + v[6]); })();
    expect(assessWalkUp({ ankX: w.ankX, tMs: w.tMs, takeIdx: w.take, startAnkX: old, dir: 1, cmPerPx: CM }).state).not.toBe("foul");
  });
  it("standing still on the spot is not a walk-up at any frame rate", () => {
    for (const fps of [10, 15, 30]) expect(judge(fps, 0).state, `fps ${fps}`).toBe("none");
  });
  it("a slow shuffle of 10 cm/s is at most amber, never a foul", () => {
    for (const fps of [10, 15, 30]) expect(["none", "unsure"], `fps ${fps}`).toContain(judge(fps, 10).state);
    expect(judge(15, 10).state).not.toBe("foul");
  });
});

describe("the step back after landing is measured from the landing position, not from the end of the settle (CTO T2)", () => {
  const frames = (/** @type {number} */ fps, /** @type {(sinceLandMs: number) => number} */ xAt) => {
    const n = Math.round(4 * fps), land = Math.round(1 * fps), tMs = Array.from({ length: n }, (_, i) => (i * 1000) / fps);
    return { land, tMs, ankX: tMs.map((t, i) => (i < land ? 800 : xAt(t - tMs[land]))) };
  };
  it("a forward balance step right after landing (the foot slides 25 cm forward, then stays) is not a step back", () => {
    const f = frames(30, s => 1000 + Math.min(s, 300) / 300 * 25 / CM);
    const r = assessStepBack({ ankX: f.ankX, tMs: f.tMs, landIdx: f.land, dir: 1, cmPerPx: CM });
    expect(["none"]).toContain(r.state);
  });
  it("a real step back of 20 cm held through the window is still the foul, with the reference at the landing frames", () => {
    const f = frames(30, s => 1000 - (s > 200 ? 20 / CM : 0));
    expect(assessStepBack({ ankX: f.ankX, tMs: f.tMs, landIdx: f.land, dir: 1, cmPerPx: CM }).state).toBe("foul");
  });
});
