import { describe, it, expect, beforeAll } from "vitest";
import { loadLegacy, tEn, moduleGlobals } from "../helpers/legacy.js";
import { evalSitUps, newLiveSit, liveSitStep, scoreSitUps } from "@src/measure/situps.js";
import { situpFrames, pose, LYING_FLAT, CURLED_UP, STANDING, SITTING_LEGS_OUT, LYING_LEGS_STRAIGHT, LYING_PICTURE_ROTATED } from "../helpers/gen.js";

let L;
beforeAll(async () => { L = loadLegacy({ ...(await moduleGlobals()), t: tEn, state: { lang: "en", athletes: [], results: {}, calib: {} } }); });
const TEST = { key: "sit_ups", number: 9, attempts: 1, unit: "reps", mode: "AI" };
const ATH = { id: 1, age: 16, gender: "M" };
const score = frames => L.computeAttemptResult(TEST, ATH, frames, 30, null);

describe("sit-up posture gate per frame (evalSitUps)", () => {
  const cases = [
    ["lying flat on the back, knees up, side-on", LYING_FLAT, true, "FLAT ON BACK"],
    ["curled up toward the knees", CURLED_UP, true, "TOP CURL"],
    ["standing in front of the phone", STANDING, false, "FOUL: Standing"],
    ["sitting on the floor, legs straight out", SITTING_LEGS_OUT, true, "FOUL: Knees Straight"],
    ["lying flat, legs straight", LYING_LEGS_STRAIGHT, true, "FOUL: Knees Straight"],
    ["lying but the picture is rotated 90 degrees", LYING_PICTURE_ROTATED, false, "FOUL: Standing"],
  ];
  for (const [name, pts, ok, text] of cases) {
    it(name, () => {
      const r = evalSitUps(pose(pts), null, 720, 1280);
      expect(r.postureOk).toBe(ok);
      expect(r.liveMetric).toContain(text);
    });
  }
  it("asks for a side view when the leg points are not visible", () => {
    const r = evalSitUps(pose([[11, .2, .6], [23, .4, .6]]), null, 720, 1280);
    expect(r.postureOk).toBe(false);
    expect(r.liveMetric).toContain("Side profile needed");
  });
});

describe("live rep counter (newLiveSit / liveSitStep)", () => {
  // The generated 2.0 s rep gives 22 whole reps in the 45 s window.
  const run = o => {
    const S = newLiveSit();
    for (const f of situpFrames({ seconds: 50, ...o })) liveSitStep(S, f);
    return S;
  };
  it("counts 22 clean reps and stops at 45 s", () => { const S = run({}); expect([S.reps, S.fouls, S.done]).toEqual([22, 0, true]); });
  it("survives +-4 degrees of angle noise", () => { const S = run({ noise: 4 }); expect(S.reps).toBe(22); });
  it("counts a fast set (1.2 s per rep)", () => { expect(run({ period: 1.2 }).reps).toBe(37); });
  it("counts nothing, and flags every rep, when the knees stay straight", () => { const S = run({ knee: 150 }); expect([S.reps, S.fouls]).toEqual([0, 22]); });
  it("counts nothing when the athlete never lies flat", () => { const S = run({ torsoLo: 40, torsoHi: 80 }); expect([S.reps, S.fouls]).toEqual([0, 0]); });
  it("flags hands off the neck", () => { const S = run({ wrist: 1.3 }); expect([S.reps, S.fouls]).toEqual([0, 22]); });
  it("flags a partial curl", () => { const S = run({ torsoLo: 27, torsoHi: 47, hipTop: 88 }); expect([S.reps, S.fouls]).toEqual([0, 22]); });
  it("flags elbows that never reach the knees", () => { const S = run({ elbowKneeTop: 0.9 }); expect([S.reps, S.fouls]).toEqual([0, 22]); });
  it("ignores frames where the athlete is out of view", () => {
    const S = newLiveSit();
    for (const f of situpFrames({ seconds: 50 })) { if (f.t > 10000 && f.t < 16000) f.postureOk = false; liveSitStep(S, f); }
    expect(S.reps).toBe(19);
  });
});

