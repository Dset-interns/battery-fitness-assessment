// Sit-up rules of the KHOJ handbook, Test 9, written from the handbook text (docs: .cache/handbook/khoj_tests.txt, "Test 9 - Sit-Ups"), not from what the
// code did before. Synthetic frames only (tests/helpers/gen.js): numbers shaped like what the capture loop records, no footage, no person.
//
// Timing of the generator (period 2.0 s, torso 8 to 62 degrees): rep k starts flat at 2k s, is at the top at 2k+1, and is flat again at about 2k+1.68.
// Every "rule check cannot be done" case must give AMBER with a reason code and still count the rep (never a silent pass, never a cancelled rep).
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  newSitUpCount, stepSitUpCount, sitUpResult, scoreSitUpFrames,
  FLAT_TORSO_MAX_DEG, TOP_HIP_MAX_DEG, PUSHOFF_DROP_RATIO, ELBOW_FLAT_TOLERANCE_RATIO, WRIST_EAR_MAX_RATIO, MIN_LANDMARK_SHARE,
  HEEL_BUTTOCK_MAX_CM, MIN_USABLE_FRAME_SHARE,
} from "@src/measure/situpCounter.js";
import { evalSitUps } from "@src/measure/situps.js";
import { renderReason, renderAudit, CATALOGUE } from "@src/core/reasons.js";
import { situpFrames, pose, LYING_FLAT, CURLED_UP } from "../helpers/gen.js";

/** @typedef {import("@src/measure/situpCounter.js").SitUpFrame} SitUpFrame */
/** @param {Parameters<typeof situpFrames>[0]} [o] @returns {SitUpFrame[]} */
const gen = (o = {}) => /** @type {SitUpFrame[]} */ (situpFrames(o));
const SCALE = { cmPerPx: 0.2 };             // a tape or a measured height gives the scale: 150 px is 30.0 cm
/** @param {SitUpFrame[]} frames @param {{windowSec?: number, goMs?: number|null, scale?: {cmPerPx?: number|null, refHeightCm?: number|null}|null}} [o] */
const run = (frames, { windowSec = 45, goMs = null, scale = SCALE } = {}) => {
  let S = newSitUpCount({ windowSec, goMs });
  for (const f of frames) S = stepSitUpCount(S, f).state;
  return { S, result: sitUpResult(S, { scale }) };
};
/** @param {{reasons: Array<{code: string}>}} r @returns {string[]} */
const codes = r => r.reasons.map(x => x.code);
/** Change the frames from `from` up to (not including) `to` seconds. @param {SitUpFrame[]} fr @param {number} from @param {number} to @param {(f: SitUpFrame) => void} change */
const edit = (fr, from, to, change) => { for (const f of fr) if (f.t >= from * 1000 && f.t < to * 1000) change(f); };
const bad = (/** @type {import("@src/measure/situpCounter.js").SitUpState} */ S) => S.reps.filter(r => !r.valid).map(r => r.fouls);

