// KHOJ Test 9 Rules 2b and 2c for sit-ups: elbows forward without pushing off the floor, and flat again at the end
// (src/tests/sit-ups/judge.js).
import { describe, it, expect } from "vitest";
import { newSitUpCount, stepSitUpCount } from "@src/tests/sit-ups/counter.js";
import { sitUpResult, notCountedText } from "@src/tests/sit-ups/countResult.js";
import { PUSHOFF_TORSO_RISE_DEG } from "@src/tests/sit-ups/limits.js";
import { evalSitUps } from "@src/tests/sit-ups/measure.js";
import { renderReason, CATALOGUE } from "@src/scoring/reasons.js";
import { situpFrames, pose, LYING_FLAT } from "../../helpers/gen.js";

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

describe('KHOJ Test 9 Rule 2b: "Bring both elbows forward in starting to sit up without pushing off the floor with the elbow"', () => {
  it("2b: a push-off is the elbow staying within the floor tolerance of the heel line after the torso has risen PUSHOFF_TORSO_RISE_DEG above that rep's own flat angle", () => {
    const fr = gen({ seconds: 50 });
    edit(fr, 20, 21, f => {
      f.elbowY = 600;
    }); // the elbow stays on the floor (floorY 600) through the whole rise of the rep of 20 s to 22 s
    const { S } = run(fr);
    expect(bad(S)).toEqual([["2b-pushoff"]]);
    expect(S.valid).toBe(21);
  });
  it("2b: the baseline is the rep's own: a flat torso of 4 degrees makes 21 degrees a rise of 15 (no fixed 32 degrees)", () => {
    const fr = gen({ seconds: 50, torsoLo: 4, period: 4 }); // slow reps: the torso is between 21 and 35 degrees for about 0.4 s
    edit(fr, 20, 22, f => {
      if (f.torsoDeg < 35) f.elbowY = 600;
    }); // planted only while the torso is under 35 degrees: under the old fixed 32 degrees this was never looked at
    expect(bad(run(fr).S)).toEqual([["2b-pushoff"]]);
  });
  it("2b: with a flat torso of 18 degrees a planted elbow below 33 degrees is not yet a rise of 15 (measured from the rep's own baseline); above it is a push-off", () => {
    const early = gen({ seconds: 50, torsoLo: 18, period: 4 });
    edit(early, 20, 22, f => {
      if (f.torsoDeg < 32) f.elbowY = 600;
    });
    expect([bad(run(early).S), run(early).S.valid]).toEqual([[], 11]);
    const late = gen({ seconds: 50, torsoLo: 18, period: 4 });
    edit(late, 20, 22, f => {
      if (f.torsoDeg < 40) f.elbowY = 600;
    });
    expect(bad(run(late).S)).toEqual([["2b-pushoff"]]);
  });
  it("2b: a rise of 14 degrees over the flat angle is not a push-off, 16 is (the constant is in degrees)", () => {
    // flat angle 8: a planted elbow while the torso is under 8 + 14 is not yet a rise of 15
    const under = gen({ seconds: 50, torsoLo: 8, period: 4 });
    edit(under, 20, 22, f => {
      if (f.torsoDeg < 8 + PUSHOFF_TORSO_RISE_DEG - 1) f.elbowY = 600;
    });
    expect(bad(run(under).S)).toEqual([]);
    const over = gen({ seconds: 50, torsoLo: 8, period: 4 });
    edit(over, 20, 22, f => {
      if (f.torsoDeg < 8 + PUSHOFF_TORSO_RISE_DEG + 10) f.elbowY = 600;
    });
    expect(bad(run(over).S)).toEqual([["2b-pushoff"]]);
  });
  it("2b: an elbow that leaves the floor with the torso is not a push-off", () => {
    expect(bad(run(gen({ seconds: 50 })).S)).toEqual([]);
  });
  it("2b: the push-off needs an elbow within ELBOW_FLAT_TOLERANCE_RATIO of the floor line (0.24 planted, 0.26 off the floor)", () => {
    // elbow 0.24 of the torso (72 px of 300) above the floor all through the rise: planted. 0.26 (78 px): off the
    // floor.
    const planted = gen({ seconds: 50 });
    edit(planted, 20, 21, f => {
      f.elbowY = 600 - 0.24 * 300;
    });
    const lifted = gen({ seconds: 50 });
    edit(lifted, 20, 21, f => {
      f.elbowY = 600 - 0.26 * 300;
    });
    expect(bad(run(planted).S)).toEqual([["2b-pushoff"]]);
    expect(bad(run(lifted).S)).toEqual([]);
  });
  it('2b: "elbows not forward" is its own foul: the elbow stays behind the shoulder at the top of the curl', () => {
    const fr = gen({ seconds: 50 });
    edit(fr, 20, 22, f => {
      f.elbowFwd = -0.1;
    });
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
    expect(seen.elbowY).toBeCloseTo(0.68 * 1280, 6);
  });
  it("2b: a hidden elbow (never seen) is AMBER with SITUP_2B_UNVERIFIED, SITUP_2C_UNVERIFIED and SITUP_INCOMPLETE_UNVERIFIED, and the reps still count", () => {
    const fr = gen({ seconds: 50 });
    for (const f of fr) {
      f.elbowY = null;
      f.elbowFwd = null;
      f.elbowKnee = null;
    }
    const { S, result } = run(fr);
    expect([S.valid, result.confidence]).toEqual([22, "AMBER"]);
    expect(codes(result)).toEqual(["SITUP_2B_UNVERIFIED", "SITUP_2C_UNVERIFIED", "SITUP_INCOMPLETE_UNVERIFIED"]);
    expect(bad(S)).toEqual([]);
  });
  it("2b: an elbow seen in fewer than 30% of a rep's moving frames is hidden; 40% is enough", () => {
    const few = gen({ seconds: 50 });
    few.forEach((f, i) => {
      if (i % 10 >= 2) {
        f.elbowY = null;
        f.elbowFwd = null;
        f.elbowKnee = null;
      }
    });
    expect(codes(run(few).result)).toContain("SITUP_2B_UNVERIFIED");
    const enough = gen({ seconds: 50 });
    enough.forEach((f, i) => {
      if (i % 10 >= 4) {
        f.elbowY = null;
        f.elbowFwd = null;
        f.elbowKnee = null;
      }
    });
    const r = run(enough).result;
    expect([r.confidence, codes(r)]).toEqual(["GREEN", []]);
  });
  it("INCOMPLETE_REP: elbows that never reach the knees make an incomplete sit-up: not counted, and not a 2b foul", () => {
    const fr = gen({ seconds: 50, elbowKneeTop: 0.9 });
    const { S, result } = run(fr);
    expect([S.valid, S.reps.length, S.reps.every(r => r.incomplete && r.fouls.length === 0 && !r.valid)]).toEqual([
      0,
      22,
      true,
    ]);
    expect(result.valid).toBe(false);
    // The athlete's own failure uses the attempt (the owner's attempts rule: only technical rejections are free),
    // like SITUP_ALL_FOULED.
    expect([codes(result), result.rejectKind]).toEqual([["SITUP_ALL_INCOMPLETE"], "foul"]);
    expect(CATALOGUE.SITUP_ALL_INCOMPLETE.foul).toBe(true);
    expect(result.fouls, "no foul is recorded").toBe(0);
    expect(
      result.audit
        .filter(a => a.code !== "REP_IN_PROGRESS")
        .every(a => a.code === "REP_INCOMPLETE" && a.rule === undefined),
    ).toBe(true);
  });
  it("INCOMPLETE_REP: one incomplete rep among good ones is listed in the audit as incomplete, the others count, and the set stays green", () => {
    const fr = gen({ seconds: 50 });
    edit(fr, 20, 22, f => {
      f.elbowKnee = 0.9;
    });
    const { S, result } = run(fr);
    expect([S.valid, S.reps.filter(r => r.incomplete).length, result.fouls, result.confidence]).toEqual([
      21,
      1,
      0,
      "GREEN",
    ]);
    expect(result.audit.filter(a => a.code === "REP_INCOMPLETE").map(a => a.params?.n)).toEqual([11]);
  });
  it("INCOMPLETE_REP: no elbow-to-knee reading at all means the rep cannot be judged: it counts, and the set is AMBER with SITUP_INCOMPLETE_UNVERIFIED", () => {
    const fr = gen({ seconds: 50 });
    for (const f of fr) f.elbowKnee = null;
    const { S, result } = run(fr);
    expect([S.valid, result.confidence, codes(result)]).toEqual([22, "AMBER", ["SITUP_INCOMPLETE_UNVERIFIED"]]);
  });
  it("INCOMPLETE_REP is not a 2b foul: the rule of a not-counted rep is not named 2b, in the live words in either language", () => {
    const rep = {
      n: 1,
      valid: false,
      tMs: 1,
      fouls: [],
      incomplete: true,
      unverified: [],
      kneeDeg: 80,
      flatDeg: 8,
      curlDeg: 62,
    };
    expect(notCountedText(rep)).not.toMatch(/2b/);
    expect(renderReason({ code: "INCOMPLETE_REP" }, "en")).toMatch(/elbows.*knees/i);
    expect(renderReason({ code: "INCOMPLETE_REP" }, "hi")).toMatch(/\S/);
    expect(notCountedText({ ...rep, incomplete: false, fouls: ["2a"] })).toMatch(/2a/);
  });
});

