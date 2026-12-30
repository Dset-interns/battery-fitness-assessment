// When the results of the last run of the unit tests may be used again (tools/requirements/unitResults.mjs).
import { describe, it, expect } from "vitest";
import { stillTrue } from "../../tools/requirements/unitResults.mjs";

const json = { testResults: [{}, {}, {}], startTime: 1000 };

describe("the results of the last run are used again", () => {
  it("when every test file was run and nothing was changed since", () => {
    expect(stillTrue(json, { testFiles: 3, newestChange: 999 })).toBe(true);
  });
  it("not after a file was changed, also while the tests were running", () => {
    expect(stillTrue(json, { testFiles: 3, newestChange: 1000 })).toBe(false);
    expect(stillTrue(json, { testFiles: 3, newestChange: 5000 })).toBe(false);
  });
  it("not when only some of the test files were run", () => {
    expect(stillTrue(json, { testFiles: 4, newestChange: 999 })).toBe(false);
  });
});
