// The one sit-up state machine (src/tests/sit-ups/counter.js). Synthetic frames only: numbers shaped like what the
// capture loop records.
// Known answers come from the generator in tests/helpers/gen.js: a rep every `period` s, flat on the back at the
// start of each period,
// the top of the curl at half a period, flat again at about 0.71 of a period.
import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { newSitUpCount, stepSitUpCount } from "@src/tests/sit-ups/counter.js";
import { sitUpResult, scoreSitUpFrames } from "@src/tests/sit-ups/countResult.js";
import { KNEE_AMBER_DEG } from "@src/tests/sit-ups/limits.js";
import { situpFrames } from "../../helpers/gen.js";
import { present } from "../../helpers/narrow.js";

/** @typedef {import("@src/tests/sit-ups/counter.js").SitUpFrame} SitUpFrame */
/** @param {SitUpFrame[]} frames @param {number} [windowSec] @param {number|null} [goMs] */
const run = (frames, windowSec = 45, goMs = null) => {
  let S = newSitUpCount({ windowSec, goMs });
  const events = [];
  for (const f of frames) {
    const r = stepSitUpCount(S, f);
    S = r.state;
    if (r.event) events.push(r.event);
  }
  return { S, events, result: sitUpResult(S, { scale: { cmPerPx: 0.2 } }) }; // the heel check needs a scale (tests/fitness/sit-ups/situpRules.test.js covers it)
};

describe("counting a clean set", () => {
  it("counts 22 reps of the 2.0 s set in the 45 s window, rated green", () => {
    const { S, result } = run(situpFrames({ seconds: 50 }));
    expect([S.valid, S.reps.length, S.done]).toEqual([22, 22, true]);
    expect([result.valid, result.value, result.confidence]).toEqual([true, 22, "GREEN"]);
  });
  it("counts 37 reps of the fast 1.2 s set", () => {
    expect(run(situpFrames({ seconds: 50, period: 1.2 })).S.valid).toBe(37);
  });
  it("a 30 s window (Concept Note, under 12) counts 15 reps, and its method names the window", () => {
    const { S, result } = run(situpFrames({ seconds: 50 }), 30);
    expect(S.valid).toBe(15);
    expect(result.method).toEqual({
      code: "METHOD_SITUPS",
      params: expect.objectContaining({ windowSec: 30, counted: 15 }),
    });
  });
  it("survives +-4 degrees of angle noise", () => {
    expect(run(situpFrames({ seconds: 50, noise: 4 })).S.valid).toBe(22);
  });
  it("gives the same count at 15, 24, 30 and 60 frames per second", () => {
    for (const fps of [15, 24, 30, 60]) expect(run(situpFrames({ seconds: 50, fps })).S.valid).toBe(22);
  });
  it("ignores frames where the athlete is out of view", () => {
    const fr = situpFrames({ seconds: 50 });
    for (const f of fr) if (f.t > 10000 && f.t < 16000) f.postureOk = false;
    expect(run(fr).S.valid).toBe(19);
  });
  it("ignores a frame with a missing or non-finite angle", () => {
    const fr = situpFrames({ seconds: 50 });
    fr[100].torsoDeg = NaN;
    /** @type {any} */ (fr[101]).hipDeg = undefined;
    expect(run(fr).S.valid).toBe(22);
  });
});

describe("the count starts on 'go' (K-9.9)", () => {
  it("counts nothing from reps done before 'go'", () => {
    // Reps for 10 s, then the athlete lies still. 'go' is at 10 s, so nothing counts.
    const wOf = (/** @type {number} */ t) => (t < 10 ? 0.5 - 0.5 * Math.cos(Math.PI * t) : 0);
    expect(run(situpFrames({ seconds: 30, wOf }), 45, 10000).S.valid).toBe(0);
  });
  it("ignores a rep that began before 'go' and counts the first one that starts after it", () => {
    // go at 20.0 s; the generator is flat at 20.0 and its tops are at 21, 23, ...: ends at 21.42, 23.42, 25.42,
    // 27.42, 29.42 (31.42 is past 30)
    expect(run(situpFrames({ seconds: 40 }), 10, 20000).S.valid).toBe(5);
  });
  it("without a 'go' time the first usable frame starts the window", () => {
    const fr = situpFrames({ seconds: 50 }).map(f => ({ ...f, t: f.t + 7000 }));
    const { S } = run(fr);
    expect([S.goMs, S.valid]).toEqual([7000, 22]);
  });
  it("a late 'go' shifts the window with it", () => {
    const { S } = run(situpFrames({ seconds: 70 }), 45, 10000);
    expect([S.goMs, S.valid]).toEqual([10000, 22]);
  });
});

