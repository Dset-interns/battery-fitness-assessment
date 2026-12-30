// Faults found with virtual athletes on 27 Dec 2026 (tools/validation/virtual/findings.json): one small case for
// each. Made-up numbers and drawn shapes only.
import { describe, it, expect } from "vitest";
import { findFingertip } from "@src/tests/sit-reach/fingertip.js";
import { readFlight, ontoTape } from "@src/tests/ball-throw/measure.js";
import { leftPicture, flightOf, lateStepBack } from "@src/tests/broad-jump/measure.js";
import { enduranceAnalyze } from "@src/tests/run-800m/measure.js";
import { newSitUpCount, stepSitUpCount } from "@src/tests/sit-ups/counter.js";
import { heightAttemptResult } from "@src/tests/height/result.js";
import { weightKg, weightUnusual } from "@src/tests/weight/entry.js";
import { lapsAt, motionFrames } from "../../helpers/gen.js";
import { analyzeJump } from "@src/tests/vertical-jump/analysis.js";

describe("sit and reach: the fingertip", () => {
  const W = 640,
    H = 360,
    u = { x: 1, y: 0 },
    leg = {
      hip: { x: 60, y: 300 },
      knee: { x: 230, y: 300 },
      ankle: { x: 400, y: 300 },
      heel: { x: 410, y: 310 },
      toe: { x: 410, y: 240 },
    };
  /** An outline of filled boxes [x0, y0, x1, y1]. @param {number[][]} boxes */
  const outline = boxes => {
    const data = new Uint8Array(W * H);
    for (const [a, b, c, d] of boxes) for (let y = b; y < d; y++) data.fill(1, y * W + a, y * W + c);
    return { data, w: W, h: H, thr: 0.5 };
  };
  it("in the open the tip is where the outline of the hand ends", () => {
    const t = findFingertip(outline([[440, 190, 540, 206]]), W, H, {
      ...leg,
      wrist: { x: 460, y: 198 },
      knuckle: { x: 500, y: 198 },
      u,
    });
    expect(t.source).toBe("mask");
    expect(t.x).toBeGreaterThan(536);
    expect(t.x).toBeLessThanOrEqual(541);
  });
  it("a hand over the shin is estimated: the outline of the leg is not a finger", () => {
    const t = findFingertip(outline([[60, 280, 420, 320]]), W, H, {
      ...leg,
      wrist: { x: 200, y: 296 },
      knuckle: { x: 240, y: 296 },
      u,
    });
    expect(t.source).toBe("estimated");
    expect(t.x).toBeCloseTo(276, 0);
  });
  it("no outline, or the hand outside it: estimated", () => {
    const p = { ...leg, wrist: { x: 460, y: 198 }, knuckle: { x: 500, y: 198 }, u };
    expect(findFingertip(null, W, H, p).source).toBe("estimated");
    expect(findFingertip(outline([]), W, H, p).source).toBe("estimated");
  });
});

describe("ball: the size of a metre from its own fall", () => {
  /** Thrown from 2 m, seen with `perM` frame widths in a metre, bounces. @param {number} perM @param {number} fps */
  const throwAt = (perM, fps) => {
    const p = [];
    const vy = 5,
      vx = 5,
      tf = (vy + Math.sqrt(vy * vy + 2 * 9.81 * 2)) / 9.81;
    for (let i = 0; i / fps < tf + 0.25; i++) {
      const t = i / fps,
        s = t - tf,
        h = t < tf ? 2 + vy * t - 4.905 * t * t : 1.4 * s - 4.905 * s * s;
      p.push({ t: 1000 * t, x: 0.1 + perM * (t < tf ? vx * t : vx * tf + 2 * s), y: 0.8 - perM * h });
    }
    return { p, land: 0.1 + perM * vx * tf };
  };
  it("gives the scale and the landing, also at 60 pictures a second, where the ball seems to stand still at the top", () => {
    for (const fps of [30, 60]) {
      const { p, land } = throwAt(0.08, fps),
        f = readFlight(p, 0.04);
      expect(f, String(fps)).not.toBeNull();
      expect(/** @type {any} */ (f).perM).toBeCloseTo(0.08, 3);
      expect(/** @type {any} */ (f).x).toBeCloseTo(land, 2);
    }
  });
  it("no bounce seen, or too few points: null, never a guess", () => {
    const { p } = throwAt(0.08, 30);
    expect(readFlight(p.slice(0, 20), 0.04)).toBeNull();
    expect(readFlight(p.slice(-9), 0.04)).toBeNull();
  });
  it("a point at the ball's distance is moved to the tape around the middle of the picture", () => {
    expect(ontoTape(0.5, 1.2)).toBe(0.5);
    expect(ontoTape(0.74, 1.2)).toBeCloseTo(0.7, 9);
  });
});

