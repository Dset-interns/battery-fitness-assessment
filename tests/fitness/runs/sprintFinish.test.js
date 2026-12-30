// The hybrid finish (ruling C48): the clock stops when the torso midpoint crosses the finish line, read from the pose
// only close to the
// approximate crossing the motion analyser found. Synthetic runners with a known true torso crossing; no camera, no
// footage.
import { describe, it, expect } from "vitest";
import fc from "fast-check";
import {
  torsoMidX,
  pickAthleteByMotion,
  wantPose,
  torsoCrossing,
  refineFinish,
  POSE_WINDOW_MS,
  POSE_MAX_GAP_MS,
  POSE_MAX_DISAGREE_MS,
  FINISH_REASONS,
} from "@src/tests/shared/runFinish.js";
import { sprintAnalyze } from "@src/tests/sprint-30m/measure.js";
import { shuttleAnalyze } from "@src/tests/shuttle/measure.js";
import { motionFrames, shuttleAt, withPose, linearTorso, overrunAt } from "../../helpers/gen.js";
import { ok, crossed } from "../../helpers/narrow.js";

const LINES = { startX: 0.1, finishX: 0.9 };
const T0 = 2,
  T = 5,
  TRUE_FINISH_MS = (T0 + T) * 1000; // the torso is exactly on the finish line at 7.000 s
const FRAME = 1000 / 30;
// The motion centre leads the torso: the swinging arms and the forward leg are ahead of it. 0.02 of the frame is
// 0.125 s at this speed.
const LEAD = 0.02;
/** @param {{ seconds?: number }} [o] */
const motionRun = (o = {}) => motionFrames({ seconds: 10, at: overrunAt({ t0: T0, T, lead: LEAD }), ...o });
const torso = linearTorso({ t0: T0, T });
/**
 * 33 landmarks, all at the middle of the frame and visible; `o` overrides some by index.
 * @param {Record<number, { x?: number, visibility?: number }>} [o]
 */
const lm = (o = {}) => {
  const a = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0.9 }));
  for (const [i, v] of Object.entries(o)) a[+i] = { ...a[+i], ...v };
  return a;
};

describe("torsoMidX", () => {
  it("is the middle of the shoulder centre and the hip centre", () => {
    const p = lm({ 11: { x: 0.4 }, 12: { x: 0.44 }, 23: { x: 0.5 }, 24: { x: 0.54 } });
    expect(torsoMidX(p)).toBeCloseTo((0.42 + 0.52) / 2, 12);
  });
  it("uses the visible one of a pair when the other is hidden", () => {
    const p = lm({ 11: { x: 0.4 }, 12: { x: 0.9, visibility: 0.1 }, 23: { x: 0.6 }, 24: { x: 0.6 } });
    expect(torsoMidX(p)).toBeCloseTo(0.5, 12);
  });
  it("is null when both shoulders, or both hips, are not visible, and for no landmarks", () => {
    expect(torsoMidX(lm({ 11: { visibility: 0.2 }, 12: { visibility: 0.2 } }))).toBeNull();
    expect(torsoMidX(lm({ 23: { visibility: 0.2 }, 24: { visibility: 0.2 } }))).toBeNull();
    expect(torsoMidX(null)).toBeNull();
    expect(torsoMidX([])).toBeNull();
  });
  it("ignores a landmark with a non-finite x", () => {
    expect(torsoMidX(lm({ 11: { x: NaN }, 12: { x: 0.4 } }))).not.toBeNaN();
  });
});

describe("pickAthleteByMotion", () => {
  it("picks the person whose torso is nearest the motion centre, not the first one", () => {
    const standing = lm({ 11: { x: 0.2 }, 12: { x: 0.2 }, 23: { x: 0.2 }, 24: { x: 0.2 } }),
      runner = lm({ 11: { x: 0.7 }, 12: { x: 0.7 }, 23: { x: 0.7 }, 24: { x: 0.7 } });
    expect(pickAthleteByMotion([standing, runner], 0.72)).toBe(1);
    expect(pickAthleteByMotion([standing, runner], 0.18)).toBe(0);
  });
  it("skips people without a usable torso, and gives -1 when nobody has one", () => {
    const hidden = lm({ 11: { visibility: 0 }, 12: { visibility: 0 } });
    expect(pickAthleteByMotion([hidden, lm()], 0.5)).toBe(1);
    expect(pickAthleteByMotion([hidden], 0.5)).toBe(-1);
    expect(pickAthleteByMotion([], 0.5)).toBe(-1);
    expect(pickAthleteByMotion(undefined, 0.5)).toBe(-1);
  });
});

