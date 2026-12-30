// Sit and Reach measurement (src/tests/sit-reach/measure.js): the geometry of each rule check, the bounce and speed
// readings, the hold finder and the
// scorer. Pure functions on synthetic numbers. The handbook sentence for each check is quoted in the test name.
import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { scoreSitReach } from "@src/tests/sit-reach/score.js";
import {
  readings,
  TOES_UP_MIN_DEG,
  TOES_NOT_UP_BELOW_DEG,
  PALM_TILT_OK_MAX,
  PALM_TILT_REJECT_AT,
  SUDDEN_MAX_SPEED_CM_S,
} from "@src/tests/sit-reach/measure.js";
import {
  footElevationDeg,
  heelGapCm,
  fingertipOffsetCm,
  palmTiltRatio,
  countBounces,
  peakForwardSpeed,
  sitReachBestHold,
  BOUNCE_MIN_AMPLITUDE_CM,
} from "@src/tests/sit-reach/checks.js";
import { sitReachRules } from "@src/protocol/sitReach.js";
import { good, slowReach } from "../../helpers/sitReachFrames.js";

const RIGHT = { x: 1, y: 0 },
  LEFT = { x: -1, y: 0 };

describe('toes: "with the toes pointing upwards"', () => {
  it("a foot standing upright reads 90 degrees, flat 0, toes down negative", () => {
    expect(footElevationDeg({ x: 100, y: 200 }, { x: 100, y: 150 }, RIGHT)).toBeCloseTo(90, 5);
    expect(footElevationDeg({ x: 100, y: 200 }, { x: 150, y: 200 }, RIGHT)).toBeCloseTo(0, 5);
    expect(footElevationDeg({ x: 100, y: 200 }, { x: 150, y: 250 }, RIGHT)).toBeCloseTo(-45, 5);
    expect(footElevationDeg({ x: 100, y: 200 }, { x: 150, y: 150 }, RIGHT)).toBeCloseTo(45, 5);
  });
  it("does not depend on which way the athlete faces (the camera may be on either side)", () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0, max: 400, noNaN: true }),
        fc.double({ min: 0, max: 400, noNaN: true }),
        fc.double({ min: -300, max: 300, noNaN: true }),
        (hx, hy, dy) => {
          const heel = { x: hx, y: hy },
            toeR = { x: hx + 40, y: hy - dy },
            toeL = { x: hx - 40, y: hy - dy };
          expect(footElevationDeg(heel, toeR, RIGHT)).toBeCloseTo(footElevationDeg(heel, toeL, LEFT), 6);
        },
      ),
    );
  });
  it("is between -90 and 90 whatever the points", () => {
    fc.assert(
      fc.property(
        fc.double({ min: -500, max: 500, noNaN: true }),
        fc.double({ min: -500, max: 500, noNaN: true }),
        (dx, dy) => {
          const e = footElevationDeg({ x: 0, y: 0 }, { x: dx, y: dy }, RIGHT);
          expect(e).toBeGreaterThanOrEqual(-90 - 1e-9);
          expect(e).toBeLessThanOrEqual(90 + 1e-9);
        },
      ),
    );
  });
  it("the two limits are ordered: rejected below, clear above", () => {
    expect(TOES_NOT_UP_BELOW_DEG).toBeLessThan(TOES_UP_MIN_DEG);
  });
});

describe('heels: "approximately 30 cm apart" and hands: "fingertips aligned"', () => {
  it("heel gap is the distance between the two heel points in cm", () => {
    expect(heelGapCm({ x: 0, y: 0 }, { x: 30, y: 40 }, 0.5)).toBeCloseTo(25, 6);
  });
  it("fingertip offset is the distance along the leg axis only", () => {
    expect(fingertipOffsetCm({ x: 100, y: 50 }, { x: 80, y: 90 }, RIGHT, 0.25)).toBeCloseTo(5, 6);
    expect(fingertipOffsetCm({ x: 100, y: 50 }, { x: 100, y: 190 }, RIGHT, 0.25)).toBeCloseTo(0, 6);
  });
  it("fingertip offset is symmetric and never negative", () => {
    fc.assert(
      fc.property(
        fc.double({ min: -500, max: 500, noNaN: true }),
        fc.double({ min: -500, max: 500, noNaN: true }),
        (a, b) => {
          const x = fingertipOffsetCm({ x: a, y: 0 }, { x: b, y: 7 }, RIGHT, 0.3),
            y = fingertipOffsetCm({ x: b, y: 7 }, { x: a, y: 0 }, RIGHT, 0.3);
          expect(x).toBeCloseTo(y, 9);
          expect(x).toBeGreaterThanOrEqual(0);
        },
      ),
    );
  });
});

