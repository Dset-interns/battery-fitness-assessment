// The jump rules that sit behind the protocol profile (src/protocol/jumpRules.js): what the KHOJ handbook says for
// the Standing Broad Jump
// (measure from the take-off line) and the Standing Vertical Jump (heels down at the standing reach). Written from
// the handbook text.
import { describe, it, expect } from "vitest";
import { jumpRulesFor, jumpRules } from "@src/protocol/jumpRules.js";
import { ACTIVE_PROFILE } from "@src/protocol/active.js";

describe('KHOJ Test 5: "The measurement is taken from take- off line to the nearest point of contact on the landing (back of the heels)"', () => {
  it("under KHOJ_2026 the broad jump is measured from the take-off line, and the heels are the landing point", () => {
    expect(jumpRulesFor("KHOJ_2026")).toMatchObject({
      broadJumpMeasuredFrom: "take_off_line",
      broadJumpLandingPoint: "rear_heel",
    });
  });
  it("names the clause it comes from", () => {
    expect(jumpRulesFor("KHOJ_2026").sources.broadJump).toMatch(/KHOJ.*Test 5/);
  });
});

describe('KHOJ Test 4: "touch the marked scale ... without raising heels"', () => {
  it("under KHOJ_2026 the heels are checked at the standing reach, and the clause is named", () => {
    const r = jumpRulesFor("KHOJ_2026");
    expect(r.verticalHeelsDownChecked).toBe(true);
    expect(r.sources.verticalJump).toMatch(/KHOJ.*Test 4/);
  });
});

describe("the profile switch", () => {
  it("the Concept Note profile keeps the athlete's toe as the reference and says that this is unverified (the Concept Note text is not on this machine)", () => {
    const r = jumpRulesFor("CONCEPT_NOTE_V3");
    expect(r.broadJumpMeasuredFrom).toBe("athlete_toe");
    expect(r.unverified.length).toBeGreaterThan(0);
  });
  it("an unknown profile is an error, never a silent default", () => {
    expect(() => jumpRulesFor("NOPE")).toThrow(/Unknown protocol profile/);
  });
  it("the active rules are those of the active profile (default KHOJ_2026)", () => {
    expect(ACTIVE_PROFILE).toBe("KHOJ_2026");
    expect(jumpRules()).toEqual(jumpRulesFor(ACTIVE_PROFILE));
  });
});
