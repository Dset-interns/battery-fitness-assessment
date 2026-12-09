// The Sit and Reach numbers that come from the governing document sit in src/protocol/sitReach.js and nowhere else.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { sitReachRules } from "@src/protocol/sitReach.js";
import { PROFILE_NAMES } from "@src/protocol/profiles.js";
import { ACTIVE_PROFILE } from "@src/protocol/active.js";

describe('KHOJ Test 3 numbers', () => {
  const r = sitReachRules("KHOJ_2026");
  it('"The scale should extend from 0 cm to 53 cm"', () => { expect([r.scaleStartCm, r.scaleEndCm]).toEqual([0, 53]); });
  it('"the 23 cm mark aligned exactly with the heel line"', () => { expect(r.heelLineCm).toBe(23); });
  it('"The athlete holds the maximum reaching position for 2 seconds"', () => { expect(r.holdMs).toBe(2000); });
  it('"keeping the heels approximately 30 cm (12 inches) apart"', () => { expect(r.heelGapCm).toBe(30); });
  it("cites the handbook sentence behind each number and has nothing unverified", () => {
    for (const k of ["scale", "heelLine", "hold", "heelGap"]) expect(r.sources[k], k).toMatch(/KHOJ Test 3/);
    expect(r.unverified).toEqual([]);
  });
  it("is frozen", () => { expect(Object.isFrozen(r)).toBe(true); expect(Object.isFrozen(r.sources)).toBe(true); });
});

describe("profiles", () => {
  it("every profile answers, and the active one is the default", () => {
    for (const p of PROFILE_NAMES) expect(sitReachRules(p).profile).toBe(p);
    expect(sitReachRules().profile).toBe(ACTIVE_PROFILE);
  });
  it("the Concept Note profile lists its numbers as inherited, not checked", () => { expect(sitReachRules("CONCEPT_NOTE_V3").unverified.length).toBeGreaterThan(0); });
  it("an unknown profile is an error, not a guess", () => { expect(() => sitReachRules("NOPE")).toThrow(/Unknown protocol profile/); });
});

describe("no Sit and Reach protocol number is hard-coded outside src/protocol (CLAUDE.md: protocol rules sit behind the profile switch)", () => {
  const html = fs.readFileSync(path.resolve(import.meta.dirname, "../../ios/iphone-pwa/index.html"), "utf8");
  it("the page never writes the 23 cm heel line next to the zero-mark setting", () => {
    expect(html.split("\n").filter(l => /boxZeroCm/.test(l) && /\b23(\.0)?\b/.test(l))).toEqual([]);
  });
  it("the page does not keep its own copy of the hold finder", () => { expect(html).not.toMatch(/function sitReachBestHold/); });
});