describe('palms: "with the palms facing downwards"', () => {
  const wrist = { x: 0, y: 0 },
    tip = { x: 100, y: 0 };
  it("thumb and little finger at the same height (a flat hand seen from the side) read 0", () => {
    expect(palmTiltRatio({ x: 50, y: 5 }, { x: 55, y: 5 }, wrist, tip, RIGHT)).toBeCloseTo(0, 9);
  });
  it("a hand on its edge (thumb 40 px above the little finger, hand 100 px long) reads 0.4", () => {
    expect(palmTiltRatio({ x: 50, y: -40 }, { x: 50, y: 0 }, wrist, tip, RIGHT)).toBeCloseTo(0.4, 9);
  });
  it("no hand length (wrist on the fingertip) is not readable: null", () => {
    expect(palmTiltRatio({ x: 1, y: 1 }, { x: 2, y: 2 }, wrist, wrist, RIGHT)).toBeNull();
  });
  it("the limits are ordered", () => {
    expect(PALM_TILT_OK_MAX).toBeLessThan(PALM_TILT_REJECT_AT);
  });
});

describe('bouncing and sudden movement: "Bouncing or sudden forward movements are not permitted"', () => {
  const ts = (/** @type {number} */ n, step = 33) => Array.from({ length: n }, (_, i) => i * step);
  it("a steady rise has no bounce and its speed is its slope", () => {
    const t = ts(90),
      r = t.map(x => x * 0.01); // 10 cm per second
    expect(countBounces(t, r).cycles).toBe(0);
    expect(peakForwardSpeed(t, r)).toBeCloseTo(10, 3);
  });
  it("three swings of 7 cm each 0.8 s are three bounce cycles", () => {
    const t = ts(150),
      r = t.map(x => (x < 400 ? 10 : 10 - 3.5 * (1 - Math.cos(((x - 400) / 800) * 2 * Math.PI))));
    expect(countBounces(t, r).cycles).toBeGreaterThanOrEqual(2);
  });
  it("noise smaller than the bounce amplitude is not a bounce", () => {
    const t = ts(150),
      r = t.map((_, i) => 10 + BOUNCE_MIN_AMPLITUDE_CM * 0.4 * (i % 2 ? 1 : -1));
    expect(countBounces(t, r).cycles).toBe(0);
  });
  it("slow swings (a hesitation every 3 s) are not bounces", () => {
    const t = ts(300),
      r = t.map(x => 10 - 3.5 * (1 - Math.cos((x / 3000) * 2 * Math.PI)));
    expect(countBounces(t, r).cycles).toBe(0);
  });
  it("a backward movement is not a sudden FORWARD movement", () => {
    const t = ts(30),
      r = t.map((_, i) => 30 - i * 3);
    expect(peakForwardSpeed(t, r)).toBeLessThanOrEqual(0);
  });
  it("too few points give no speed and no bounces", () => {
    expect(countBounces([0], [1]).cycles).toBe(0);
    expect(peakForwardSpeed([0], [1])).toBe(0);
  });
  it("the sudden-movement limit is a speed far above a slow reach (27 cm in 3 s is 9 cm/s)", () => {
    expect(SUDDEN_MAX_SPEED_CM_S).toBeGreaterThan((27 / 3) * 3);
  });
});

describe('hold: "holds the maximum reaching position for 2 seconds"', () => {
  it("a hold shorter than the rule's 2 s is not found; one of 2.5 s is", () => {
    const t = Array.from({ length: 76 }, (_, i) => i * 33),
      v = t.map(() => 20),
      use = t.map(() => true);
    expect(sitReachBestHold(t.slice(0, 55), v.slice(0, 55), use.slice(0, 55))).toBeNull();
    expect(sitReachBestHold(t, v, use)?.value).toBe(20);
  });
});

describe('score: the tape runs "from 0 cm to 53 cm"', () => {
  const rules = sitReachRules("KHOJ_2026");
  const ctx = { hasReference: true, zeroMarkCm: 23, rules, setupConfirmed: true };
  it("never gives a value above the 53 cm end, whatever the reach", () => {
    fc.assert(
      fc.property(fc.double({ min: -10, max: 90, noNaN: true }), peak => {
        const r = scoreSitReach(good({ reach: slowReach(peak) }), ctx);
        if ("reject" in r) return;
        expect(r.value).toBeLessThanOrEqual(53);
      }),
      { numRuns: 60 },
    );
  });
  it("inside the tape the value is 23 + the reach past the heel line (within the 0.5 cm jitter of the hold)", () => {
    fc.assert(
      fc.property(fc.double({ min: -8, max: 28, noNaN: true }), peak => {
        const r = scoreSitReach(good({ reach: slowReach(peak) }), ctx);
        if ("reject" in r) return;
        expect(Math.abs(r.value - (23 + peak))).toBeLessThan(0.5);
      }),
      { numRuns: 60 },
    );
  });
  it("a green result has no reasons, and any reason makes it amber", () => {
    const g = scoreSitReach(good(), ctx);
    if ("reject" in g) throw new Error("rejected");
    expect([g.confidence, g.reasons.length]).toEqual(["GREEN", 0]);
    const a = scoreSitReach(good({ palm: null }), ctx);
    if ("reject" in a) throw new Error("rejected");
    expect(a.confidence).toBe("AMBER");
    expect(a.reasons.length).toBeGreaterThan(0);
  });
});