describe('KHOJ Test 9 starting values (STEP2 brief J-E): "tune from validation" in docs/TUNABLES.md', () => {
  it("holds the five starting values from the review", () => {
    expect([FLAT_TORSO_MAX_DEG, TOP_HIP_MAX_DEG, PUSHOFF_DROP_RATIO, ELBOW_FLAT_TOLERANCE_RATIO, WRIST_EAR_MAX_RATIO]).toEqual([20, 75, 0.35, 0.25, 0.45]);
  });
  it("lists each in docs/TUNABLES.md with the status 'tune from validation'", () => {
    const text = fs.readFileSync(path.resolve(import.meta.dirname, "../../docs/TUNABLES.md"), "utf8");
    for (const name of ["FLAT_TORSO_MAX_DEG", "TOP_HIP_MAX_DEG", "PUSHOFF_DROP_RATIO", "ELBOW_FLAT_TOLERANCE_RATIO", "WRIST_EAR_MAX_RATIO", "MIN_LANDMARK_SHARE", "MIN_USABLE_FRAME_SHARE"]) {
      const row = text.split("\n").find(l => l.startsWith("| `" + name + "`"));
      expect(row, name).toBeTruthy();
      expect(row, name).toMatch(/tune from validation/);
    }
  });
  it("flat on the back is a torso of 20 degrees or less, the top of the curl a hip angle of 75 or less", () => {
    // a rep that rests flat on the back for 0.5 s and holds the top for 0.4 s, so the value on the edge is held for many frames (the counter smooths over three)
    const wOf = (/** @type {number} */ t) => {
      const ph = (t % 2) / 2;
      return ph < 0.2 ? 0 : ph < 0.5 ? Math.sin(Math.PI / 2 * (ph - 0.2) / 0.3) ** 2 : ph < 0.7 ? 1 : ph < 0.95 ? Math.cos(Math.PI / 2 * (ph - 0.7) / 0.25) ** 2 : 0;
    };
    expect(run(gen({ seconds: 50, torsoLo: 20, wOf })).S.valid).toBe(22);
    expect(codes(run(gen({ seconds: 50, torsoLo: 21, wOf })).result)).toEqual(["SITUP_NEVER_FLAT"]);
    expect(run(gen({ seconds: 50, hipTop: 75, wOf })).S.valid).toBe(22);
    expect(codes(run(gen({ seconds: 50, hipTop: 76, wOf })).result)).toEqual(["SITUP_NO_CYCLE"]);
  });
});

describe('KHOJ Test 9 Rule 2a: "Keep the fingers clasped behind the neck"', () => {
  it("2a: uses the 80th percentile of wrist-to-ear, not the median (a hand off the neck for a third of a rep is a foul)", () => {
    const fr = gen({ seconds: 50 });
    edit(fr, 20.4, 21.0, f => { f.wristEar = 1.2; });             // 0.6 s of the 2.0 s rep of 20 s to 22 s: the median stays at 0.4, the 80th percentile is 1.2
    const { S } = run(fr);
    expect(bad(S)).toEqual([["2a"]]);
    expect(S.valid).toBe(21);
  });
  it("2a: the limit is 0.45 of the torso length: 0.45 passes, 0.46 is a foul", () => {
    expect(run(gen({ seconds: 50, wrist: WRIST_EAR_MAX_RATIO })).S.valid).toBe(22);
    expect(bad(run(gen({ seconds: 50, wrist: WRIST_EAR_MAX_RATIO + 0.01 })).S).length).toBe(22);
  });
  it("2a: the wrist-to-nose distance is no longer a minimum: a wrist near the nose but far from the ear is a foul", () => {
    // evalSitUps: ear 7 far from the wrist, the nose (0) on top of the wrist
    const lm = pose([...LYING_FLAT.filter(p => p[0] !== 15 && p[0] !== 7), [15, .26, .62], [7, .12, .70], [0, .26, .62]]);
    const r = evalSitUps(lm, null, 720, 1280);
    if (!r.postureOk) throw new Error("the frame should be usable");
    const torsoPx = Math.hypot((.40 - .22) * 720, 0);
    expect(r.wristEar).toBeCloseTo(Math.hypot((.26 - .12) * 720, (.62 - .70) * 1280) / torsoPx, 6);
    expect(r.wristEar).toBeGreaterThan(WRIST_EAR_MAX_RATIO);
  });
  it("2a: fewer than 30% of a rep's frames showing the wrist is AMBER with SITUP_2A_UNVERIFIED, and the rep still counts", () => {
    const fr = gen({ seconds: 50 });
    fr.forEach((f, i) => { if (i % 10 >= 2) f.wristEar = null; });     // the wrist is seen in 20% of the frames
    const { S, result } = run(fr);
    expect([S.valid, result.valid, result.confidence]).toEqual([22, true, "AMBER"]);
    expect(codes(result)).toEqual(["SITUP_2A_UNVERIFIED"]);
    expect(result.reasons[0].params).toMatchObject({ reps: 22, minShare: MIN_LANDMARK_SHARE });
    expect(result.audit.some(a => a.code === "REP_VALID_UNVERIFIED" && Array.isArray(a.params?.rules) && a.params.rules.includes("2a"))).toBe(true);
  });
  it("2a: 40% of the frames showing the wrist is enough to check it (green, no reason)", () => {
    const fr = gen({ seconds: 50 });
    fr.forEach((f, i) => { if (i % 10 >= 4) f.wristEar = null; });
    const { S, result } = run(fr);
    expect([S.valid, result.confidence, codes(result)]).toEqual([22, "GREEN", []]);
  });
  it("2a: a wrist that is never seen is AMBER, not a silent pass", () => {
    const { result } = run(gen({ seconds: 50, wrist: null }));
    expect([result.confidence, codes(result)]).toEqual(["AMBER", ["SITUP_2A_UNVERIFIED"]]);
  });
});