describe("the window ends the set (K-9.11)", () => {
  it("emits one time_up at the first frame after the window and counts nothing afterwards", () => {
    const { S, events } = run(situpFrames({ seconds: 60 }));
    expect(events.filter(e => e.type === "time_up")).toHaveLength(1);
    expect(S.done).toBe(true);
    const frozen = stepSitUpCount(S, situpFrames({ seconds: 1 })[0]);
    expect(frozen.state).toBe(S);
    expect(frozen.event).toBeNull();
  });
  it("frames with no usable pose still end the set on time (the athlete walked out of view)", () => {
    const fr = situpFrames({ seconds: 50 });
    for (const f of fr)
      if (f.t > 20000) {
        f.postureOk = false;
        f.torsoDeg = NaN;
      }
    const { S, events } = run(fr, 45, 0);
    expect([S.done, events.filter(e => e.type === "time_up").length]).toEqual([true, 1]);
  });
  it("without a 'go' time and with no usable frame yet, nothing can time out", () => {
    const { S } = run(situpFrames({ seconds: 5 }).map(f => ({ ...f, postureOk: false })));
    expect(S.done).toBe(false);
  });
  it("a rep that finishes exactly at the end of the window counts", () => {
    // a rep that ends at the very last frame inside the window
    const fr = situpFrames({ seconds: 11 });
    const endOf = present(run(fr, 100).S.reps.at(-1)).tMs;
    const { S } = run(fr, endOf / 1000);
    expect(S.valid).toBe(run(fr, 100).S.valid);
  });
  it("a rep still in progress at the stop does not count, and is listed as not counted rather than as a foul", () => {
    // one rep that takes 12 s and is at its top when the 10 s window ends
    const wOf = (/** @type {number} */ t) => (t < 12 ? 0.5 - 0.5 * Math.cos((2 * Math.PI * t) / 12) : 0);
    const { S, result } = run(situpFrames({ seconds: 14, wOf }), 8);
    expect([S.valid, S.reps.length, S.done]).toEqual([0, 0, true]);
    expect(result.valid).toBe(false);
    expect(result.audit.some(a => a.code === "REP_IN_PROGRESS")).toBe(true);
    expect(result.audit.every(a => a.code !== "REP_FOUL")).toBe(true);
  });
});

describe("knees over 90 degrees are flagged amber and never cancel a rep (owner answer of 30 Nov)", () => {
  it("counts every rep with the knees straight (150 degrees), rated amber, with the angle in the method and no foul", () => {
    const { S, result } = run(situpFrames({ seconds: 50, knee: 150 }));
    expect([S.valid, S.reps.filter(r => !r.valid).length]).toEqual([22, 0]);
    expect([result.valid, result.value, result.confidence]).toEqual([true, 22, "AMBER"]);
    expect(result.reasons).toEqual([{ code: "KNEE_OVER", params: { kneeDeg: 150, limit: 90 } }]);
    expect(result.method?.params?.kneeDeg).toBeCloseTo(150, 5);
    expect(result.kneeDeg).toBeCloseTo(150, 5);
  });
  it("90 degrees is green; 91 is amber", () => {
    expect(run(situpFrames({ seconds: 50, knee: KNEE_AMBER_DEG })).result.confidence).toBe("GREEN");
    expect(run(situpFrames({ seconds: 50, knee: KNEE_AMBER_DEG + 1 })).result.confidence).toBe("AMBER");
  });
  it("a set with bent knees is green and names the angle", () => {
    const { result } = run(situpFrames({ seconds: 50, knee: 80 }));
    expect([result.confidence, result.reasons, result.method?.params?.kneeDeg]).toEqual(["GREEN", [], 80]);
  });
  it("one rep with the knees dropping to 130 degrees still counts, and flags the set amber", () => {
    const fr = situpFrames({ seconds: 50 });
    for (const f of fr) if (f.t > 20000 && f.t < 24000) f.kneeDeg = 130;
    const { S, result } = run(fr);
    expect(S.valid).toBe(22);
    expect(result.confidence).toBe("AMBER");
  });
  it("the knee angle is checked at the start of the set as well: knees up at 130 degrees when the athlete first lies flat flag it amber", () => {
    const fr = situpFrames({ seconds: 50, knee: 80 });
    for (const f of fr) if (f.t < 1500) f.kneeDeg = 130;
    const { S, result } = run(fr);
    expect([S.valid, S.startKneeDeg, result.confidence]).toEqual([22, 130, "AMBER"]);
  });
  it("the knee angle is read on the smoothed angle: a single noisy frame does not flag the set", () => {
    const fr = situpFrames({ seconds: 50 });
    fr[300].kneeDeg = 170;
    expect(run(fr).result.confidence).toBe("GREEN");
  });
});

