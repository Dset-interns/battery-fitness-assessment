// Sit-up rules of the KHOJ handbook, Test 9, written from the handbook text (docs: .cache/handbook/khoj_tests.txt,
// "Test 9 - Sit-Ups"), not from what the
// code did before. Synthetic frames only (tests/helpers/gen.js): numbers shaped like what the capture loop records,
// no footage, no person.
//
// Timing of the generator (period 2.0 s, torso 8 to 62 degrees): rep k starts flat at 2k s, is at the top at 2k+1,
// and is flat again at about 2k+1.68.
// Every "rule check cannot be done" case must give AMBER with a reason code and still count the rep (never a silent
// pass, never a cancelled rep).
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { newSitUpCount, stepSitUpCount } from "@src/tests/sit-ups/counter.js";
import { sitUpResult } from "@src/tests/sit-ups/countResult.js";
import {
  FLAT_TORSO_MAX_DEG,
  TOP_HIP_MAX_DEG,
  PUSHOFF_DROP_RATIO,
  PUSHOFF_TORSO_RISE_DEG,
  SITUP_THRESHOLDS,
  ELBOW_FLAT_TOLERANCE_RATIO,
  WRIST_EAR_MAX_RATIO,
  MIN_LANDMARK_SHARE,
  HEEL_BUTTOCK_MAX_CM,
  MIN_USABLE_FRAME_SHARE,
  MIN_BUTTOCK_SAMPLES,
} from "@src/tests/sit-ups/limits.js";
import { evalSitUps } from "@src/tests/sit-ups/measure.js";
import { renderReason } from "@src/scoring/reasons.js";
import { situpFrames, pose, LYING_FLAT, CURLED_UP } from "../../helpers/gen.js";

/** @typedef {import("@src/tests/sit-ups/counter.js").SitUpFrame} SitUpFrame */
/** @param {Parameters<typeof situpFrames>[0]} [o] @returns {SitUpFrame[]} */
const gen = (o = {}) => /** @type {SitUpFrame[]} */ (situpFrames(o));
const SCALE = { cmPerPx: 0.2 }; // a tape or a measured height gives the scale: 150 px is 30.0 cm
/**
 * @param {SitUpFrame[]} frames
 * @param {{windowSec?: number, goMs?: number|null, scale?: {cmPerPx?: number|null, refHeightCm?:
 *   number|null}|null}} [o]
 */
const run = (frames, { windowSec = 45, goMs = null, scale = SCALE } = {}) => {
  let S = newSitUpCount({ windowSec, goMs });
  for (const f of frames) S = stepSitUpCount(S, f).state;
  return { S, result: sitUpResult(S, { scale }) };
};
/** @param {{reasons: Array<{code: string}>}} r @returns {string[]} */
const codes = r => r.reasons.map(x => x.code);
/**
 * Change the frames from `from` up to (not including) `to` seconds.
 * @param {SitUpFrame[]} fr
 * @param {number} from
 * @param {number} to
 * @param {(f: SitUpFrame) => void} change
 */
const edit = (fr, from, to, change) => {
  for (const f of fr) if (f.t >= from * 1000 && f.t < to * 1000) change(f);
};
const bad = (/** @type {import("@src/tests/sit-ups/counter.js").SitUpState} */ S) =>
  S.reps.filter(r => !r.valid).map(r => r.fouls);