describe("broad jump", () => {
  const tMs = Array.from({ length: 80 }, (_, i) => i * 50);
  it("feet that reach the edge of the picture have left it; feet well inside have not", () => {
    const at = (/** @type {number} */ x) => tMs.map((_, i) => (i < 20 ? 300 : x));
    expect(leftPicture({ footX: at(1265), tMs, landIdx: 22, dir: 1, frameW: 1280, moving: false })).toBe(true);
    expect(leftPicture({ footX: at(900), tMs, landIdx: 22, dir: 1, frameW: 1280, moving: false })).toBe(false);
  });
  it("steps on the floor before the flight are a run-up; feet apart through the flight are one foot", () => {
    const footY = tMs.map((_, i) => (i >= 20 && i < 30 ? 580 : 600)),
      ankX = tMs.map((_, i) => 100 + 10 * i),
      base = { footY, ankX, takeIdx: 10, landIdx: 30, dir: /** @type {const} */ (1), cmPerPx: 0.5, floorY: 600 };
    const r = flightOf({ ...base, spreadPx: tMs.map(() => 100) });
    expect(r.runCm).toBeCloseTo(45, 6);
    expect(r.spreadCm).toBe(50);
    expect(flightOf({ ...base, takeIdx: 19, spreadPx: tMs.map(() => 10) })).toMatchObject({ runCm: 0, spreadCm: 5 });
  });
  it("falling back late and staying there is found; walking on back to the line is not", () => {
    const f = (/** @type {(ms: number) => number} */ back) =>
      lateStepBack({ ankX: tMs.map(t => 800 - back(t)), tMs, landIdx: 0, dir: 1, cmPerPx: 0.5 });
    expect(f(t => (t > 1800 ? 80 : 0))).toBeCloseTo(40, 0);
    expect(f(t => Math.max(0, t - 1800) * 0.1)).toBe(0);
    expect(f(() => 0)).toBe(0);
  });
});

describe("800 m", () => {
  it("somebody walking past 30 s after the start is not a lap: one lap of 400 m and a walker are not 800 m", () => {
    const lap = lapsAt({ lapSeconds: 90 }),
      at = (/** @type {number} */ t) =>
        Math.abs(t - 32) <= 2 ? { cx: 0.5 + 0.15 * ((t - 32) / 2), active: true } : lap(t);
    expect(
      /** @type {any} */ (
        enduranceAnalyze(/** @type {any} */ (motionFrames({ seconds: 100, at })), { lineX: 0.5, lapM: 400 })
      ).err,
    ).toBe("laps");
    expect(
      /** @type {any} */ (
        enduranceAnalyze(/** @type {any} */ (motionFrames({ seconds: 184, at })), { lineX: 0.5, lapM: 400 })
      ).lapTimes,
    ).toHaveLength(2);
  });
});

describe("sit-ups", () => {
  /**
   * One slow rep at 30 fps after a rest. elbow(torso, t): its height above the floor as a share of the torso.
   * @param {(torso: number, t: number) => number} elbow
   */
  const slow = elbow => {
    let S = newSitUpCount({ windowSec: 45, goMs: 0 });
    for (let i = 0; i < 9 * 30; i++) {
      const t = i / 30,
        w = t < 1 ? 0 : (1 - Math.cos(2 * Math.PI * Math.min(1, (t - 1) / 4))) / 2,
        torsoDeg = 4 + 66 * w;
      S = stepSitUpCount(
        S,
        /** @type {any} */ ({
          postureOk: true,
          t: t * 1000,
          torsoDeg,
          hipDeg: 135 - 80 * w,
          kneeDeg: 80,
          elbowKnee: w > 0.9 ? 0.3 : 0.9,
          wristEar: 0.4,
          elbowY: 600 - 300 * elbow(torsoDeg, t),
          floorY: 600,
          elbowFwd: 0.5,
          heelSeen: true,
          heelButtockPx: 120,
          legPx: 400,
          torsoPx: 300,
        }),
      ).state;
    }
    return S;
  };
  const withBody = (/** @type {number} */ d) => 0.7 * (Math.sin((d * Math.PI) / 180) - 0.07);
  it("a slow rise with the elbows going up with the body is not a push-off, though they are near the floor for many pictures", () => {
    expect(slow(withBody).reps.map(r => r.fouls)).toEqual([[]]);
  });
  it("an elbow that stays while the body rises is a push-off at the same speed", () => {
    expect(slow((d, t) => (t < 3 && d < 45 ? 0.05 : withBody(d))).reps.map(r => r.fouls)).toEqual([["2b-pushoff"]]);
  });
  it("elbows that land a moment after the back count; elbows that never land are the foul 2c", () => {
    expect(slow((d, t) => (t > 3 && t < 4.7 ? 0.4 : withBody(d))).reps.map(r => [r.valid, r.fouls])).toEqual([
      [true, []],
    ]);
    expect(slow((d, t) => (t > 3 ? 0.4 : withBody(d))).reps.map(r => [r.valid, r.fouls])).toEqual([[false, ["2c"]]]);
  });
});