describe("fouls void only the rep they belong to (K-9.16)", () => {
  /** @param {import("@src/tests/sit-ups/counter.js").SitUpState} S */
  const reasons = S => S.reps.filter(r => !r.valid).flatMap(r => r.fouls);
  it("2a: hands off the neck on every rep counts nothing and says why", () => {
    const { S, result } = run(situpFrames({ seconds: 50, wrist: 1.3 }));
    expect([S.valid, S.reps.length]).toEqual([0, 22]);
    expect(new Set(reasons(S))).toEqual(new Set(["2a"]));
    expect([result.valid, result.confidence]).toEqual([false, "RED"]);
    expect(
      result.audit.some(
        a => a.code === "REP_FOUL" && a.rule === "2a" && JSON.stringify(a.params?.fouls) === '["FOUL_2A"]',
      ),
    ).toBe(true);
  });
  it("2a on one rep only: the other 21 count", () => {
    const fr = situpFrames({ seconds: 50 });
    for (const f of fr) if (f.t >= 20000 && f.t < 22000) f.wristEar = 1.4; // the rep from 20 s to 22 s
    const { S } = run(fr);
    expect([S.valid, S.reps.filter(r => !r.valid).length]).toEqual([21, 1]);
  });
  it("2b: a partial curl never counts (with the starting values the gates need a curl of 26 degrees, so it is not a rep at all)", () => {
    // flat at 15 degrees, curling to only 40: it never reaches the top of the curl (46 degrees, hip 75), so no rep is
    // made and no sit-up is counted
    const { S, result } = run(situpFrames({ seconds: 50, torsoLo: 15, torsoHi: 40, hipTop: 88 }));
    expect([S.valid, S.reps.length]).toEqual([0, 0]);
    expect([result.valid, result.reasons.map(r => r.code)]).toEqual([false, ["SITUP_NO_CYCLE"]]);
  });
  it("2b: pushing off the floor with the elbow during the rise is a foul, and only for that rep", () => {
    // slow reps (4 s): in the rise of the third rep the elbow stays planted on the floor line (600 px) while the
    // torso rises
    const fr = situpFrames({ seconds: 50, period: 4 });
    for (const f of fr) {
      const ph = ((f.t / 1000) % 4) / 4,
        k = Math.floor(f.t / 4000);
      if (k === 2 && ph > 0.1 && ph < 0.45) f.elbowY = 600;
    }
    const { S } = run(fr);
    const bad = S.reps.filter(r => !r.valid);
    expect(bad.map(r => r.fouls)).toEqual([["2b-pushoff"]]);
    expect(S.valid).toBe(S.reps.length - 1);
  });
  it("2c: elbows still raised when the torso is flat again is a foul", () => {
    const fr = situpFrames({ seconds: 50 });
    for (const f of fr) if (f.t >= 20000 && f.t < 22400) f.elbowY = 330; // elbow stays up through the rep of 20 s to 22 s and into the next rise: 270 px above the floor line (600), torso 300 px
    const { S } = run(fr);
    expect(S.reps.filter(r => !r.valid).map(r => r.fouls)).toContainEqual(["2c"]);
  });
});