describe("wantPose (when the live loop reads the pose)", () => {
  /** @param {number[]} cxs @param {number} [dt] */
  const at = (cxs, dt = 33) => cxs.map((cx, i) => ({ t: i * dt, cx }));
  it("is off while the runner is far from the line", () => {
    expect(wantPose(at([0.3, 0.31, 0.32, 0.33, 0.34]), 0.9, 1)).toBe(false);
  });
  it("is on when the runner will reach the line within the lead time", () => {
    // 0.16/s: 0.0053 per 33 ms. At 0.84 the line is 0.06 away: 0.375 s.
    expect(wantPose(at([0.8347, 0.84, 0.8453, 0.8506, 0.856].map(x => x - 0.0)), 0.9, 1)).toBe(true);
  });
  it("stays on for the trail time after the line, and goes off after it", () => {
    expect(wantPose(at([0.905, 0.91, 0.915, 0.92, 0.925]), 0.9, 1)).toBe(true);
    expect(wantPose(at([0.98, 0.985, 0.99, 0.995, 1.0]), 0.9, 1)).toBe(false);
  });
  it("is off when the runner moves away from the line, or stands still, or has too few frames", () => {
    expect(wantPose(at([0.5, 0.49, 0.48, 0.47, 0.46]), 0.9, 1)).toBe(false);
    expect(wantPose(at([0.8, 0.8, 0.8, 0.8, 0.8]), 0.9, 1)).toBe(false);
    expect(wantPose(at([0.8, 0.81]), 0.9, 1)).toBe(false);
    expect(wantPose([], 0.9, 1)).toBe(false);
  });
  it("works for a run towards smaller x", () => {
    expect(wantPose(at([0.1653, 0.16, 0.1547, 0.1494, 0.144]), 0.1, -1)).toBe(true);
  });
  it("ignores frames with no motion centre", () => {
    const fr = [
      { t: 0, cx: null },
      ...at([0.8347, 0.84, 0.8453, 0.8506, 0.856]).map(f => ({ ...f, t: f.t + 33 })),
      { t: 300, cx: null },
    ];
    expect(wantPose(fr, 0.9, 1)).toBe(true);
  });
});

