// The rule sets, and which one is in use (src/protocol/profiles.js).
import { describe, it, expect } from "vitest";
import { rulesFor, compareProfiles, PROFILE_NAMES } from "@src/protocol/profiles.js";
import { ACTIVE_PROFILE, rules } from "@src/protocol/active.js";

/** @param {number|string|null} age @param {string} gender */
const A = (age, gender) => ({ age, gender });

describe("KHOJ_2026: no rule depends on age", () => {
  for (const age of [8, 11, 12, 13, 16, 40]) {
    it(`age ${age}: 45 s sit-ups, 800 m, same attempts`, () => {
      const r = rulesFor("KHOJ_2026", A(age, "M"));
      expect(r.sitUpWindowSec).toBe(45);
      expect(r.enduranceMeters).toBe(800);
      expect(r.attempts).toMatchObject({
        sit_ups: 1,
        endurance_run: 1,
        medicine_ball_throw: 3,
        sprint_30m: 2,
        shuttle_run: 1,
        sit_and_reach: 3,
        vertical_jump: 3,
        broad_jump: 3,
        height: Infinity,
        weight: Infinity,
      });
    });
  }
  it("ball weight follows gender only: 2 kg male, 1 kg female", () => {
    for (const age of [11, 12, 13]) {
      expect(rulesFor("KHOJ_2026", A(age, "M")).ballKg).toBe(2);
      expect(rulesFor("KHOJ_2026", A(age, "F")).ballKg).toBe(1);
    }
  });
  it("gives no weight for a gender the handbook does not cover, instead of guessing", () => {
    expect(rulesFor("KHOJ_2026", A(15, "O")).ballKg).toBeNull();
    expect(rulesFor("KHOJ_2026", { age: 15 }).ballKg).toBeNull();
  });
  it("works with a missing age", () => {
    expect(rulesFor("KHOJ_2026", { gender: "F" }).sitUpWindowSec).toBe(45);
  });
});

describe("CONCEPT_NOTE_V3: age at registration decides, and age 12 follows the 12+ rules (C30)", () => {
  const cases = [
    // age, sit-up s, endurance m, boy kg, girl kg
    [11, 30, 800, 1, 1],
    [12, 45, 1600, 2, 1],
    [13, 45, 1600, 2, 1],
  ];
  for (const [age, sit, run, boy, girl] of cases) {
    it(`age ${age}`, () => {
      const m = rulesFor("CONCEPT_NOTE_V3", A(age, "M")),
        f = rulesFor("CONCEPT_NOTE_V3", A(age, "F"));
      expect([m.sitUpWindowSec, m.enduranceMeters, m.ballKg, f.ballKg]).toEqual([sit, run, boy, girl]);
    });
  }
  it("ball is best of 2 (5.6) and the 30 m run is best of 2 (5.7)", () => {
    const r = rulesFor("CONCEPT_NOTE_V3", A(14, "M"));
    expect(r.attempts.medicine_ball_throw).toBe(2);
    expect(r.attempts.sprint_30m).toBe(2);
  });
  it("Sit and Reach, Vertical Jump and Broad Jump are 'best of multiple attempts': no number is given, so none is invented", () => {
    const r = rulesFor("CONCEPT_NOTE_V3", A(14, "M"));
    expect([r.attempts.sit_and_reach, r.attempts.vertical_jump, r.attempts.broad_jump]).toEqual([null, null, null]);
  });
  it("says so when the age is missing, instead of picking a rule", () => {
    for (const bad of [undefined, null, NaN, "abc", ""]) {
      const r = rulesFor("CONCEPT_NOTE_V3", { age: bad, gender: "M" });
      expect([r.sitUpWindowSec, r.enduranceMeters, r.ballKg]).toEqual([null, null, null]);
    }
  });
  it("a girl's ball weight does not need an age", () => {
    expect(rulesFor("CONCEPT_NOTE_V3", { gender: "F" }).ballKg).toBe(1);
  });
  it("cites the clause for every verified value", () => {
    const s = rulesFor("CONCEPT_NOTE_V3", A(14, "M")).sources;
    expect(s.sitUpWindowSec).toMatch(/5\.9/);
    expect(s.enduranceMeters).toMatch(/5\.10/);
    expect(s.ballKg).toMatch(/5\.6/);
    expect(s.attempts).toMatch(/5\.7/);
  });
  it("lists only what is genuinely unchecked: attempt counts the clauses do not give", () => {
    const u = rulesFor("CONCEPT_NOTE_V3", A(14, "M")).unverified;
    expect(u).toHaveLength(1);
    expect(u[0]).toMatch(/height, weight, shuttle_run, sit_ups, endurance_run/);
    expect(rulesFor("KHOJ_2026", A(14, "M")).unverified).toHaveLength(1); // KHOJ gives no number for Height and Weight
  });
});

describe("switching and safety", () => {
  it("the active profile is KHOJ_2026 and one line in active.js changes it", () => {
    expect(ACTIVE_PROFILE).toBe("KHOJ_2026");
    expect(rules(A(11, "M")).sitUpWindowSec).toBe(45);
  });
  it("an unknown profile is an error, not a silent default", () => {
    expect(() => rulesFor("OLD_APP", A(12, "M"))).toThrow(/Unknown protocol profile/);
  });
  it("returned rules cannot be modified by a caller", () => {
    const r = rulesFor("KHOJ_2026", A(12, "M"));
    expect(Object.isFrozen(r)).toBe(true);
    expect(Object.isFrozen(r.attempts)).toBe(true);
    expect(() => {
      "use strict";
      /** @type {any} */ (r.attempts).sit_ups = 5;
    }).toThrow();
  });
  it("compareProfiles shows what changes for a 14-year-old boy if the Concept Note governs", () => {
    const c = compareProfiles(A(14, "M"));
    expect(Object.keys(c)).toEqual(PROFILE_NAMES);
    expect(c.KHOJ_2026.enduranceMeters).toBe(800);
    expect(c.CONCEPT_NOTE_V3.enduranceMeters).toBe(1600);
  });
});

describe("permittedAttempts: the count the screen shows", () => {
  it("KHOJ: ball 3, 30 m 2, shuttle 1, sit-ups 1, sit and reach 3", async () => {
    const { rulesFor, permittedAttempts } = await import("@src/protocol/profiles.js");
    const r = rulesFor("KHOJ_2026", { age: 16, gender: "M" });
    expect(
      ["medicine_ball_throw", "sprint_30m", "shuttle_run", "sit_ups", "sit_and_reach"].map(
        k => permittedAttempts(r, k).count,
      ),
    ).toEqual([3, 2, 1, 1, 3]);
  });
  it("Concept Note: ball 2, and the three 'best of multiple attempts' tests allow 3 but are marked inexact", async () => {
    const { rulesFor, permittedAttempts } = await import("@src/protocol/profiles.js");
    const r = rulesFor("CONCEPT_NOTE_V3", { age: 16, gender: "M" });
    expect(permittedAttempts(r, "medicine_ball_throw")).toEqual({ count: 2, exact: true });
    for (const k of ["sit_and_reach", "vertical_jump", "broad_jump"])
      expect(permittedAttempts(r, k)).toEqual({ count: 3, exact: false });
  });
  it("an unknown test is an error", async () => {
    const { rulesFor, permittedAttempts } = await import("@src/protocol/profiles.js");
    expect(() => permittedAttempts(rulesFor("KHOJ_2026", {}), "nonsense")).toThrow(/Unknown test/);
  });
});
