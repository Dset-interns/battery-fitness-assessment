// Sit-ups through the page's scorer: the posture of each frame and the final count.
import { present } from "../../helpers/narrow.js";
import { describe, it, expect, beforeAll } from "vitest";
import { loadLegacy, tEn, moduleGlobals } from "../../helpers/legacy.js";
import { evalSitUps, scoreSitUps } from "@src/tests/sit-ups/measure.js";
import { stateWith, measuredHeightResult, typedHeightResult, SESSION_START } from "../../helpers/situpSession.js";
import {
  situpFrames,
  pose,
  LYING_FLAT,
  CURLED_UP,
  STANDING,
  SITTING_LEGS_OUT,
  LYING_LEGS_STRAIGHT,
  LYING_PICTURE_ROTATED,
} from "../../helpers/gen.js";

/** @type {ReturnType<typeof loadLegacy>} */
let L;
// The athlete's MEASURED height (Test 1, this session) is the scale for the heel check of the sit-ups; without it
// that check is amber.
beforeAll(async () => {
  L = loadLegacy({ ...(await moduleGlobals()), t: tEn, state: stateWith({ "1:height": measuredHeightResult(170) }) });
});
const TEST = { key: "sit_ups", number: 9, attempts: 1, unit: "reps", mode: "AI" };
const ATH = { id: 1, age: 16, gender: "M" };
/** @param {unknown} frames */
const score = frames => L.computeAttemptResult(TEST, ATH, frames, 30, null);

describe("sit-up posture gate per frame (evalSitUps)", () => {
  /** @type {Array<[string, import("../../helpers/gen.js").PosePoints, boolean, string]>} */
  const cases = [
    ["lying flat on the back, knees up, side-on", LYING_FLAT, true, "FLAT ON BACK"],
    ["curled up toward the knees", CURLED_UP, true, "TOP CURL"],
    ["standing in front of the phone", STANDING, false, "FOUL: Standing"],
    ["sitting on the floor, legs straight out", SITTING_LEGS_OUT, true, "over 90°"],
    ["lying flat, legs straight", LYING_LEGS_STRAIGHT, true, "over 90°"],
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
    const r = evalSitUps(
      pose([
        [11, 0.2, 0.6],
        [23, 0.4, 0.6],
      ]),
      null,
      720,
      1280,
    );
    expect(r.postureOk).toBe(false);
    expect(r.liveMetric).toContain("Side profile needed");
  });
});

describe("final sit-up scoring (computeAttemptResult)", () => {
  it("scores 22 valid reps for the clean 2.0 s set, rated green", () => {
    const r = score(situpFrames({ seconds: 50 }));
    expect([r.valid, r.value, r.confidence]).toEqual([true, 22, "GREEN"]);
  });
  it("scores 37 for the fast 1.2 s set", () => {
    expect(score(situpFrames({ seconds: 50, period: 1.2 })).value).toBe(37);
  });
  it("straight knees no longer reject the attempt: the reps count and the set is rated amber with the angle (owner answer of 30 Nov)", () => {
    const r = score(situpFrames({ seconds: 50, knee: 150 }));
    expect([r.valid, r.value, r.confidence]).toEqual([true, 22, "AMBER"]);
    expect(r.reasons).toEqual([{ code: "KNEE_OVER", params: { kneeDeg: 150, limit: 90 } }]);
  });
  it("rejects hands off the neck on every rep (rule 2a)", () => {
    const r = score(situpFrames({ seconds: 50, wrist: 1.3 }));
    expect([r.valid, r.confidence]).toEqual([false, "RED"]);
    expect(
      r.audit.some((/** @type {{ code: string, rule?: string }} */ a) => a.code === "REP_FOUL" && a.rule === "2a"),
    ).toBe(true);
  });
  it("counts only the first 45 s even when the recording runs to 60 s", () => {
    expect(score(situpFrames({ seconds: 60 })).value).toBe(22);
  });
  it("without a measured height the heel distance cannot be checked: the reps still count, the set is amber with SITUP_HEEL_GAP_UNVERIFIED (no scale)", async () => {
    const g = loadLegacy({ ...(await moduleGlobals()), t: tEn, state: stateWith({}) }); // no height result saved: only the age table is known
    const r = g.computeAttemptResult(TEST, ATH, situpFrames({ seconds: 50 }), 30, null);
    expect([r.valid, r.value, r.confidence, r.reasons]).toEqual([
      true,
      22,
      "AMBER",
      [{ code: "SITUP_HEEL_GAP_UNVERIFIED", params: { why: "SITUP_WHY_NO_SCALE" } }],
    ]);
  });
  it("a TYPED height is not a scale: amber with the same reason", async () => {
    const g = loadLegacy({
      ...(await moduleGlobals()),
      t: tEn,
      state: stateWith({ "1:height": typedHeightResult(170) }),
    });
    expect(
      g
        .computeAttemptResult(TEST, ATH, situpFrames({ seconds: 50 }), 30, null)
        .reasons.map((/** @type {{code: string}} */ x) => x.code),
    ).toEqual(["SITUP_HEEL_GAP_UNVERIFIED"]);
  });
  it("a height measured in another session is not a scale", async () => {
    const old = { ...measuredHeightResult(170), video: { decl: { at: SESSION_START - 86_400_000 } } };
    const g = loadLegacy({ ...(await moduleGlobals()), t: tEn, state: stateWith({ "1:height": old }) });
    expect(
      g
        .computeAttemptResult(TEST, ATH, situpFrames({ seconds: 50 }), 30, null)
        .reasons.map((/** @type {{code: string}} */ x) => x.code),
    ).toEqual(["SITUP_HEEL_GAP_UNVERIFIED"]);
  });
  it("a recording whose frames mostly had no usable pose is amber with SITUP_FRAMES_MISSING", () => {
    const fr = situpFrames({ seconds: 50 });
    fr.forEach((f, i) => {
      if (i % 2) f.postureOk = false;
    });
    expect(score(fr).reasons.map((/** @type {{code: string}} */ r) => r.code)).toContain("SITUP_FRAMES_MISSING");
  });
  it("rejects a recording with too few usable frames", () => {
    const r = score(situpFrames({ seconds: 0.2 }));
    expect(r.valid).toBe(false);
  });
});

describe("the counting window comes from the protocol profile (task G7)", () => {
  /** @template {{ postureOk?: boolean }} T @param {T[]} frames */
  const ok = frames => frames.filter(f => f.postureOk);
  it("a 45 s window (KHOJ) scores 22 reps of the 2.0 s set", () => {
    expect(scoreSitUps(ok(situpFrames({ seconds: 50 })), 45).value).toBe(22);
  });
  it("a 30 s window (Concept Note, under 12) scores 15 reps of the same set (the 15th ends exactly at 30 s and counts)", () => {
    const r = scoreSitUps(ok(situpFrames({ seconds: 50 })), 30);
    expect(r.value).toBe(15);
    expect(present(r.method).params).toMatchObject({ windowSec: 30 });
  });
});
