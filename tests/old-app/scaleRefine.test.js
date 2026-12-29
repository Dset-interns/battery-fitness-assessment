import { describe, it, expect } from "vitest";
import { refineScale, sheetStillThere } from "@old/core/scaleRefine.js";

const saved = { refCm: 29.7, refPx: 110 };
const s = (/** @type {number} */ px, x = 480, y = 590) => ({ longPx: px, mid: { x, y } });
const five = (/** @type {number} */ px) => [px, px + 0.4, px - 0.3, px + 0.2, px].map(v => s(v));

describe("refining an A4 scale from the live picture", () => {
  it("replaces the hand-set length with the median of several agreeing pictures", () => {
    const r = refineScale(saved, five(114));
    expect(r).not.toBeNull();
    expect(r?.refPx).toBeCloseTo(114, 0);
    expect(r?.cmPerPx).toBeCloseTo(29.7 / 114, 3);
    expect(r?.n).toBe(5);
    expect(r?.changePct).toBeGreaterThan(3);
  });
  it("needs 5 pictures", () => {
    expect(refineScale(saved, five(114).slice(0, 4))).toBeNull();
  });
  it("pictures that disagree (a sheet that is moving, or a passing shape) change nothing", () => {
    expect(
      refineScale(
        saved,
        [110, 113, 116, 111, 118].map(v => s(v)),
      ),
    ).toBeNull();
  });
  it("a shape far from the saved length is not the sheet: ignored", () => {
    expect(refineScale(saved, five(160))).toBeNull();
    expect(refineScale(saved, [...five(114).slice(0, 3), s(160), s(60)])).toBeNull();
  });
  it("a shape that is not where the sheet was set is ignored, when the place is known", () => {
    expect(
      refineScale(
        saved,
        five(114).map(x => ({ ...x, mid: { x: 100, y: 200 } })),
        { mid: { x: 480, y: 590 }, w: 720 },
      ),
    ).toBeNull();
    expect(refineScale(saved, five(114), { mid: { x: 480, y: 590 }, w: 720 })).not.toBeNull();
  });
  it("only an A4 scale is refined: a scale set on a tape of another length is left alone", () => {
    expect(refineScale({ refCm: 100, refPx: 110 }, five(114))).toBeNull();
  });
  it("a change under 0.5% is not written", () => {
    expect(refineScale(saved, five(110.3))).toBeNull();
  });
  it("no saved scale: nothing is made from nothing", () => {
    expect(refineScale(null, five(114))).toBeNull();
  });
});

describe("the sheet proves the camera has not moved", () => {
  const place = { mid: { x: 480, y: 590 }, w: 720 };
  it("5 pictures with the sheet where it was set, the same length: not moved", () => {
    expect(sheetStillThere(saved, five(110.5), place)).toBe(true);
  });
  it("the sheet seen elsewhere, or much longer or shorter, proves nothing", () => {
    expect(
      sheetStillThere(
        saved,
        five(110).map(x => ({ ...x, mid: { x: 400, y: 590 } })),
        place,
      ),
    ).toBe(false);
    expect(sheetStillThere(saved, five(125), place)).toBe(false);
  });
  it("too few pictures, or no known place, proves nothing", () => {
    expect(sheetStillThere(saved, five(110).slice(0, 4), place)).toBe(false);
    expect(sheetStillThere(saved, five(110), null)).toBe(false);
  });
});