describe("height: the phone", () => {
  const frame = {
    postureOk: true,
    cm: 150,
    cmPerPx: 0.25,
    bodyPx: 600,
    estDistM: 2.5,
    calibMethod: "a4",
    vertexSource: "segmentation_mask",
    vertexY: 300,
    vertexEstimateY: 302,
    headRoll: 1,
    eyesSeen: true,
    postureVerified: true,
  };
  const R = (/** @type {any} */ tilt) =>
    /** @type {any} */ (
      heightAttemptResult(
        Array.from({ length: 20 }, () => ({ ...frame })),
        { buildId: "t", tilt },
      )
    );
  it("green when upright; amber with a reason when it leans or gives no tilt", () => {
    const say = (/** @type {any} */ tilt) => {
      const r = R(tilt);
      return [r.confidence, r.reasons.map((/** @type {any} */ x) => x.code)];
    };
    expect(say({ pitchUp: 1, roll: 0.5 })).toEqual(["GREEN", []]);
    expect(say({ pitchUp: 1, roll: 8 })).toEqual(["AMBER", ["PHONE_LEANS"]]);
    expect(say({ pitchUp: 12, roll: 0 })).toEqual(["AMBER", ["PHONE_LEANS"]]);
    expect(say(null)).toEqual(["AMBER", ["PHONE_TILT_UNKNOWN"]]);
  });
});

describe("weight: a slip of the finger", () => {
  it("6 or 600 kg is asked about, 45 is not; Hindi digits are read", () => {
    expect([6, 600, 45].map(weightUnusual)).toEqual([true, true, false]);
    expect(weightKg("४५")).toBe(45);
  });
});

describe("vertical jump: things that are not a jump", () => {
  /**
   * Reach for 2 s, `air` ms up, then standing.
   * @param {{air?: number, elbow?: number, moveX?: number, floorAfter?: number}} o
   */
  const clip = ({ air = 600, elbow = 175, moveX = 0, floorAfter = 0 } = {}) =>
    Array.from({ length: Math.ceil((3400 + air) / (100 / 3)) }, (_, i) => {
      const t = (i * 100) / 3,
        up = t >= 2000 && t < 2000 + air,
        k = up ? Math.sin((Math.PI * (t - 2000)) / air) : 0,
        after = t >= 2000 + air;
      return {
        t,
        camY: 0,
        s: /** @type {any} */ ({
          present: true,
          sideOn: true,
          sideRatio: 0.1,
          armUp: true,
          tipY: 400 - 220 * k,
          heelRaisePx: 2,
          footY: 1000 - 220 * k - (after ? floorAfter : 0),
          bodyPx: 660,
          hipX: 500 + (after ? moveX : 0),
          hipY: 600,
          elbowDeg: elbow,
        }),
      };
    });
  const code = (/** @type {any} */ o) => {
    const r = /** @type {any} */ (analyzeJump(clip(o), { cmPerPx: 0.2, scaleTapped: true, refHeightCm: 170 }));
    return r.ok ? "ok" : r.code;
  };
  it("a normal jump passes; a flight nobody can jump, a bent arm and landing on a step are refused", () => {
    expect(code({})).toBe("ok");
    expect(code({ air: 1000 })).toBe("VJ_NOT_A_JUMP");
    expect(code({ elbow: 110 })).toBe("VJ_ARM_BENT");
    expect(code({ floorAfter: 100 })).not.toBe("ok");
  });
});
