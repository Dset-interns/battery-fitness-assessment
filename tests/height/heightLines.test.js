// Height, the whole calculation (src/tests/height/heightLines.js): sheet, two lines, tilt, and nothing else. A made-up flat wall.
import { describe, it, expect } from "vitest";
import { linesHeight, tiltWords, tiltCmWords, sumLines } from "@src/tests/height/heightLines.js";
import { focalPx } from "@src/core/levelScale.js";

const W = 720, H = 1280, f = focalPx(W, H);
/** a wall 230 cm away, the lens 100 cm up, the camera pitched; a mark at `top` cm, the floor at 0, the sheet from 80 to 109.7 */
const wall = (/** @type {number} */ pitch, top = 160) => {
  const row = (/** @type {number} */ z) => H / 2 - f * Math.tan(Math.atan((z - 100) / 230) - pitch * Math.PI / 180), ends = [{ x: 200, y: row(109.7) }, { x: 200, y: row(80) }];
  return { topY: row(top), groundY: row(0), refPx: ends[1].y - ends[0].y, refCm: 29.7, ends, pitch0: pitch, pitchNow: pitch, W, H };
};
describe("height from the two lines", () => {
  it("a level camera: pixels times the sheet's pixel size, and no tilt correction", () => {
    const h = /** @type {any} */ (linesHeight(wall(0))); expect(h.cm).toBeCloseTo(160, 3); expect(h.plainCm).toBeCloseTo(160, 3); expect(h.tiltCm).toBeCloseTo(0, 6); expect(h.tiltKnown).toBe(true);
  });
  it("a tilted camera: the correction gives the true height back, and says how much it was", () => {
    for (const p of [-8, -4, 3, 7]) { const h = /** @type {any} */ (linesHeight(wall(p))); expect(Math.abs(h.cm - 160)).toBeLessThan(0.3); expect(h.plainCm + h.tiltCm).toBeCloseTo(h.cm, 9); }
    expect(Math.abs(/** @type {any} */ (linesHeight(wall(7))).tiltCm)).toBeGreaterThan(1);
  });
  it("the tilt not known: not corrected, and it says so", () => {
    const h = /** @type {any} */ (linesHeight({ ...wall(5), pitchNow: null })); expect(h.cm).toBe(h.plainCm); expect(h.tiltKnown).toBe(false); expect(tiltCmWords(h, "en")).toBe("Not corrected for tilt"); expect(tiltCmWords(h, "hi")).toMatch(/नहीं/);
  });
  it("lines the wrong way round, or no sheet: no height", () => { expect(linesHeight({ ...wall(0), groundY: 10 })).toBeNull(); expect(linesHeight({ ...wall(0), refPx: 0 })).toBeNull(); });
});
describe("the words", () => {
  it("the tilt, up or down", () => { expect(tiltWords(2.04, -0.5, "en")).toBe("Tilt 2.0° up, side 0.5°"); expect(tiltWords(-3, 0, "hi")).toBe("झुकाव 3.0° नीचे, बगल 0.0°"); expect(tiltWords(0, 0, "en")).toBe("Tilt 0.0°, side 0.0°"); expect(tiltWords(null, 0, "en")).toBe("Tilt unknown"); });
  it("the sum, line by line", () => {
    const s = { refPx: 108, refCm: 29.7, topY: 451, groundY: 1091, pitchUp: 2.7, roll: 1.1, plainCm: 176, tiltCm: -0.24, cm: 175.76, tiltKnown: true };
    expect(sumLines(s, "en")).toEqual(["A4: 108.0 pixels = 29.7 cm, so 1 pixel = 0.2750 cm", "Head to ground: 640 pixels = 176.0 cm", "Tilt 2.7° up, side 1.1°. Tilt correction −0.2 cm", "Height in this picture: 175.8 cm"]);
    expect(sumLines(s, "hi")[3]).toMatch(/175\.8 सेमी/);
  });
});
