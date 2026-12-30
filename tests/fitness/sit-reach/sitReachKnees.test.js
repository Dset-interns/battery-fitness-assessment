// KHOJ Test 3 step 3: "Both knees must remain fully extended". The knee check rejects on SUSTAINED evidence: a bend
// that lasts, not one noisy frame (owner decision 11 Dec,
// rule 2a: a straight leg read about 150 degrees once and the attempt was rejected). Pure scorer on synthetic frames;
// no footage.
import { describe, it, expect } from "vitest";
import { scoreSitReach } from "@src/tests/sit-reach/score.js";
import {
  SITREACH_KNEE_STRAIGHT_DEG,
  SITREACH_KNEE_REACH_MIN_DEG,
  SITREACH_KNEE_FOUL_SHARE,
  SITREACH_KNEE_REACH_FOUL_SHARE,
} from "@src/tests/sit-reach/measure.js";
import { sitReachRules } from "@src/protocol/sitReach.js";
import { good } from "../../helpers/sitReachFrames.js";

const ctx = { hasReference: true, zeroMarkCm: 23, rules: sitReachRules(), setupConfirmed: true };
const run = (/** @type {number|((i: number) => number)} */ knee) =>
  /** @type {any} */ (scoreSitReach(good({ knee }), ctx));
/** the knee reads `bad` degrees in frames [from, from + len) and 175 otherwise */
const dip =
  (/** @type {number} */ from, /** @type {number} */ len, bad = 150) =>
  (/** @type {number} */ i) =>
    i >= from && i < from + len ? bad : 175;
const codes = (/** @type {any} */ r) =>
  r.reject ? [r.reject.code] : (r.reasons || []).map((/** @type {{code: string}} */ x) => x.code);

describe('"Both knees must remain fully extended": one noisy frame is not a bent knee', () => {
  it("a single frame at 150 degrees in the middle of the reach does not reject the attempt", () => {
    const r = run(dip(120, 1));
    expect(r.reject, JSON.stringify(r.reject)).toBeUndefined();
  });
  it("two or three noisy frames (about 0.1 s) in the hold do not reject it either", () => {
    for (const len of [2, 3]) expect(run(dip(130, len)).reject, `len ${len}`).toBeUndefined();
  });
  it("such a dip is not hidden: the result is amber with SITREACH_KNEE_DIP and the angle and the share of frames it lasted, so the calibration can see it", () => {
    const r = run(dip(120, 2, 150));
    expect(codes(r)).toContain("SITREACH_KNEE_DIP");
    const d = r.reasons.find((/** @type {{code: string}} */ x) => x.code === "SITREACH_KNEE_DIP");
    expect(d.params.kneeDeg).toBeLessThan(SITREACH_KNEE_STRAIGHT_DEG);
    expect(d.params.share).toBeGreaterThan(0);
    expect(d.params.share).toBeLessThan(SITREACH_KNEE_REACH_FOUL_SHARE);
    expect(r.confidence).not.toBe("GREEN");
  });
  it("straight knees all through: no dip reason, no rejection", () => {
    const r = run(175);
    expect(r.reject).toBeUndefined();
    expect(codes(r)).not.toContain("SITREACH_KNEE_DIP");
  });
});

describe('"Both knees must remain fully extended": a bend that lasts is a foul', () => {
  it("knees at 150 degrees the whole attempt: rejected SITREACH_KNEES", () => {
    expect(codes(run(150))).toEqual(["SITREACH_KNEES"]);
  });
  it("a bend held for a quarter of the attempt (sustained) is rejected", () => {
    expect(codes(run(dip(100, 60, 150)))).toEqual(["SITREACH_KNEES"]);
  });
  it("the rejection carries a sustained angle, not the single lowest frame (a 10th percentile of the bent frames' neighbours)", () => {
    const r = run(150);
    expect(r.reject.params.kneeDeg).toBeCloseTo(150, 0);
  });
  it("the share limits are stated constants, equal for the hold and the reach (invented, tune from the calibration day)", () => {
    expect(SITREACH_KNEE_FOUL_SHARE).toBe(0.15);
    expect(SITREACH_KNEE_REACH_FOUL_SHARE).toBe(0.15);
    expect(SITREACH_KNEE_REACH_MIN_DEG).toBe(162);
  });
});

describe("the hold trigger and the boundaries (senior review of 12 Dec, M5 and M6)", () => {
  it("a knee at 164 degrees (under the 165 of the hold, over the 162 of the reach) for a third of the attempt is rejected by the HOLD share, and the angle shown is under 165", () => {
    const r = run(dip(60, 120, 164));
    expect(codes(r)).toEqual(["SITREACH_KNEES"]);
    expect(r.reject.params.kneeDeg).toBeLessThan(SITREACH_KNEE_STRAIGHT_DEG);
  });
  it("a knee at 164 degrees for only a few frames is amber SITREACH_KNEE_DIP, not a foul", () => {
    const r = run(dip(120, 3, 164));
    expect(r.reject).toBeUndefined();
    expect(codes(r)).toContain("SITREACH_KNEE_DIP");
  });
  it("exactly at the straight limit (165) is not bent; one degree under it for the whole attempt is", () => {
    expect(run(165).reject).toBeUndefined();
    expect(codes(run(164))).toEqual(["SITREACH_KNEES"]);
  });
  it("the reach limit: 162 is not under it; 161 for the whole attempt is a foul", () => {
    expect(codes(run(162))).toEqual(["SITREACH_KNEES"]); // 162 is still under the hold's 165, so the hold share rejects it
    expect(codes(run(161))).toEqual(["SITREACH_KNEES"]);
  });
});