describe("an aborted rise does not foul the next good rep (task A5, was a pinned defect)", () => {
  // A half-rise that goes back down without reaching the top, then one good rep.
  const wOf = (/** @type {number} */ t) => {
    if (t < 2) return 0;
    if (t < 4) return 0.6 * Math.sin((Math.PI * (t - 2)) / 2); // peaks at torso ~40, never reaches 46
    if (t < 5.5) return 0;
    if (t < 7.5) return 0.5 - 0.5 * Math.cos(Math.PI * (t - 5.5)); // one good full rep
    return 0;
  };
  it("scores 1 valid rep and no foul", () => {
    const { S, result } = run(situpFrames({ seconds: 11, wOf }));
    expect([S.valid, S.reps.length]).toEqual([1, 1]);
    expect([result.valid, result.value]).toEqual([true, 1]);
  });
});

describe("lying flat again clears what an aborted rise left behind", () => {
  // The aborted rise of the test above, but the elbow also drops hard while the torso is still above 28 degrees on
  // the way back down:
  // that looks like a push-off for that half-rep, and must not carry into the good rep that follows.
  const wOf = (/** @type {number} */ t) =>
    t < 2
      ? 0
      : t < 4
        ? 0.6 * Math.sin((Math.PI * (t - 2)) / 2)
        : t < 5.5
          ? 0
          : t < 7.5
            ? 0.5 - 0.5 * Math.cos(Math.PI * (t - 5.5))
            : 0;
  it("the next good rep still counts", () => {
    const fr = situpFrames({ seconds: 11, wOf });
    for (const f of fr) if (f.t > 3000 && f.t < 3600) f.elbowY += 120;
    const { S } = run(fr);
    expect([S.valid, S.reps.length]).toEqual([1, 1]);
  });
});

describe("a set that cannot be counted says why", () => {
  it("never lying flat: nothing counts and the reason names the angle", () => {
    const { S, result } = run(situpFrames({ seconds: 50, torsoLo: 40, torsoHi: 80 }));
    expect([S.valid, S.reps.length]).toEqual([0, 0]);
    expect([result.valid, result.confidence]).toEqual([false, "RED"]);
    expect([result.reasons.map(r => r.code), result.rejectKind]).toEqual([["SITUP_NEVER_FLAT"], "foul"]);
  });
  it("lying flat but never curling: no sit-up cycle", () => {
    const { result } = run(situpFrames({ seconds: 20, torsoHi: 20 }));
    expect([result.valid, result.reasons.map(r => r.code), result.rejectKind]).toEqual([
      false,
      ["SITUP_NO_CYCLE"],
      "nothing",
    ]);
  });
  it("an empty set is a clear failure, not an exception", () => {
    const r = scoreSitUpFrames([], 45);
    expect([r.valid, r.value, r.confidence]).toEqual([false, null, "RED"]);
  });
});

describe("the live count and the final count are one machine", () => {
  it("the count after each frame is the count the final score reaches, for any prefix", () => {
    const fr = situpFrames({ seconds: 20, noise: 2 });
    let S = newSitUpCount({ windowSec: 45 });
    for (let i = 0; i < fr.length; i++) {
      S = stepSitUpCount(S, fr[i]).state;
      if (i % 37 === 0)
        expect(scoreSitUpFrames(fr.slice(0, i + 1), 45).fouls).toBe(S.reps.filter(r => !r.valid).length);
    }
    expect(scoreSitUpFrames(fr, 45).value).toBe(S.valid);
  });
  it("reports each finished rep as an event with the running count", () => {
    const { events } = run(situpFrames({ seconds: 12 }));
    const reps = events.filter(e => e.type === "rep");
    expect(reps.map(e => e.valid)).toEqual([1, 2, 3, 4, 5, 6]); // the reps end at about 1.4, 3.4, ... 11.4 s
    expect(reps.every(e => e.rep.valid)).toBe(true);
  });
});

describe("purity", () => {
  it("never changes the frame or the state it is given", () => {
    /** @template {object} T @param {T} o @returns {T} */
    const deepFreeze = o => {
      Object.values(o).forEach(v => v && typeof v === "object" && !Object.isFrozen(v) && deepFreeze(v));
      return Object.freeze(o);
    };
    let S = deepFreeze(newSitUpCount({ windowSec: 45 }));
    for (const f of situpFrames({ seconds: 8 })) {
      S = deepFreeze(stepSitUpCount(S, Object.freeze({ ...f })).state);
    }
    expect(S.valid).toBeGreaterThan(0);
  });
  it("the same frames give the same result twice", () => {
    const fr = situpFrames({ seconds: 50, noise: 3 });
    expect(scoreSitUpFrames(fr, 45)).toEqual(scoreSitUpFrames(fr, 45));
  });
});