describe('KHOJ Test 9 Rule 2b: "Bring both elbows forward in starting to sit up without pushing off the floor with the elbow"', () => {
  it("2b: a push-off is the elbow staying planted at floor level while the torso rises above that rep's own flat baseline", () => {
    const fr = gen({ seconds: 50 });
    edit(fr, 20, 21, f => { f.elbowY = 600; });                  // the elbow stays on the floor (floorY 600) through the whole rise of the rep of 20 s to 22 s
    const { S } = run(fr);
    expect(bad(S)).toEqual([["2b-pushoff"]]);
    expect(S.valid).toBe(21);
  });
  it("2b: the baseline is the rep's own: a flat torso of 4 degrees makes 25 degrees a clear rise (no fixed 32 degrees)", () => {
    const fr = gen({ seconds: 50, torsoLo: 4, period: 4 });             // slow reps: the torso is between 25 and 35 degrees for about 0.25 s
    edit(fr, 20, 22, f => { if (f.torsoDeg < 35) f.elbowY = 600; });      // planted only while the torso is under 35 degrees: under the old fixed 32 degrees this was never looked at
    expect(bad(run(fr).S)).toEqual([["2b-pushoff"]]);
  });
  it("2b: with a flat torso of 18 degrees the same planted elbow below 35 degrees is not yet a rise (the rise is measured from the rep's own baseline)", () => {
    const fr = gen({ seconds: 50, torsoLo: 18 });
    edit(fr, 20, 21, f => { if (f.torsoDeg < 35) f.elbowY = 600; });
    const { S } = run(fr);
    expect([bad(S), S.valid]).toEqual([[], 22]);
  });
  it("2b: an elbow that leaves the floor with the torso is not a push-off", () => {
    expect(bad(run(gen({ seconds: 50 })).S)).toEqual([]);
  });
  it("2b: the push-off needs the torso to rise by PUSHOFF_DROP_RATIO of the torso length above the baseline, and an elbow within ELBOW_FLAT_TOLERANCE_RATIO of the floor", () => {
    // elbow 0.24 of the torso (72 px of 300) above the floor all through the rise: planted. 0.26 (78 px): off the floor.
    const planted = gen({ seconds: 50 }); edit(planted, 20, 21, f => { f.elbowY = 600 - 0.24 * 300; });
    const lifted = gen({ seconds: 50 }); edit(lifted, 20, 21, f => { f.elbowY = 600 - 0.26 * 300; });
    expect(bad(run(planted).S)).toEqual([["2b-pushoff"]]);
    expect(bad(run(lifted).S)).toEqual([]);
  });
  it('2b: "elbows not forward" is its own foul: the elbow stays behind the shoulder at the top of the curl', () => {
    const fr = gen({ seconds: 50 });
    edit(fr, 20, 22, f => { f.elbowFwd = -0.1; });
    const { S } = run(fr);
    expect(bad(S)).toEqual([["2b-forward"]]);
    expect(S.valid).toBe(21);
  });
  it("2b: a hidden elbow is never replaced by the shoulder: evalSitUps gives no elbow height and says the elbow was not seen", () => {
    const lm = pose(LYING_FLAT.filter(p => p[0] !== 13));
    const r = evalSitUps(lm, null, 720, 1280);
    if (!r.postureOk) throw new Error("the frame should be usable");
    expect(r.elbowY).toBeNull();
    expect(r.elbowSeen).toBe(false);
    expect(r.elbowFwd).toBeNull();
    const seen = evalSitUps(pose(LYING_FLAT), null, 720, 1280);
    if (!seen.postureOk) throw new Error("the frame should be usable");
    expect(seen.elbowSeen).toBe(true);
    expect(seen.elbowY).toBeCloseTo(.68 * 1280, 6);
  });
  it("2b: a hidden elbow (never seen) is AMBER with SITUP_2B_UNVERIFIED and SITUP_2C_UNVERIFIED, and the reps still count", () => {
    const fr = gen({ seconds: 50 });
    for (const f of fr) { f.elbowY = null; f.elbowFwd = null; f.elbowKnee = null; }
    const { S, result } = run(fr);
    expect([S.valid, result.confidence]).toEqual([22, "AMBER"]);
    expect(codes(result)).toEqual(["SITUP_2B_UNVERIFIED", "SITUP_2C_UNVERIFIED"]);
    expect(bad(S)).toEqual([]);
  });
  it("2b: an elbow seen in fewer than 30% of a rep's moving frames is hidden; 40% is enough", () => {
    const few = gen({ seconds: 50 });
    few.forEach((f, i) => { if (i % 10 >= 2) { f.elbowY = null; f.elbowFwd = null; f.elbowKnee = null; } });
    expect(codes(run(few).result)).toContain("SITUP_2B_UNVERIFIED");
    const enough = gen({ seconds: 50 });
    enough.forEach((f, i) => { if (i % 10 >= 4) { f.elbowY = null; f.elbowFwd = null; f.elbowKnee = null; } });
    const r = run(enough).result;
    expect([r.confidence, codes(r)]).toEqual(["GREEN", []]);
  });
  it("2b: elbows to the knees: no elbow-to-knee reading at all is AMBER, not a silent pass", () => {
    const fr = gen({ seconds: 50 });
    for (const f of fr) f.elbowKnee = null;
    expect(codes(run(fr).result)).toEqual(["SITUP_2B_UNVERIFIED"]);
  });
});