describe('KHOJ Test 9 Rule 2c: "Return to the starting position with elbows flat on the surface before sitting up again"', () => {
  it("2c: the floor is the heel/ankle line, not the elbow's own height: an elbow that never comes down is a foul on every rep", () => {
    const fr = gen({ seconds: 50 });
    for (const f of fr) f.elbowY = 480; // 120 px (0.4 of the torso) above the floor line at 600, flat or curled
    const { S, result } = run(fr);
    expect([S.valid, S.reps.length, new Set(S.reps.flatMap(r => r.fouls))]).toEqual([0, 22, new Set(["2c"])]);
    expect(result.valid).toBe(false);
  });
  it("2c: the elbow may be 0.25 of the torso length above the floor line: 0.24 counts, 0.26 is a foul", () => {
    // the elbow holds that height through the whole return of the rep of 20 s to 22 s and until the next rise (22.4
    // s): "elbows flat on the surface before sitting up again"
    const ok = gen({ seconds: 50 });
    edit(ok, 21, 22.4, f => {
      f.elbowY = 600 - 0.24 * 300;
    });
    const foul = gen({ seconds: 50 });
    edit(foul, 21, 22.4, f => {
      f.elbowY = 600 - 0.26 * 300;
    });
    expect(bad(run(ok).S)).toEqual([]);
    expect(bad(run(foul).S)).toEqual([["2c"]]);
  });
  it("2c: no heel or ankle line (floor height missing) is AMBER with a reason, not a pass and not a foul", () => {
    const { S, result } = run(gen({ seconds: 50, floorY: null }));
    expect([S.valid, result.confidence, bad(S)]).toEqual([22, "AMBER", []]);
    expect(codes(result)).toEqual(["SITUP_2B_UNVERIFIED", "SITUP_2C_UNVERIFIED"]);
  });
  it("2c: evalSitUps puts the floor on the heel when it is seen, otherwise on the ankle", () => {
    const heel = evalSitUps(pose([...LYING_FLAT, [29, 0.58, 0.69]]), null, 720, 1280);
    const ankle = evalSitUps(pose(LYING_FLAT), null, 720, 1280);
    if (!heel.postureOk || !ankle.postureOk) throw new Error("the frames should be usable");
    expect([heel.floorY, heel.heelSeen]).toEqual([0.69 * 1280, true]);
    expect([ankle.floorY, ankle.heelSeen]).toEqual([0.66 * 1280, false]);
  });
});