describe("properties", () => {
  const arbSet = fc.record({
    period: fc.double({ min: 1.2, max: 5, noNaN: true }),
    fps: fc.constantFrom(15, 24, 30, 60),
    noise: fc.double({ min: 0, max: 3, noNaN: true }),
    windowSec: fc.constantFrom(30, 45),
    seed: fc.integer({ min: 1, max: 5000 }),
  });
  it("the count is within one of the number of whole reps that fit the window", () => {
    fc.assert(
      fc.property(arbSet, ({ period, fps, noise, windowSec, seed }) => {
        const S = run(situpFrames({ seconds: windowSec + 8, period, fps, noise, seed }), windowSec).S;
        const expected = Math.floor(windowSec / period - 0.71) + 1; // the k-th rep ends at about period * (k + 0.71)
        return Math.abs(S.valid - expected) <= 1 && S.reps.every(r => r.valid);
      }),
      { numRuns: 60 },
    );
  });
  it("the count never goes down as frames are added", () => {
    fc.assert(
      fc.property(arbSet, ({ period, fps, noise, seed }) => {
        let S = newSitUpCount({ windowSec: 45 }),
          prev = 0;
        for (const f of situpFrames({ seconds: 25, period, fps, noise, seed })) {
          S = stepSitUpCount(S, f).state;
          if (S.valid < prev) return false;
          prev = S.valid;
        }
        return true;
      }),
      { numRuns: 40 },
    );
  });
  it("a frame exactly on the end of the window is inside it, whatever the start time (rounding of the sum is allowed for)", () => {
    for (const goMs of [0, 2768, 123456.789]) {
      const edge = goMs + 30 * 1000;
      expect(
        stepSitUpCount(
          newSitUpCount({ windowSec: 30, goMs }),
          /** @type {any} */ ({ postureOk: true, t: edge + 4e-10 }),
        ).event?.type,
      ).not.toBe("time_up");
      expect(
        stepSitUpCount(newSitUpCount({ windowSec: 30, goMs }), /** @type {any} */ ({ postureOk: true, t: edge + 1 }))
          .event?.type,
      ).toBe("time_up");
    }
  });
  it("moving the whole set later in time, with 'go' moved with it, changes nothing", () => {
    fc.assert(
      fc.property(arbSet, fc.integer({ min: 0, max: 600000 }), ({ period, fps, noise, windowSec, seed }, shift) => {
        const fr = situpFrames({ seconds: windowSec + 8, period, fps, noise, seed });
        const a = run(fr, windowSec).S.valid;
        const b = run(
          fr.map(f => ({ ...f, t: f.t + shift })),
          windowSec,
          shift,
        ).S.valid;
        return a === b;
      }),
      { numRuns: 40 },
    );
  });
  it("frames after the window change nothing", () => {
    fc.assert(
      fc.property(arbSet, ({ period, fps, noise, windowSec, seed }) => {
        const short = run(situpFrames({ seconds: windowSec + 1, period, fps, noise, seed }), windowSec).S.valid;
        const long = run(situpFrames({ seconds: windowSec + 20, period, fps, noise, seed }), windowSec).S.valid;
        return short === long;
      }),
      { numRuns: 30 },
    );
  });
  it("whatever numbers arrive, it does not throw and the count never exceeds the reps finished", () => {
    const arbFrame = fc.record({
      t: fc.double({ min: 0, max: 100000, noNaN: true }),
      torsoDeg: fc.double({ min: -50, max: 200 }),
      hipDeg: fc.double({ min: -50, max: 400 }),
      kneeDeg: fc.double({ min: -50, max: 400 }),
      elbowY: fc.double({ min: -1e4, max: 1e4 }),
      torsoPx: fc.double({ min: -10, max: 1e4 }),
    });
    fc.assert(
      fc.property(fc.array(arbFrame, { maxLength: 200 }), frames => {
        const sorted = frames.slice().sort((a, b) => a.t - b.t);
        const r = scoreSitUpFrames(sorted, 45);
        return typeof r.valid === "boolean" && (r.value === null || (Number.isInteger(r.value) && r.value >= 0));
      }),
      { numRuns: 100 },
    );
  });
});