describe('KHOJ Test 9 starting values (STEP2 brief J-E): "tune from validation" in docs/development/TUNABLES.md', () => {
  it("holds the starting values from the review (the push-off rise is the owner's round-2 reading, in degrees)", () => {
    expect([FLAT_TORSO_MAX_DEG, TOP_HIP_MAX_DEG, ELBOW_FLAT_TOLERANCE_RATIO, WRIST_EAR_MAX_RATIO]).toEqual([
      20, 75, 0.25, 0.45,
    ]);
    expect(PUSHOFF_TORSO_RISE_DEG).toBe(15);
  });
  it("PUSHOFF_DROP_RATIO (0.35) stays defined but is not used by the counter until the teammate confirms what it meant", () => {
    expect(PUSHOFF_DROP_RATIO).toBe(0.35);
    expect(Object.keys(SITUP_THRESHOLDS)).not.toContain("PUSHOFF_DROP_RATIO");
    // nothing reads it: outside comments the name appears once in the limits (its definition) and nowhere else the
    // app runs
    /** @param {string} f @returns {string} the file's code without comments */
    const code = f =>
      fs
        .readFileSync(path.resolve(import.meta.dirname, "../../..", f), "utf8")
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/(^|[^:"'`])\/\/[^\n]*/g, "$1");
    expect(code("web/src/tests/sit-ups/limits.js").match(/PUSHOFF_DROP_RATIO/g)).toHaveLength(1);
    for (const f of [
      "web/src/tests/sit-ups/counter.js",
      "web/src/tests/sit-ups/countResult.js",
      "web/src/tests/sit-ups/measure.js",
      "web/src/vision/bodyOutline.js",
      "web/src/storage/migrate.js",
      "web/debug/situpTrace.js",
      "tools/validation/situp_replay.mjs",
    ]) {
      expect(code(f), f).not.toContain("PUSHOFF_DROP_RATIO");
    }
    const page = code("web/index.html");
    expect(page).not.toContain("PUSHOFF_DROP_RATIO");
    expect(Object.keys(SITUP_THRESHOLDS)).toContain("PUSHOFF_TORSO_RISE_DEG");
  });
  it("lists each in docs/development/TUNABLES.md with the status 'tune from validation'", () => {
    const text = fs.readFileSync(path.resolve(import.meta.dirname, "../../../docs/development/TUNABLES.md"), "utf8");
    for (const name of [
      "FLAT_TORSO_MAX_DEG",
      "TOP_HIP_MAX_DEG",
      "PUSHOFF_TORSO_RISE_DEG",
      "ELBOW_FLAT_TOLERANCE_RATIO",
      "WRIST_EAR_MAX_RATIO",
      "MIN_LANDMARK_SHARE",
      "MIN_USABLE_FRAME_SHARE",
      "BUTTOCK_BAND_RATIO",
      "MIN_BUTTOCK_SAMPLES",
      "GAP_REPS",
    ]) {
      const row = text.split("\n").find(l => l.startsWith("| `" + name + "`"));
      expect(row, name).toBeTruthy();
      expect(row, name).toMatch(/tune from validation/);
    }
    const old = text.split("\n").find(l => l.startsWith("| `PUSHOFF_DROP_RATIO`"));
    expect(old, "PUSHOFF_DROP_RATIO row").toMatch(/meaning to be confirmed/);
  });
  it("flat on the back is a torso of 20 degrees or less, the top of the curl a hip angle of 75 or less", () => {
    // a rep that rests flat on the back for 0.5 s and holds the top for 0.4 s, so the value on the edge is held for
    // many frames (the counter smooths over three)
    const wOf = (/** @type {number} */ t) => {
      const ph = (t % 2) / 2;
      return ph < 0.2
        ? 0
        : ph < 0.5
          ? Math.sin(((Math.PI / 2) * (ph - 0.2)) / 0.3) ** 2
          : ph < 0.7
            ? 1
            : ph < 0.95
              ? Math.cos(((Math.PI / 2) * (ph - 0.7)) / 0.25) ** 2
              : 0;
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
    edit(fr, 20.4, 21.0, f => {
      f.wristEar = 1.2;
    }); // 0.6 s of the 2.0 s rep of 20 s to 22 s: the median stays at 0.4, the 80th percentile is 1.2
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
    const lm = pose([
      ...LYING_FLAT.filter(p => p[0] !== 15 && p[0] !== 7),
      [15, 0.26, 0.62],
      [7, 0.12, 0.7],
      [0, 0.26, 0.62],
    ]);
    const r = evalSitUps(lm, null, 720, 1280);
    if (!r.postureOk) throw new Error("the frame should be usable");
    const torsoPx = Math.hypot((0.4 - 0.22) * 720, 0);
    expect(r.wristEar).toBeCloseTo(Math.hypot((0.26 - 0.12) * 720, (0.62 - 0.7) * 1280) / torsoPx, 6);
    expect(r.wristEar).toBeGreaterThan(WRIST_EAR_MAX_RATIO);
  });
  it("2a: fewer than 30% of a rep's frames showing the wrist is AMBER with SITUP_2A_UNVERIFIED, and the rep still counts", () => {
    const fr = gen({ seconds: 50 });
    fr.forEach((f, i) => {
      if (i % 10 >= 2) f.wristEar = null;
    }); // the wrist is seen in 20% of the frames
    const { S, result } = run(fr);
    expect([S.valid, result.valid, result.confidence]).toEqual([22, true, "AMBER"]);
    expect(codes(result)).toEqual(["SITUP_2A_UNVERIFIED"]);
    expect(result.reasons[0].params).toMatchObject({ reps: 22, minShare: MIN_LANDMARK_SHARE });
    expect(
      result.audit.some(
        a =>
          a.code === "REP_VALID_UNVERIFIED" &&
          Array.isArray(a.params?.rules) &&
          a.params.rules.includes("SITUP_CHECK_2A"),
      ),
    ).toBe(true);
  });
  it("2a: 40% of the frames showing the wrist is enough to check it (green, no reason)", () => {
    const fr = gen({ seconds: 50 });
    fr.forEach((f, i) => {
      if (i % 10 >= 4) f.wristEar = null;
    });
    const { S, result } = run(fr);
    expect([S.valid, result.confidence, codes(result)]).toEqual([22, "GREEN", []]);
  });
  it("2a: a wrist that is never seen is AMBER, not a silent pass", () => {
    const { result } = run(gen({ seconds: 50, wrist: null }));
    expect([result.confidence, codes(result)]).toEqual(["AMBER", ["SITUP_2A_UNVERIFIED"]]);
  });
});

describe('KHOJ Test 9 start: "heels not more than 30cms (12 inches) from the buttocks"', () => {
  it("a heel 24 cm from the buttocks is fine: green, no reason", () => {
    const { result } = run(gen({ seconds: 50, heelButtockPx: 120 }));
    expect([result.confidence, codes(result)]).toEqual(["GREEN", []]);
  });
  it("exactly 30 cm is allowed; over it is AMBER with the distance, and every rep still counts", () => {
    expect(HEEL_BUTTOCK_MAX_CM).toBe(30);
    expect(run(gen({ seconds: 50, heelButtockPx: 150 })).result.confidence).toBe("GREEN");
    const { S, result } = run(gen({ seconds: 50, heelButtockPx: 170 }));
    expect([S.valid, result.confidence, codes(result)]).toEqual([22, "AMBER", ["SITUP_HEEL_GAP"]]);
    expect(result.reasons[0].params).toMatchObject({ gapCm: 34, limit: 30 });
    expect(renderReason(result.reasons[0], "en")).toContain("34");
    expect(renderReason(result.reasons[0], "hi")).toContain("34");
  });
  it("the scale is the athlete's measured height (hip to ankle is 47.5% of it)", () => {
    // 170 cm: 0.475 * 170 = 80.75 cm over 400 px = 0.2019 cm per px; 170 px is 34.3 cm
    const { result } = run(gen({ seconds: 50, heelButtockPx: 170 }), { scale: { refHeightCm: 170 } });
    expect(codes(result)).toEqual(["SITUP_HEEL_GAP"]);
    expect(result.reasons[0].params?.gapCm).toBeCloseTo(34.3, 0);
  });
  it("no scale (no measured height) is AMBER with a reason: the heel distance cannot be checked", () => {
    const { S, result } = run(gen({ seconds: 50 }), { scale: null });
    expect([S.valid, result.confidence, codes(result)]).toEqual([22, "AMBER", ["SITUP_HEEL_GAP_UNVERIFIED"]]);
    expect(result.reasons[0].params).toMatchObject({ why: "SITUP_WHY_NO_SCALE" });
    expect(renderReason(result.reasons[0], "en")).toMatch(/measured/i);
  });
  it("a heel that is not seen is AMBER with a reason, never a pass", () => {
    const { S, result } = run(gen({ seconds: 50, heelSeen: false }));
    expect([S.valid, result.confidence, codes(result)]).toEqual([22, "AMBER", ["SITUP_HEEL_GAP_UNVERIFIED"]]);
    expect(result.reasons[0].params).toMatchObject({ why: "SITUP_WHY_HEEL_HIDDEN" });
  });
  it("the back of the body not found (no body outline, so no buttocks) is AMBER with a reason: the hip is never used in its place", () => {
    const { S, result } = run(gen({ seconds: 50, heelButtockPx: null }));
    expect([S.valid, result.confidence, codes(result)]).toEqual([22, "AMBER", ["SITUP_HEEL_GAP_UNVERIFIED"]]);
    expect(result.reasons[0].params).toMatchObject({ why: "SITUP_WHY_NO_BUTTOCK" });
  });
  it("the buttocks are read in only a few frames: enough (MIN_BUTTOCK_SAMPLES) is needed, fewer is AMBER", () => {
    const few = gen({ seconds: 50, heelButtockPx: null });
    few.slice(0, MIN_BUTTOCK_SAMPLES - 1).forEach(f => {
      f.heelButtockPx = 120;
    });
    expect(codes(run(few).result)).toEqual(["SITUP_HEEL_GAP_UNVERIFIED"]);
    const enough = gen({ seconds: 50, heelButtockPx: null });
    enough.slice(0, MIN_BUTTOCK_SAMPLES + 2).forEach(f => {
      f.heelButtockPx = 120;
    });
    expect(run(enough).result.confidence).toBe("GREEN");
  });
  it("only the first rep's frames give the distance: later readings are not used", () => {
    const fr = gen({ seconds: 50, heelButtockPx: 120 });
    edit(fr, 10, 50, f => {
      f.heelButtockPx = 400;
    });
    expect(run(fr).result.confidence).toBe("GREEN");
  });
  // evalSitUps: the rear of the body outline (the segmentation mask) at the hip row, read once the athlete has curled
  // up (the back is then off the floor, so
  // the outline at the hip row ends at the buttocks; lying flat the outline at that row runs on to the head).
  /**
   * A mask (the page's shape) with one filled rectangle, fractions of the frame.
   * @param {number} x0
   * @param {number} x1
   * @param {number} y0
   * @param {number} y1
   */
  const maskRect = (x0, x1, y0, y1, w = 360, h = 640) => {
    const data = new Float32Array(w * h);
    for (let r = Math.floor(y0 * h); r < Math.ceil(y1 * h); r++)
      for (let c = Math.floor(x0 * w); c < Math.ceil(x1 * w); c++) data[r * w + c] = 1;
    return { data, w, h, thr: 0.5 };
  };
  const HEEL = /** @type {[number, number, number]} */ ([29, 0.62, 0.69]);
  it("evalSitUps: curled up, the buttocks are the rear of the outline at the hip row; the heel-to-buttocks distance is along the floor", () => {
    const r = evalSitUps(pose([...CURLED_UP, HEEL]), maskRect(0.25, 0.55, 0.55, 0.7), 720, 1280);
    if (!r.postureOk) throw new Error("the frame should be usable");
    expect([r.heelSeen, r.buttockSeen]).toEqual([true, true]);
    expect(r.heelButtockPx).toBeCloseTo(Math.abs(0.62 * 720 - 0.25 * 720), -1);
  });
  it("evalSitUps: the same with the feet on the left (mirrored)", () => {
    const mirrored = CURLED_UP.map(([i, x, y]) => /** @type {[number, number, number]} */ ([i, 1 - x, y]));
    const r = evalSitUps(pose([...mirrored, [29, 1 - 0.62, 0.69]]), maskRect(0.45, 0.75, 0.55, 0.7), 720, 1280);
    if (!r.postureOk) throw new Error("the frame should be usable");
    expect(r.heelButtockPx).toBeCloseTo(Math.abs((1 - 0.62) * 720 - 0.75 * 720), -1);
  });
  it("evalSitUps: no body outline (no mask) gives null, not the hip, and the heel is still seen", () => {
    const r = evalSitUps(pose([...CURLED_UP, HEEL]), null, 720, 1280);
    if (!r.postureOk) throw new Error("the frame should be usable");
    expect([r.heelSeen, r.buttockSeen, r.heelButtockPx]).toEqual([true, false, null]);
  });
  it("evalSitUps: lying flat the outline is not read (it would run on to the head): null", () => {
    const r = evalSitUps(pose([...LYING_FLAT, [29, 0.58, 0.69]]), maskRect(0.1, 0.62, 0.6, 0.7), 720, 1280);
    if (!r.postureOk) throw new Error("the frame should be usable");
    expect([r.heelSeen, r.heelButtockPx]).toEqual([true, null]);
    expect(r.legPx).toBeGreaterThan(0);
  });
  it("evalSitUps: an outline that does not contain the hip (another person's) gives null", () => {
    const r = evalSitUps(pose([...CURLED_UP, HEEL]), maskRect(0.7, 0.9, 0.55, 0.7), 720, 1280);
    if (!r.postureOk) throw new Error("the frame should be usable");
    expect(r.heelButtockPx).toBeNull();
  });
  it("evalSitUps: a hidden heel gives no distance even with an outline", () => {
    const r = evalSitUps(pose(CURLED_UP), maskRect(0.25, 0.55, 0.55, 0.7), 720, 1280);
    if (!r.postureOk) throw new Error("the frame should be usable");
    expect([r.heelSeen, r.heelButtockPx]).toEqual([false, null]);
  });
});

describe("Test 9 can't verify, so AMBER with a reason: too few usable frames in the window", () => {
  it("MIN_USABLE_FRAME_SHARE of the frames after 'go' must have a usable pose, else AMBER with SITUP_FRAMES_MISSING (the count stands)", () => {
    expect(MIN_USABLE_FRAME_SHARE).toBeGreaterThan(0);
    const fr = gen({ seconds: 50 });
    fr.forEach((f, i) => {
      if (i % 2) {
        f.postureOk = false;
      }
    }); // every second frame has no usable pose
    const { result } = run(fr);
    expect(codes(result)).toContain("SITUP_FRAMES_MISSING");
    expect(result.confidence).toBe("AMBER");
  });
  it("a set with a usable pose in every frame has no such reason", () => {
    expect(codes(run(gen({ seconds: 50 })).result)).toEqual([]);
  });
});

describe("senior review round 1: the heel readings come from the first GAP_REPS reps", () => {
  it("readings in the third rep count (a bad third rep makes the set amber); readings after the third rep do not", () => {
    const third = gen({ seconds: 50 });
    edit(third, 3.7, 5.6, f => {
      f.heelButtockPx = 400;
    }); // while the third rep is going on (reps end at about 1.68, 3.68, 5.68 s)
    expect(codes(run(third).result)).toEqual(["SITUP_HEEL_GAP"]);
    const after = gen({ seconds: 50 });
    edit(after, 5.7, 50, f => {
      f.heelButtockPx = 400;
    });
    expect(run(after).result.confidence).toBe("GREEN");
  });
  it("GAP_REPS is a threshold a replay can change", () => {
    expect(Object.keys(SITUP_THRESHOLDS)).toContain("GAP_REPS");
  });
});