describe("senior review round 1: the push-off tests that kill the survivors (min frames, the rep's own baseline, the run reset)", () => {
  const P = 600,
    L = 300; // the elbow on the floor line (planted) / well above it; the floor line is 600 and the torso 300 px
  /**
   * Frames at 30 fps from blocks of [torso, hip, elbowY, how many].
   * @param {Array<[number, number, number, number]>} list
   * @returns {SitUpFrame[]}
   */
  const blocks = list => {
    /** @type {SitUpFrame[]} */
    const out = [];
    let i = 0;
    for (const [torsoDeg, hipDeg, elbowY, n] of list)
      for (let k = 0; k < n; k++, i++) {
        out.push({
          postureOk: true,
          t: (i * 100) / 3,
          torsoDeg,
          hipDeg,
          kneeDeg: 80,
          elbowKnee: 0.4,
          wristEar: 0.4,
          elbowY,
          floorY: 600,
          elbowFwd: 0.5,
          heelSeen: true,
          heelButtockPx: 120,
          legPx: 400,
          torsoPx: 300,
        });
      }
    return out;
  };
  /**
   * One rep from a flat rest, a planted block, then a clean rise, top and return.
   * @param {number} flat
   * @param {number} rise
   * @param {number} planted
   */
  const oneRep = (flat, rise, planted) =>
    blocks([
      [flat, 130, P, 12],
      [rise, 130, P, planted],
      [rise + 12, 130, P, 1],
      [rise + 12, 130, L, 3],
      [60, 60, L, 6],
      [40, 130, L, 3],
      [flat, 130, P, 12],
    ]); // (the torso is smoothed over 3 frames, so the first frame after the block still reads as risen)
  const fouls = (/** @type {SitUpFrame[]} */ fr) => run(fr).S.reps.map(r => r.fouls);
  it("PUSHOFF_MIN_FRAMES: a planted elbow for 2 frames while risen is not a push-off, 3 frames in a row is", () => {
    expect(fouls(oneRep(8, 30, 2))).toEqual([[]]);
    expect(fouls(oneRep(8, 30, 3))).toEqual([["2b-pushoff"]]);
  });
  it("the run must be in a row: planted frames separated by a dip under the rise do not add up (the run is reset)", () => {
    const dip = /** @type {[number, number, number, number]} */ ([21, 130, P, 4]); // 13 degrees over the flat 8: not risen
    const planted = /** @type {[number, number, number, number]} */ ([30, 130, P, 2]);
    const fr = blocks([
      [8, 130, P, 12],
      planted,
      dip,
      planted,
      dip,
      planted,
      [40, 130, L, 4],
      [60, 60, L, 6],
      [40, 130, L, 3],
      [8, 130, P, 12],
    ]);
    expect(fouls(fr)).toEqual([[]]);
  });
  it("the baseline is that rep's own: rep 1 rests at 4 degrees, rep 2 at 18; a planted elbow at 18 + 14 is not a push-off, at 18 + 16 it is", () => {
    const mk = (/** @type {number} */ x) =>
      blocks([
        [4, 130, P, 40],
        [30, 130, L, 4],
        [60, 60, L, 6],
        [40, 130, L, 3],
        [18, 130, P, 12],
        [x, 130, P, 4],
        [45, 130, L, 3],
        [60, 60, L, 6],
        [40, 130, L, 3],
        [18, 130, P, 12],
      ]);
    expect(fouls(mk(32))[1]).toEqual([]);
    expect(fouls(mk(34))[1]).toEqual(["2b-pushoff"]);
  });
});