describe('KHOJ Test 9 Rule 2c: "Return to the starting position with elbows flat on the surface before sitting up again"', () => {
  it("2c: the floor is the heel/ankle line, not the elbow's own height: an elbow that never comes down is a foul on every rep", () => {
    const fr = gen({ seconds: 50 });
    for (const f of fr) f.elbowY = 480;                          // 120 px (0.4 of the torso) above the floor line at 600, flat or curled
    const { S, result } = run(fr);
    expect([S.valid, S.reps.length, new Set(S.reps.flatMap(r => r.fouls))]).toEqual([0, 22, new Set(["2c"])]);
    expect(result.valid).toBe(false);
  });
  it("2c: the elbow may be 0.25 of the torso length above the floor line: 0.24 counts, 0.26 is a foul", () => {
    // the elbow holds that height through the whole return (21 s to 22 s) of the rep of 20 s to 22 s
    const ok = gen({ seconds: 50 }); edit(ok, 21, 22, f => { f.elbowY = 600 - 0.24 * 300; });
    const foul = gen({ seconds: 50 }); edit(foul, 21, 22, f => { f.elbowY = 600 - 0.26 * 300; });
    expect(bad(run(ok).S)).toEqual([]);
    expect(bad(run(foul).S)).toEqual([["2c"]]);
  });
  it("2c: no heel or ankle line (floor height missing) is AMBER with a reason, not a pass and not a foul", () => {
    const { S, result } = run(gen({ seconds: 50, floorY: null }));
    expect([S.valid, result.confidence, bad(S)]).toEqual([22, "AMBER", []]);
    expect(codes(result)).toEqual(["SITUP_2B_UNVERIFIED", "SITUP_2C_UNVERIFIED"]);
  });
  it("2c: evalSitUps puts the floor on the heel when it is seen, otherwise on the ankle", () => {
    const heel = evalSitUps(pose([...LYING_FLAT, [29, .58, .69]]), null, 720, 1280);
    const ankle = evalSitUps(pose(LYING_FLAT), null, 720, 1280);
    if (!heel.postureOk || !ankle.postureOk) throw new Error("the frames should be usable");
    expect([heel.floorY, heel.heelSeen]).toEqual([.69 * 1280, true]);
    expect([ankle.floorY, ankle.heelSeen]).toEqual([.66 * 1280, false]);
  });
});

