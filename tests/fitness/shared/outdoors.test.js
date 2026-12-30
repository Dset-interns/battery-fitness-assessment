// The warning to go outside for a test (src/tests/shared/outdoors.js).
import { describe, it, expect } from "vitest";
import { outdoorNoteHtml, OUTDOOR_TESTS } from "@src/tests/shared/outdoors.js";
import { testPageHtml } from "@src/tests/shared/testPage.js";

describe("the warning to go outside", () => {
  it("stands above the steps of every test a reflection can disturb, in both languages; not on the others", () => {
    const d = { title: "T", who: "w", hero: "", steps: [], latest: null, earlier: [], canRecord: true, manual: null };
    for (const key of OUTDOOR_TESTS) {
      expect(testPageHtml({ ...d, key, lang: "en" })).toMatch(
        /Do this test outside.*Stay away from shiny floors[\s\S]*hp2-steps/,
      );
      expect(testPageHtml({ ...d, key, lang: "hi" })).toContain("यह टेस्ट बाहर करें");
    }
    for (const key of ["weight", "sprint_30m", "shuttle_run", "endurance_run", ""])
      expect(outdoorNoteHtml(key, "en")).toBe("");
  });
});
