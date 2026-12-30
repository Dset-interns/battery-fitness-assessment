// Minutes and seconds as the handbook writes them (src/shared/format.js).
import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { formatMinSec } from "@src/shared/format.js";

describe("minutes and seconds (KHOJ Test 10)", () => {
  it("never shows 60 seconds: 119.7 s is 2:00 (was 1:60)", () => {
    expect(formatMinSec(119.7)).toBe("2:00");
  });
  it("known values", () => {
    expect([
      formatMinSec(0),
      formatMinSec(59.4),
      formatMinSec(59.5),
      formatMinSec(125),
      formatMinSec(600),
      formatMinSec(1020),
      formatMinSec(3599.6),
    ]).toEqual(["0:00", "0:59", "1:00", "2:05", "10:00", "17:00", "60:00"]);
  });
  it("pads the seconds to two digits", () => {
    expect(formatMinSec(61)).toBe("1:01");
  });
  it("gives an empty string for a value that is not a time", () => {
    expect([formatMinSec(NaN), formatMinSec(-1), formatMinSec(Infinity), formatMinSec(undefined)]).toEqual([
      "",
      "",
      "",
      "",
    ]);
  });
  it("reads back to within half a second, and the seconds are always 0 to 59 (property)", () => {
    fc.assert(
      fc.property(fc.double({ min: 0, max: 7200, noNaN: true }), x => {
        const m = /^(\d+):(\d\d)$/.exec(formatMinSec(x));
        return !!m && +m[2] <= 59 && Math.abs(+m[1] * 60 + +m[2] - x) <= 0.5 + 1e-9;
      }),
      { numRuns: 300 },
    );
  });
});