describe('KHOJ Test 9 start: "heels not more than 30cms (12 inches) from the buttocks"', () => {
  it("a heel 24 cm from the hip is fine: green, no reason", () => {
    const { result } = run(gen({ seconds: 50, heelHipPx: 120 }));
    expect([result.confidence, codes(result)]).toEqual(["GREEN", []]);
  });
  it("exactly 30 cm is allowed; over it is AMBER with the distance, and every rep still counts", () => {
    expect(HEEL_BUTTOCK_MAX_CM).toBe(30);
    expect(run(gen({ seconds: 50, heelHipPx: 150 })).result.confidence).toBe("GREEN");
    const { S, result } = run(gen({ seconds: 50, heelHipPx: 170 }));
    expect([S.valid, result.confidence, codes(result)]).toEqual([22, "AMBER", ["SITUP_HEEL_GAP"]]);
    expect(result.reasons[0].params).toMatchObject({ gapCm: 34, limit: 30 });
    expect(renderReason(result.reasons[0], "en")).toContain("34");
    expect(renderReason(result.reasons[0], "hi")).toContain("34");
  });
  it("the scale can come from the athlete's measured height (hip to ankle is 47.5% of it)", () => {
    // 170 cm: 0.475 * 170 = 80.75 cm over 400 px = 0.2019 cm per px; 170 px is 34.3 cm
    const { result } = run(gen({ seconds: 50, heelHipPx: 170 }), { scale: { refHeightCm: 170 } });
    expect(codes(result)).toEqual(["SITUP_HEEL_GAP"]);
    expect(result.reasons[0].params?.gapCm).toBeCloseTo(34.3, 0);
  });
  it("no scale (no tape and no measured height) is AMBER with a reason: the heel distance cannot be checked", () => {
    const { S, result } = run(gen({ seconds: 50 }), { scale: null });
    expect([S.valid, result.confidence, codes(result)]).toEqual([22, "AMBER", ["SITUP_HEEL_GAP_UNVERIFIED"]]);
    expect(result.reasons[0].params).toMatchObject({ why: "SITUP_WHY_NO_SCALE" });
    expect(renderReason(result.reasons[0], "en")).toMatch(/scale|height/i);
  });
  it("a heel that is not seen is AMBER with a reason, never a pass", () => {
    const { S, result } = run(gen({ seconds: 50, heelHipPx: null }));
    expect([S.valid, result.confidence, codes(result)]).toEqual([22, "AMBER", ["SITUP_HEEL_GAP_UNVERIFIED"]]);
    expect(result.reasons[0].params).toMatchObject({ why: "SITUP_WHY_HEEL_HIDDEN" });
  });
  it("evalSitUps gives the heel-to-hip distance along the floor and the leg length in pixels, and none when the heel is hidden", () => {
    const heel = evalSitUps(pose([...LYING_FLAT, [29, .58, .69]]), null, 720, 1280);
    const hidden = evalSitUps(pose(LYING_FLAT), null, 720, 1280);
    if (!heel.postureOk || !hidden.postureOk) throw new Error("the frames should be usable");
    expect(heel.heelHipPx).toBeCloseTo(Math.abs(.58 - .40) * 720, 6);
    expect(heel.legPx).toBeGreaterThan(0);
    expect(hidden.heelHipPx).toBeNull();
  });
});

describe("Test 9 can't verify, so AMBER with a reason: too few usable frames in the window", () => {
  it("MIN_USABLE_FRAME_SHARE of the frames after 'go' must have a usable pose, else AMBER with SITUP_FRAMES_MISSING (the count stands)", () => {
    expect(MIN_USABLE_FRAME_SHARE).toBeGreaterThan(0);
    const fr = gen({ seconds: 50 });
    fr.forEach((f, i) => { if (i % 2) { f.postureOk = false; } });      // every second frame has no usable pose
    const { result } = run(fr);
    expect(codes(result)).toContain("SITUP_FRAMES_MISSING");
    expect(result.confidence).toBe("AMBER");
  });
  it("a set with a usable pose in every frame has no such reason", () => {
    expect(codes(run(gen({ seconds: 50 })).result)).toEqual([]);
  });
});

