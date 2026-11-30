import { describe, it, expect } from "vitest";
import { rulesFor, compareProfiles, PROFILE_NAMES } from "../../src/protocol/profiles.js";
import { ACTIVE_PROFILE, rules } from "../../src/protocol/active.js";

const A = (age, gender) => ({ age, gender });

describe("KHOJ_2026: no rule depends on age", () => {
  for (const age of [8, 11, 12, 13, 16, 40]) {
    it(`age ${age}: 45 s sit-ups, 800 m, same attempts`, () => {
      const r = rulesFor("KHOJ_2026", A(age, "M"));
      expect(r.sitUpWindowSec).toBe(45);
      expect(r.enduranceMeters).toBe(800);
      expect(r.attempts).toMatchObject({ sit_ups: 1, endurance_run: 1, medicine_ball_throw: 3, sprint_30m: 2, shuttle_run: 1, sit_and_reach: 3, vertical_jump: 3, broad_jump: 3, height: 1, weight: 1 });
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
      const m = rulesFor("CONCEPT_NOTE_V3", A(age, "M")), f = rulesFor("CONCEPT_NOTE_V3", A(age, "F"));
      expect([m.sitUpWindowSec, m.enduranceMeters, m.ballKg, f.ballKg]).toEqual([sit, run, boy, girl]);
    });
  }
  it("ball is best of 2 and the 30 m run is best of 2", () => {
    const r = rulesFor("CONCEPT_NOTE_V3", A(14, "M"));
    expect(r.attempts.medicine_ball_throw).toBe(2);
    expect(r.attempts.sprint_30m).toBe(2);
  });
  it("says so when the age is missing, instead of picking a rule", () => {
    for (const bad of [undefined, null, NaN, "abc"]) {
      const r = rulesFor("CONCEPT_NOTE_V3", { age: bad, gender: "M" });
      expect([r.sitUpWindowSec, r.enduranceMeters, r.ballKg]).toEqual([null, null, null]);
    }
  });
  it("lists what has not yet been checked against the Concept Note text", () => {
    expect(rulesFor("CONCEPT_NOTE_V3", A(14, "M")).unverified.length).toBeGreaterThan(0);
    expect(rulesFor("KHOJ_2026", A(14, "M")).unverified).toEqual([]);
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
    expect(() => { "use strict"; r.attempts.sit_ups = 5; }).toThrow();
  });
  it("compareProfiles shows what changes for a 14-year-old boy if the Concept Note governs", () => {
    const c = compareProfiles(A(14, "M"));
    expect(Object.keys(c)).toEqual(PROFILE_NAMES);
    expect(c.KHOJ_2026.enduranceMeters).toBe(800);
    expect(c.CONCEPT_NOTE_V3.enduranceMeters).toBe(1600);
  });
});
