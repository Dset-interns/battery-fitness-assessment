// The longest time without a frame during a timed run (src/tests/shared/frozenPicture.js).
import { describe, it, expect } from "vitest";
import { longestStallMs } from "@src/tests/shared/frozenPicture.js";
/** @param {number[]} ts */
const at = ts => ts.map(t => ({ t }));

describe("longestStallMs", () => {
  it("is the frame time when nothing froze", () => {
    expect(longestStallMs(at([0, 33, 66, 99, 132]), 33, 99)).toBe(33);
  });
  it("finds a freeze inside the run, and one that hides the finish", () => {
    expect(longestStallMs(at([0, 33, 1533, 1566]), 0, 1566)).toBe(1500);
    expect(longestStallMs(at([0, 33, 66, 6666, 6700]), 0, 100)).toBe(6600);
  });
  it("leaves out what froze before the start or after the finish", () => {
    expect(longestStallMs(at([0, 2000, 2033, 2066, 5000]), 2000, 2066)).toBe(33);
  });
  it("is 0 without frames", () => {
    expect(longestStallMs([], 0, 1)).toBe(0);
  });
});
