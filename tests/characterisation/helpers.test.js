import { describe, it, expect, beforeAll } from "vitest";
import { loadLegacy, tEn, pageScript } from "../helpers/legacy.js";

let L;
beforeAll(() => { L = loadLegacy({ t: tEn }); });

describe("numeric helpers (characterisation of the shipped code)", () => {
  it("median handles odd, even and empty input", () => {
    expect(L.median([3, 1, 2])).toBe(2);
    expect(L.median([4, 1, 3, 2])).toBe(2.5);
    expect(L.median([])).toBeNaN();
  });
  it("pct picks by rounded rank", () => {
    expect(L.pct([10, 20, 30, 40, 50], 0)).toBe(10);
    expect(L.pct([10, 20, 30, 40, 50], 0.5)).toBe(30);
    expect(L.pct([10, 20, 30, 40, 50], 1)).toBe(50);
    expect(L.pct([], 0.5)).toBeNaN();
  });
  it("medianFilter(k=3) removes a single-frame spike and keeps the ends", () => {
    expect(L.medianFilter([1, 1, 9, 1, 1], 3)).toEqual([1, 1, 1, 1, 1]);
    expect(L.medianFilter([5, 6, 7], 3)).toEqual([5.5, 6, 6.5]);
  });
  it("angleDeg returns the angle at the middle point", () => {
    expect(L.angleDeg({ x: 1, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 1 })).toBeCloseTo(90, 6);
    expect(L.angleDeg({ x: 1, y: 0 }, { x: 0, y: 0 }, { x: -1, y: 0 })).toBeCloseTo(180, 6);
    expect(L.angleDeg({ x: 1, y: 0 }, { x: 0, y: 0 }, { x: 1, y: 0 })).toBeCloseTo(0, 6);
  });
});

describe("result formatting follows the handbook units", () => {
  it("weight is shown to the nearest kg", () => {
    expect(L.fmtV({ id: "weight" }, 61.6)).toEqual({ v: "62", u: "kg" });
  });
  it("ball distance is stored in cm and shown in metres to two decimals", () => {
    expect(L.fmtV({ id: "mball" }, 623)).toEqual({ v: "6.23", u: "m" });
  });
  it("the 30 m run and the shuttle show two decimals", () => {
    expect(L.fmtV({ id: "sprint" }, 5.2)).toEqual({ v: "5.20", u: "s" });
    expect(L.fmtV({ id: "shuttle" }, 11.234)).toEqual({ v: "11.23", u: "s" });
  });
  it("the 800 m run is minutes and seconds", () => {
    expect(L.fmtV({ id: "run" }, 245)).toEqual({ v: "4:05", u: "min" });
  });
  it("sit-ups are whole counts", () => {
    expect(L.fmtV({ id: "situps" }, 23.4)).toEqual({ v: "23", u: "reps" });
  });
});

describe("known defect, pinned so the fix (task A5) shows up as a deliberate change", () => {
  it("mmss rounds the seconds up to 60 (shows 1:60 for 119.7 s)", () => {
    // mmss is a local helper inside the endurance branch, so the exact shipped line is taken from the page and compiled alone.
    const line = pageScript().match(/const mmss = (x => .*);\n/)[1];
    const mmss = new Function("return " + line)();
    // This is the CURRENT behaviour. Task A5 changes it to 2:00 and updates this expectation in the same change.
    expect(mmss(119.7)).toBe("1:60");
    expect(mmss(125)).toBe("2:05");
  });
});