describe("final sit-up scoring (computeAttemptResult)", () => {
  it("scores 22 valid reps for the clean 2.0 s set, rated green", () => {
    const r = score(situpFrames({ seconds: 50 }));
    expect([r.valid, r.value, r.confidence]).toEqual([true, 22, "GREEN"]);
  });
  it("scores 37 for the fast 1.2 s set", () => { expect(score(situpFrames({ seconds: 50, period: 1.2 })).value).toBe(37); });
  it("the live and the final count agree on clean sets", () => {
    for (const o of [{}, { period: 1.2 }, { period: 3.0 }]) {
      const S = newLiveSit(); const fr = situpFrames({ seconds: 50, ...o });
      for (const f of fr) liveSitStep(S, f);
      expect(S.reps).toBe(score(fr).value);
    }
  });
  it("rejects straight knees at the setup, rated red", () => {
    const r = score(situpFrames({ seconds: 50, knee: 150 }));
    expect([r.valid, r.value, r.confidence]).toEqual([false, null, "RED"]);
    expect(r.method).toContain("Knees straight");
  });
  it("rejects hands off the neck on every rep (rule 2a)", () => {
    const r = score(situpFrames({ seconds: 50, wrist: 1.3 }));
    expect([r.valid, r.confidence]).toEqual([false, "RED"]);
    expect(r.audit.some(a => /2a/.test(a.detail))).toBe(true);
  });
  it("counts only the first 45 s even when the recording runs to 60 s", () => {
    expect(score(situpFrames({ seconds: 60 })).value).toBe(22);
  });
  it("rejects a recording with too few usable frames", () => {
    const r = score(situpFrames({ seconds: 0.2 }));
    expect(r.valid).toBe(false);
  });
});

describe("known defect, pinned so the fix (task A5) shows up as a deliberate change", () => {
  // A half-rise that goes back down without reaching the top, then one good rep. The lowering of the aborted rise is read as an
  // elbow push-off and the flag is only cleared by a completed rep, so the next good rep is wrongly fouled.
  const wOf = t => {
    if (t < 2) return 0;
    if (t < 4) return 0.6 * Math.sin(Math.PI * (t - 2) / 2);          // aborted rise: peaks at torso ~40, never reaches 46
    if (t < 5.5) return 0;
    if (t < 7.5) return 0.5 - 0.5 * Math.cos(Math.PI * (t - 5.5));    // one good full rep
    return 0;
  };
  it("CURRENT behaviour: the good rep is fouled for rule 2b (task A5 makes this 1 valid rep)", () => {
    const r = score(situpFrames({ seconds: 11, wOf }));
    expect(r.valid).toBe(false);
    expect(r.audit.some(a => /2b/.test(a.detail) && a.valid === false)).toBe(true);
  });
});

describe("the counting window comes from the protocol profile (task G7)", () => {
  const ok = frames => frames.filter(f => f.postureOk);
  it("a 45 s window (KHOJ) scores 22 reps of the 2.0 s set", () => { expect(scoreSitUps(ok(situpFrames({ seconds: 50 })), 45).value).toBe(22); });
  it("a 30 s window (Concept Note, under 12) scores 15 reps of the same set (the 15th ends exactly at 30 s and counts)", () => {
    const r = scoreSitUps(ok(situpFrames({ seconds: 50 })), 30);
    expect(r.value).toBe(15);
    expect(r.method).toContain("30s window");
  });
  it("the live counter stops at the same window", () => {
    const S = newLiveSit(30);
    for (const f of situpFrames({ seconds: 50 })) liveSitStep(S, f);
    expect([S.reps, S.done]).toEqual([15, true]);
  });
  it("the live counter defaults to 45 s", () => { expect(newLiveSit().windowSec).toBe(45); });
  it("the final score and the live count agree for each window", () => {
    for (const w of [30, 45]) {
      const fr = situpFrames({ seconds: 50 }), S = newLiveSit(w);
      for (const f of fr) liveSitStep(S, f);
      expect(S.reps).toBe(scoreSitUps(ok(fr), w).value);
    }
  });
});
