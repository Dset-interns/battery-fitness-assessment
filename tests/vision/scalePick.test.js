import { describe, it, expect } from "vitest";
import {
  containFit,
  toBox,
  toPicture,
  clampToPicture,
  defaultHandles,
  pickHandle,
  parseLengthCm,
  scaleFrom,
  loupeView,
  SCALE_PRESETS,
  SCALE_MIN_PX_SHARE,
} from "@src/vision/sheet/scalePick.js";

describe("fit and conversions", () => {
  it("fits a portrait picture into a wider box with bars at the sides, and converts both ways", () => {
    const f = containFit(1000, 800, 720, 1280);
    expect(f.s).toBeCloseTo(0.625, 6);
    expect(f.x).toBeCloseTo(275, 6);
    expect(f.y).toBeCloseTo(0, 6);
    const b = toBox({ x: 360, y: 640 }, f);
    expect(b.x).toBeCloseTo(500, 6);
    expect(b.y).toBeCloseTo(400, 6);
    const p = toPicture(b, f);
    expect(p.x).toBeCloseTo(360, 6);
    expect(p.y).toBeCloseTo(640, 6);
  });
  it("keeps a point inside the picture", () => {
    expect(clampToPicture({ x: -5, y: 2000 }, 720, 1280)).toEqual({ x: 0, y: 1280 });
  });
  it("places the first two handles one above the other in the middle", () => {
    const [a, b] = defaultHandles(720, 1280);
    expect(a.x).toBe(360);
    expect(b.x).toBe(360);
    expect(a.y).toBeLessThan(b.y);
  });
});

describe("pickHandle", () => {
  const h = /** @type {[{x:number,y:number},{x:number,y:number}]} */ ([
    { x: 100, y: 100 },
    { x: 100, y: 400 },
  ]);
  it("picks the nearer handle when the finger is close enough, and none otherwise", () => {
    expect(pickHandle(h, { x: 110, y: 120 })).toBe(0);
    expect(pickHandle(h, { x: 90, y: 380 })).toBe(1);
    expect(pickHandle(h, { x: 300, y: 250 })).toBe(-1);
  });
});

describe("length and scale", () => {
  it("offers the two sides of an A4 sheet", () => {
    expect(SCALE_PRESETS.map(p => p.cm)).toEqual([29.7, 21]);
  });
  it("reads a typed length, with a comma as the decimal mark, between the limits", () => {
    expect(parseLengthCm("29,7")).toBe(29.7);
    expect(parseLengthCm("100")).toBe(100);
    expect(parseLengthCm("2")).toBe(null);
    expect(parseLengthCm("400")).toBe(null);
    expect(parseLengthCm("abc")).toBe(null);
  });
  it("gives cm per pixel from a known length and the two ends", () => {
    const r = scaleFrom(29.7, { x: 100, y: 200 }, { x: 100, y: 500 }, 1280);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.px).toBe(300);
      expect(r.cmPerPx).toBeCloseTo(0.099, 6);
    }
  });
  it("refuses a reference that is too short in the picture, and a bad length", () => {
    const short = scaleFrom(29.7, { x: 0, y: 0 }, { x: 0, y: SCALE_MIN_PX_SHARE * 1280 - 1 }, 1280);
    expect(short.ok).toBe(false);
    if (!short.ok) expect(short.code).toBe("TOO_SHORT");
    const bad = scaleFrom(1, { x: 0, y: 0 }, { x: 0, y: 500 }, 1280);
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.code).toBe("BAD_LENGTH");
  });
});

describe("loupeView", () => {
  it("shows a square of the picture around the handle, above it, and below it near the top", () => {
    const up = loupeView({ x: 300, y: 600 }, { x: 200, y: 500 }, 112);
    expect(up.sx).toBe(280);
    expect(up.sy).toBe(580);
    expect(up.cy).toBeLessThan(500);
    const low = loupeView({ x: 300, y: 50 }, { x: 200, y: 60 }, 112);
    expect(low.cy).toBeGreaterThan(60);
  });
});
