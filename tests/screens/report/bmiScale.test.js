// The universal BMI scale shown with the score for every age (ruling C44; owner order of 9 Dec 2026). Pure function:
// bands, the band of a score,
// where the marker sits, and the extra note for athletes under 18 (the age-and-sex reference is not applied:
// organiser question c, still open).
import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { BMI_EDGES, BMI_AXIS, BMI_ADULT_AGE, bmiBand, bmiScale } from "@src/report/bmiScale.js";
import { present } from "../../helpers/narrow.js";

describe("the bands (universal scale: under 18.5, 18.5 to 25, 25 to 30, over 30)", () => {
  it("has the three edges 18.5, 25 and 30", () => {
    expect([...BMI_EDGES]).toEqual([18.5, 25, 30]);
  });
  it("a score on an edge belongs to the band above it, the score just under it to the band below", () => {
    expect(bmiBand(18.4)).toBe("UNDER");
    expect(bmiBand(18.5)).toBe("NORMAL");
    expect(bmiBand(24.9)).toBe("NORMAL");
    expect(bmiBand(25)).toBe("OVER");
    expect(bmiBand(29.9)).toBe("OVER");
    expect(bmiBand(30)).toBe("OBESE");
  });
  it("is null for a score that is not a positive finite number", () => {
    for (const bad of [NaN, Infinity, -Infinity, 0, -3, null, undefined, "22", {}])
      expect(bmiBand(/** @type {any} */ (bad))).toBeNull();
  });
  it("the band never goes down as the score goes up (property), and agrees with the edges", () => {
    const order = ["UNDER", "NORMAL", "OVER", "OBESE"];
    fc.assert(
      fc.property(fc.double({ min: 5, max: 70, noNaN: true }), fc.double({ min: 0, max: 20, noNaN: true }), (v, d) => {
        const a = present(bmiBand(v)),
          b = present(bmiBand(v + d));
        const expected = v < 18.5 ? "UNDER" : v < 25 ? "NORMAL" : v < 30 ? "OVER" : "OBESE";
        return order.indexOf(b) >= order.indexOf(a) && a === expected;
      }),
      { numRuns: 200 },
    );
  });
});

describe("bmiScale: the scale shown with the score", () => {
  for (const age of [5, 17, 18, 25]) {
    it(`age ${age}: the four bands, the score, its band and the label 'indicative' are there`, () => {
      const s = present(bmiScale(22.4, age));
      expect(s.value).toBe(22.4);
      expect(s.current).toBe("NORMAL");
      expect(s.indicative).toBe(true);
      expect(s.bands.map(b => b.key)).toEqual(["UNDER", "NORMAL", "OVER", "OBESE"]);
      expect(s.bands.map(b => [b.from, b.to])).toEqual([
        [null, 18.5],
        [18.5, 25],
        [25, 30],
        [30, null],
      ]);
      expect(s.bands.filter(b => b.current).map(b => b.key)).toEqual(["NORMAL"]);
    });
  }
  it("the age-and-sex note is for under 18 only; 18 and over get the standard-bands note alone", () => {
    expect(BMI_ADULT_AGE).toBe(18);
    expect(present(bmiScale(22, 5)).ageReferenceNotApplied).toBe(true);
    expect(present(bmiScale(22, 17)).ageReferenceNotApplied).toBe(true);
    expect(present(bmiScale(22, 18)).ageReferenceNotApplied).toBe(false);
    expect(present(bmiScale(22, 25)).ageReferenceNotApplied).toBe(false);
  });
  it("never claims an age-and-sex reference was applied, at any age", () => {
    for (const age of [5, 12, 17, 18, 25, 40]) expect(present(bmiScale(22, age)).ageSpecificApplied).toBe(false);
  });
  it("an age that is missing or not a number is treated as under 18 (the note is shown, the classification is not claimed to be age-correct)", () => {
    for (const bad of [undefined, null, NaN, "17", -1])
      expect(present(bmiScale(22, /** @type {any} */ (bad))).ageReferenceNotApplied).toBe(true);
  });
  it("the band of the score is the same at every age: the scale is universal", () => {
    for (const v of [17, 18.5, 24.9, 25, 29.9, 30, 41]) {
      const at = [5, 17, 18, 25].map(age => present(bmiScale(v, age)).current);
      expect(new Set(at).size).toBe(1);
    }
  });
  it("is null for a score that cannot be shown", () => {
    expect(bmiScale(NaN, 20)).toBeNull();
    expect(bmiScale(0, 20)).toBeNull();
    expect(bmiScale(-1, 20)).toBeNull();
  });
  it("the marker sits on the axis: 0 at the left end, 1 at the right, and a score off the axis is pinned to the end", () => {
    expect(BMI_AXIS).toEqual({ min: 14, max: 36 });
    expect(present(bmiScale(14, 20)).markerFraction).toBe(0);
    expect(present(bmiScale(36, 20)).markerFraction).toBe(1);
    expect(present(bmiScale(10, 20)).markerFraction).toBe(0);
    expect(present(bmiScale(60, 20)).markerFraction).toBe(1);
    expect(present(bmiScale(25, 20)).markerFraction).toBeCloseTo(0.5, 10);
  });
  it("the marker fraction is within 0 and 1 and never goes left as the score goes up (property)", () => {
    fc.assert(
      fc.property(fc.double({ min: 1, max: 90, noNaN: true }), fc.double({ min: 0, max: 30, noNaN: true }), (v, d) => {
        const a = present(bmiScale(v, 30)).markerFraction,
          b = present(bmiScale(v + d, 30)).markerFraction;
        return a >= 0 && a <= 1 && b >= a;
      }),
      { numRuns: 200 },
    );
  });
});