describe("torsoCrossing", () => {
  /** @param {Array<[number, number]>} pts */
  const fr = pts => pts.map(([t, tx]) => ({ t, tx }));
  it("interpolates the crossing between the two frames that bracket it", () => {
    const r = torsoCrossing(
      fr([
        [6900, 0.89],
        [6933, 0.8953],
        [6967, 0.9006],
        [7000, 0.906],
      ]),
      0.9,
      1,
      6950,
    );
    expect(crossed(r).t).toBeCloseTo(6933 + (34 * (0.9 - 0.8953)) / (0.9006 - 0.8953), 3);
  });
  it("reads a run towards smaller x", () => {
    expect(
      crossed(
        torsoCrossing(
          fr([
            [0, 0.12],
            [100, 0.09],
          ]),
          0.1,
          -1,
          50,
        ),
      ).t,
    ).toBeCloseTo(66.667, 2);
  });
  it("gives NO_POSE when no frame carries a torso, and TOO_FEW for one", () => {
    expect(torsoCrossing([{ t: 0 }, { t: 33 }], 0.9, 1, 0).reason).toBe(FINISH_REASONS.NO_POSE);
    expect(torsoCrossing(fr([[0, 0.89]]), 0.9, 1, 0).reason).toBe(FINISH_REASONS.TOO_FEW);
  });
  it("gives NO_CROSSING when the torso stays on one side", () => {
    expect(
      torsoCrossing(
        fr([
          [0, 0.8],
          [33, 0.81],
          [66, 0.82],
        ]),
        0.9,
        1,
        33,
      ).reason,
    ).toBe(FINISH_REASONS.NO_CROSSING);
    expect(
      torsoCrossing(
        fr([
          [0, 0.95],
          [33, 0.96],
        ]),
        0.9,
        1,
        33,
      ).reason,
    ).toBe(FINISH_REASONS.NO_CROSSING);
  });
  it("does not trust a crossing between frames further apart than the limit", () => {
    expect(
      torsoCrossing(
        fr([
          [0, 0.85],
          [POSE_MAX_GAP_MS + 50, 0.95],
        ]),
        0.9,
        1,
        100,
      ).reason,
    ).toBe(FINISH_REASONS.GAP);
    expect(
      crossed(
        torsoCrossing(
          fr([
            [0, 0.85],
            [POSE_MAX_GAP_MS, 0.95],
          ]),
          0.9,
          1,
          100,
        ),
      ).t,
    ).toBeCloseTo(POSE_MAX_GAP_MS / 2, 6);
  });
  it("ignores a crossing that is undone on the next frame (a jittery detection)", () => {
    const r = torsoCrossing(
      fr([
        [0, 0.89],
        [33, 0.905],
        [66, 0.895],
        [100, 0.9],
        [133, 0.91],
      ]),
      0.9,
      1,
      66,
    );
    expect(crossed(r).t).toBeGreaterThan(66);
  });
  it("reads only frames near the approximate crossing", () => {
    expect(
      torsoCrossing(
        fr([
          [0, 0.89],
          [33, 0.91],
        ]),
        0.9,
        1,
        POSE_WINDOW_MS + POSE_MAX_GAP_MS + 1000,
      ).reason,
    ).toBe(FINISH_REASONS.NO_POSE);
  });
});

describe("refineFinish", () => {
  it("uses the pose when it agrees with the motion estimate", () => {
    const f = withPose(motionRun(), { torsoAt: torso, from: 6000, to: 8000 });
    const r = refineFinish(f, 0.9, 1, TRUE_FINISH_MS - 125);
    expect(r.source).toBe("pose");
    expect(r.reason).toBeNull();
    expect(r.deltaMs).toBeCloseTo(125, -1);
  });
  it("falls back to the motion time, with the reason, when the pose was not read", () => {
    const r = refineFinish(motionRun(), 0.9, 1, 6875);
    expect(r).toMatchObject({ finishT: 6875, source: "motion", reason: FINISH_REASONS.NO_POSE });
  });
  it("does not believe a pose crossing far from the motion crossing", () => {
    const f = withPose(motionRun(), { torsoAt: torso, from: 6000, to: 8000 });
    const r = refineFinish(f, 0.9, 1, TRUE_FINISH_MS - POSE_MAX_DISAGREE_MS - 50);
    expect(r.source).toBe("motion");
    expect(r.reason).toBeDefined();
  });
});

