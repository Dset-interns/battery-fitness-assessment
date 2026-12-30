// Test instructions as bullets with "More detail" (UX minimum, owner decision 8 Dec 2026).
import { describe, it, expect } from "vitest";
import { guideSentences, guideBullets, GUIDE_LEAD_BULLETS } from "@src/tests/shared/guideBullets.js";

describe("guide bullets", () => {
  it("one bullet per sentence; a decimal number or a range does not end a sentence", () => {
    expect(
      guideSentences("Hold the phone about 2.5 m from the wall. Floor tape 0–53 cm in the middle. Sit up straight."),
    ).toEqual(["Hold the phone about 2.5 m from the wall.", "Floor tape 0–53 cm in the middle.", "Sit up straight."]);
  });
  it("an abbreviation (e.g.) does not end a sentence", () => {
    expect(guideSentences("Use a marker (e.g. a tape strip) on the floor. Stand still.")).toEqual([
      "Use a marker (e.g. a tape strip) on the floor.",
      "Stand still.",
    ]);
  });
  it("Hindi text is split at the danda", () => {
    expect(guideSentences("फ़ोन स्थिर पकड़ें। एथलीट सीधा खड़ा हो।")).toEqual(["फ़ोन स्थिर पकड़ें।", "एथलीट सीधा खड़ा हो।"]);
  });
  it("the first three are shown and the rest are behind More detail; a short text has no More detail; no words are lost", () => {
    const text = "One. Two. Three. Four. Five.";
    expect(GUIDE_LEAD_BULLETS).toBe(3);
    expect(guideBullets(text)).toEqual({ lead: ["One.", "Two.", "Three."], more: ["Four.", "Five."] });
    expect(guideBullets("One. Two.")).toEqual({ lead: ["One.", "Two."], more: [] });
    const g = guideBullets("A b c. D e f. G h i. J k l. M n o.");
    expect([...g.lead, ...g.more].join(" ")).toBe("A b c. D e f. G h i. J k l. M n o.");
  });
  it("empty or missing text gives no bullets", () => {
    expect(guideBullets("")).toEqual({ lead: [], more: [] });
    expect(guideBullets(/** @type {any} */ (undefined))).toEqual({ lead: [], more: [] });
  });
});