// "A check that cannot be done is amber" (rule of this job). Each check is read in a share of the frames of the hold;
// the verdict rests on
// SITREACH_MIN_CHECK_SHARE (50% of the hold) and SITREACH_MIN_CHECK_FRAMES (3 readings).
describe("a check that cannot be done is amber: the share and the count of readings that make a check verified", () => {
  const rules = sitReachRules("KHOJ_2026");
  const ctx = { hasReference: true, zeroMarkCm: 23, rules, setupConfirmed: true };
  /**
   * Frames where `key` is read (the value `val`) in the first `share` of the frames after the 3 s ramp, and null
   * (not read) in the rest.
   */
  const readIn = (
    /** @type {string} */ key,
    /** @type {unknown} */ val,
    /** @type {number} */ share,
    /** @type {unknown} */ unread = null,
  ) => {
    const f = good();
    const late = f.filter(x => x.t >= 3000),
      keep = Math.round(late.length * share);
    late.forEach((x, i) => {
      /** @type {any} */ (x)[key] = i < keep ? val : unread;
    });
    return f;
  };
  const outcome = (/** @type {any[]} */ frames) => {
    const r = /** @type {any} */ (scoreSitReach(frames, ctx));
    return "reject" in r
      ? ["REJECT", r.reject.code]
      : [r.confidence, r.reasons.map((/** @type {{code: string}} */ x) => x.code)];
  };
  const CHECKS = [
    ["the wrists (one hand over the other)", "handAsymmetryCm", 1, "SITREACH_HANDS_UNVERIFIED", null],
    ["the fingertips", "fingertipOffsetCm", 1, "SITREACH_HANDS_UNVERIFIED", null],
    ["the palms", "palmTiltRatio", 0.05, "SITREACH_PALMS_UNVERIFIED", null],
    ["the toes", "footElevationDeg", 80, "SITREACH_TOES_UNVERIFIED", null],
    ["the far knee", "otherKneeSeen", true, "SITREACH_KNEE_UNVERIFIED", false],
    ["the heel line", "heelLineSeen", true, "SITREACH_HEEL_LINE_UNVERIFIED", false],
  ];
  for (const [name, key, ok, code, unread] of CHECKS) {
    it(`${name} read in 30% of the held frames is not verified: amber ${code}`, () => {
      expect(outcome(readIn(String(key), ok, 0.3, unread))).toEqual(["AMBER", [code]]);
    });
    it(`${name} read in 70% of the held frames is verified: green when the reading is good`, () => {
      expect(outcome(readIn(String(key), ok, 0.7, unread))).toEqual(["GREEN", []]);
    });
  }
  it("a bad reading seen in only 30% of the hold does not reject (it is not verified): amber, never red", () => {
    expect(outcome(readIn("handAsymmetryCm", 9, 0.3))).toEqual(["AMBER", ["SITREACH_HANDS_UNVERIFIED"]]);
    expect(outcome(readIn("fingertipOffsetCm", 8, 0.3))).toEqual(["AMBER", ["SITREACH_HANDS_UNVERIFIED"]]);
    expect(outcome(readIn("footElevationDeg", 20, 0.3))).toEqual(["AMBER", ["SITREACH_TOES_UNVERIFIED"]]);
    expect(outcome(readIn("heelGapCm", 60, 0.3))[0]).not.toBe("REJECT");
  });
  it("the same bad reading seen in 70% of the hold is a verified violation: rejected", () => {
    expect(outcome(readIn("handAsymmetryCm", 9, 0.7))).toEqual(["REJECT", "SITREACH_UNEVEN_REACH"]);
    expect(outcome(readIn("fingertipOffsetCm", 8, 0.7))).toEqual(["REJECT", "SITREACH_FINGERTIPS_NOT_ALIGNED"]);
    expect(outcome(readIn("footElevationDeg", 20, 0.7))).toEqual(["REJECT", "SITREACH_TOES_NOT_UP"]);
    expect(outcome(readIn("heelGapCm", 60, 0.7))).toEqual(["REJECT", "SITREACH_HEELS_TOO_WIDE"]);
  });
  it("wrists not read at all in the hold: amber, not green (the old code passed this silently)", () => {
    expect(outcome(readIn("handAsymmetryCm", 1, 0))).toEqual(["AMBER", ["SITREACH_HANDS_UNVERIFIED"]]);
  });
  /** @param {number} n frames of which the first `read` have a palm reading */
  const palmFrames = (n, read = n) =>
    good()
      .slice(0, n)
      .map((f, i) => ({ ...f, palmTiltRatio: i < read ? 0.05 : null }));
  const palm = (/** @type {import("@src/tests/sit-reach/measure.js").SitReachFrame[]} */ fr) =>
    readings(fr, f => f.palmTiltRatio).enough;
  it("a check read in fewer than 3 frames is not verified even when every frame of the hold has it", () => {
    expect(palm(palmFrames(2)), "2 of 2 frames").toBe(false);
    expect(palm(palmFrames(3)), "3 of 3 frames").toBe(true);
  });
  it("a check read in under half of the frames is not verified even with 3 or more readings", () => {
    expect(palm(palmFrames(10, 4)), "4 of 10").toBe(false);
    expect(palm(palmFrames(10, 5)), "5 of 10").toBe(true);
  });
});