describe("the new reasons and fouls are in the catalogue in English and Hindi, and render with their numbers", () => {
  const NEW = ["SITUP_2A_UNVERIFIED", "SITUP_2B_UNVERIFIED", "SITUP_2C_UNVERIFIED", "SITUP_HEEL_GAP", "SITUP_HEEL_GAP_UNVERIFIED", "SITUP_FRAMES_MISSING",
    "SITUP_WHY_HEEL_HIDDEN", "SITUP_WHY_NO_SCALE", "FOUL_2B_FORWARD", "REP_VALID_UNVERIFIED"];
  it("has an English and a Hindi text for each", () => {
    for (const c of NEW) { expect(CATALOGUE[c], c).toBeTruthy(); expect(CATALOGUE[c].en.length, c).toBeGreaterThan(5); expect(CATALOGUE[c].hi.length, c).toBeGreaterThan(5); }
  });
  it("renders the audit line of a counted rep whose rule could not be checked, naming the rules", () => {
    const line = { code: "REP_VALID_UNVERIFIED", params: { n: 3, flatDeg: 8, curlDeg: 62, kneeDeg: 80, rules: ["2a", "2c"] } };
    expect(renderAudit(line, "en")).toContain("2a, 2c");
    expect(renderAudit(line, "hi")).toContain("2a, 2c");
  });
});

describe("every new reason renders in both languages with all its numbers (no missing value, no raw placeholder)", () => {
  it("covers each reason a set can carry", () => {
    const fr = gen({ seconds: 50, wrist: null, heelHipPx: null, floorY: null });
    fr.forEach((f, i) => { if (i % 2) f.postureOk = false; });
    const { result } = run(fr);
    const got = new Set(codes(result));
    for (const c of ["SITUP_2A_UNVERIFIED", "SITUP_2B_UNVERIFIED", "SITUP_2C_UNVERIFIED", "SITUP_HEEL_GAP_UNVERIFIED", "SITUP_FRAMES_MISSING"]) expect(got.has(c), c).toBe(true);
    const heel = run(gen({ seconds: 50, heelHipPx: 170 })).result.reasons;
    for (const r of [...result.reasons, ...heel]) for (const lang of /** @type {const} */ (["en", "hi"])) {
      const text = renderReason(r, lang);
      expect(text, r.code + " " + lang).not.toMatch(/\{|–|undefined|NaN/);
    }
  });
});

describe("the result is structured data: reasons are codes and numbers, never text", () => {
  it("keeps the unverified reasons as { code, params }", () => {
    const { result } = run(gen({ seconds: 50, wrist: null, heelHipPx: null }));
    for (const r of result.reasons) { expect(typeof r.code).toBe("string"); expect(JSON.stringify(r)).not.toMatch(/[a-z]{4,} [a-z]{4,}/); }
  });
  it("scoreSitUpFrames takes the scale and the thresholds, and is the same machine", () => {
    const fr = gen({ seconds: 50 });
    expect(scoreSitUpFrames(fr, 45, null, { scale: SCALE })).toEqual(run(fr).result);
  });
});

describe("curled-up posture keeps working through evalSitUps with the new fields", () => {
  it("the curled-up pose gives an elbow forward of the shoulder, along the direction of the knees", () => {
    const r = evalSitUps(pose(CURLED_UP), null, 720, 1280);
    if (!r.postureOk) throw new Error("the frame should be usable");
    expect(r.elbowFwd).toBeGreaterThan(0);
    const mirrored = evalSitUps(pose(CURLED_UP.map(([i, x, y]) => /** @type {[number, number, number]} */ ([i, 1 - x, y]))), null, 720, 1280);
    if (!mirrored.postureOk) throw new Error("the frame should be usable");
    expect(mirrored.elbowFwd).toBeCloseTo(/** @type {number} */ (r.elbowFwd), 6);
  });
});