describe("sprintAnalyze with the pose (30 m)", () => {
  /** @param {{ from?: number, to?: number, every?: number, jitter?: number }} [o] */
  const run = (o = {}) =>
    ok(sprintAnalyze(withPose(motionRun(), { torsoAt: torso, from: 6200, to: 7700, ...o }), LINES));
  it("stops the clock when the torso crosses the line: within one frame of the true time, and not at the motion centre's earlier crossing", () => {
    const r = run();
    expect(r.err).toBeUndefined();
    expect(r.finishSource).toBe("pose");
    expect(Math.abs(r.finishT - TRUE_FINISH_MS)).toBeLessThan(FRAME);
    expect(r.motionFinishT).toBeLessThan(r.finishT - 80); // the motion centre was about 0.125 s early
    expect(Math.abs(r.time - T)).toBeLessThan(0.1);
  });
  it("still reads the time to within a frame when the pose is slow: one frame in four, about 7 per second", () => {
    const r = run({ every: 4 });
    expect(r.finishSource).toBe("pose");
    expect(Math.abs(r.finishT - TRUE_FINISH_MS)).toBeLessThan(FRAME); // the run is at constant speed, so the interpolation is exact
  });
  it("reads a small error in the torso detection as a small error in the time", () => {
    const r = run({ jitter: 0.004 }); // 0.4 percent of the frame is 2.5 cm of the 30 m
    expect(Math.abs(r.finishT - TRUE_FINISH_MS)).toBeLessThan(60);
  });
  it("keeps the start at the first movement", () => {
    const a = run(),
      b = ok(sprintAnalyze(motionRun(), LINES));
    expect(a.startT).toBe(b.startT);
  });
  it("falls back to the motion time with a reason when the pose was never read", () => {
    const r = ok(sprintAnalyze(motionRun(), LINES));
    expect(r.finishSource).toBe("motion");
    expect(r.finishReason).toBe(FINISH_REASONS.NO_POSE);
    expect(r.poseFrames).toBe(0);
    expect(r.finishT).toBe(r.motionFinishT);
  });
  it("falls back when the pose frames stop before the line", () => {
    const r = run({ to: 6700 });
    expect(r.finishSource).toBe("motion");
  });
  it("works for a run towards smaller x", () => {
    const L = { startX: 0.9, finishX: 0.1 };
    const f = motionFrames({ seconds: 10, at: overrunAt({ startX: 0.9, finishX: 0.1, t0: T0, T, lead: -LEAD }) });
    const r = ok(
      sprintAnalyze(
        withPose(f, { torsoAt: linearTorso({ startX: 0.9, finishX: 0.1, t0: T0, T }), from: 6200, to: 7700 }),
        L,
      ),
    );
    expect(r.finishSource).toBe("pose");
    expect(Math.abs(r.finishT - TRUE_FINISH_MS)).toBeLessThan(FRAME);
  });
  it("is within a frame of the truth for any speed and any lead of the motion centre (property)", () => {
    const arb = fc.record({
      T: fc.double({ min: 3.5, max: 9, noNaN: true }),
      lead: fc.double({ min: -0.03, max: 0.03, noNaN: true }),
      every: fc.integer({ min: 1, max: 4 }),
    });
    fc.assert(
      fc.property(arb, ({ T: tt, lead, every }) => {
        const f = motionFrames({ seconds: tt + 5, at: overrunAt({ t0: 2, T: tt, lead }) });
        const truth = (2 + tt) * 1000;
        const r = sprintAnalyze(
          withPose(f, { torsoAt: linearTorso({ t0: 2, T: tt }), from: truth - 900, to: truth + 700, every }),
          LINES,
        );
        return r.err === undefined && r.finishSource === "pose" && Math.abs(r.finishT - truth) < 1.5 * FRAME * every;
      }),
      { numRuns: 60 },
    );
  });
});

describe("shuttleAnalyze with the pose (last crossing of the start line)", () => {
  const legs = [2.7, 2.7, 2.7, 2.7],
    end = (2 + 10.8) * 1000;
  const base = () => motionFrames({ seconds: 17, at: shuttleAt({ legs }) });
  // The true torso: p=0 at the start line at the end of the fourth run; a constant-speed approach over the last leg.
  // After the last run the athlete carries on past the line, as a runner does.
  const torsoShuttle = (/** @type {number} */ t) => {
    const u = t - 2;
    if (u > 10.8) return 0.1 - (0.8 * (u - 10.8)) / 2.7;
    const k = Math.min(3, Math.floor(u / 2.7)),
      f = Math.min(1, Math.max(0, (u - 2.7 * k) / 2.7)),
      p = k % 2 === 0 ? f : 1 - f;
    return 0.1 + 0.8 * p;
  };
  it("stops the clock at the torso's crossing and keeps the four legs adding up to the total", () => {
    const f = withPose(base(), { torsoAt: torsoShuttle, from: end - 900, to: end + 600 });
    const r = ok(shuttleAnalyze(f, LINES));
    expect(r.err).toBeUndefined();
    expect(r.finishSource).toBe("pose");
    expect(Math.abs(r.finishT - end)).toBeLessThan(FRAME);
    expect(r.legs).toHaveLength(4);
    expect(r.legs.reduce((a, b) => a + b, 0)).toBeCloseTo(r.time, 9);
  });
  it("falls back to the motion time without pose frames", () => {
    const r = ok(shuttleAnalyze(base(), LINES));
    expect(r.finishSource).toBe("motion");
    expect(r.finishReason).toBe(FINISH_REASONS.NO_POSE);
  });
});
