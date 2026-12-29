// The broad jump's ground line: the feet's row, the sheet's bottom edge, a dragged line; and the take-off line kept
// on it. Synthetic numbers only.
import { describe, it, expect } from "vitest";
import {
  heelRow,
  pickGround,
  slideAlongTape,
  GROUND_HEEL_N,
  GROUND_HEEL_SPREAD,
  GROUND_AGREE_SHARE,
} from "@old/core/groundRow.js";

const still = (/** @type {number} */ y, n = GROUND_HEEL_N) => Array.from({ length: n }, () => ({ y, still: true }));

describe("heelRow: the feet's row while the athlete stands still", () => {
  it("enough still samples at one row give that row", () => {
    expect(heelRow(still(0.8))?.y).toBeCloseTo(0.8, 6);
  });
  it("too few samples, or samples while not standing straight, give nothing", () => {
    expect(heelRow(still(0.8, GROUND_HEEL_N - 1))).toBeNull();
    expect(heelRow(still(0.8).map(q => ({ ...q, still: false })))).toBeNull();
  });
  it("feet that move more than the spread allowed give nothing; a small wobble is fine", () => {
    const moving = still(0.8).map((q, i) => ({ ...q, y: 0.8 + (i % 2) * (GROUND_HEEL_SPREAD + 0.002) }));
    expect(heelRow(moving)).toBeNull();
    const wobble = still(0.8).map((q, i) => ({ ...q, y: 0.8 + ((i % 2) * GROUND_HEEL_SPREAD) / 2 }));
    expect(heelRow(wobble)).not.toBeNull();
  });
  it("only the newest samples count: an old stand further down the picture is forgotten", () => {
    expect(heelRow([...still(0.9), ...still(0.8)])?.y).toBeCloseTo(0.8, 6);
  });
});

describe("pickGround: a dragged line first, then the feet, then the sheet; the feet and the sheet compared", () => {
  it("the order of the sources", () => {
    expect(pickGround({ manual: 0.7, heel: 0.8, sheet: 0.81 })).toMatchObject({ y: 0.7, source: "manual" });
    expect(pickGround({ manual: null, heel: 0.8, sheet: 0.81 })).toMatchObject({ y: 0.8, source: "heel" });
    expect(pickGround({ manual: null, heel: null, sheet: 0.81 })).toMatchObject({
      y: 0.81,
      source: "sheet",
      agree: null,
    });
    expect(pickGround({ manual: null, heel: null, sheet: null })).toMatchObject({ y: null, source: null });
  });
  it("the feet and the sheet within the limit agree; further apart they do not (the sheet may stand out of the lane)", () => {
    expect(pickGround({ manual: null, heel: 0.8, sheet: 0.8 + GROUND_AGREE_SHARE * 0.9 }).agree).toBe(true);
    const far = pickGround({ manual: null, heel: 0.8, sheet: 0.8 + GROUND_AGREE_SHARE * 1.5 });
    expect(far.agree).toBe(false);
    expect(far.off).toBeCloseTo(GROUND_AGREE_SHARE * 1.5, 6);
  });
  it("a dragged line is still compared: the check is about the sheet and the feet", () => {
    expect(pickGround({ manual: 0.7, heel: 0.8, sheet: 0.9 }).agree).toBe(false);
  });
});

describe("slideAlongTape: the take-off line stays on the ground line", () => {
  it("a tape slanting 0.5 px across per px down: 100 px further down moves the reading point 50 px across", () => {
    expect(slideAlongTape(0.5, 0.5, 0.8, 0.8 + 100 / 1280, 720, 1280)).toBeCloseTo(0.5 + 50 / 720, 6);
  });
  it("an upright line (no slant) does not move", () => {
    expect(slideAlongTape(0.4, 0, 0.7, 0.9, 720, 1280)).toBe(0.4);
  });
});
