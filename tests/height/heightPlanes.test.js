// The three planes (src/tests/height/heightPlanes.js): made-up rooms seen by a pinhole camera.
import { describe, it, expect } from "vitest";
import { heightPlanes, tiltWords, planeWords, steepWords } from "@src/tests/height/heightPlanes.js";
import { focalPx } from "@src/core/levelScale.js";

const W = 720, H = 1280, f = focalPx(W, H);
/** the row of a point h cm over the floor, d cm away, the lens at `lens` cm and pitched up by th degrees */
const row = (/** @type {number} */ h, /** @type {number} */ d, /** @type {number} */ lens, /** @type {number} */ th) => H / 2 - f * Math.tan(Math.atan((h - lens) / d) - th * Math.PI / 180);
const room = (/** @type {{wall?: number, gap?: number, lens?: number, th?: number, small?: number}} */ { wall = 210, gap = 0, lens = 110, th = 0, small = 1 } = {}) => {
  const ends = [{ x: 200, y: row(125, wall, lens, th) }, { x: 200, y: row(95.3, wall, lens, th) }];
  return { ends, refPx: (ends[1].y - ends[0].y) * small, refCm: 29.7, pitch0: th, topY: row(152, wall - gap - 10, lens, th), soleY: row(0, wall - gap - 3, lens, th), pitchUp: th, lensCm: lens, W, H };
};

describe("heightPlanes", () => {
  it("student at the wall: both distances and the height without the sheet are right, tilted or not", () => {
    for (const o of [{}, { th: 4 }, { th: -4, lens: 70 }, { wall: 300, lens: 90, th: 2 }]) {
      const p = heightPlanes(room(o)), wall = o.wall || 210;
      expect(Math.abs(Number(p.sheetCm) - wall)).toBeLessThan(0.5); expect(Math.abs(Number(p.studentCm) - wall)).toBeLessThan(0.5); expect(Math.abs(Number(p.floorHeightCm) - 152)).toBeLessThan(0.5);
    }
  });
  it("student 10 cm in front of the wall: seen, and the height without the sheet stays right", () => {
    const p = heightPlanes(room({ gap: 10 })); expect(p.studentCm).toBeCloseTo(200, 0); expect(p.offPct).toBeCloseTo(5, 0); expect(p.floorHeightCm).toBeCloseTo(152, 0);
  });
  it("sheet read 6 % too small: seen as a wall too far away", () => { const p = heightPlanes(room({ small: 0.94 })); expect(p.offPct).toBeGreaterThan(5.5); expect(p.floorHeightCm).toBeCloseTo(152, 0); });
  it("lens height not measured, or no tilt known: only the sheet's distance", () => {
    for (const o of [{ lensCm: 0 }, { pitchUp: null }]) { const p = heightPlanes({ ...room(), ...o }); expect(p.sheetCm).toBeCloseTo(210, 0); expect([p.studentCm, p.floorHeightCm, p.offPct]).toEqual([null, null, null]); }
    expect(heightPlanes({ ...room(), ends: null }).sheetCm).toBeNull(); expect(heightPlanes({ ...room(), soleY: 500 }).studentCm).toBeNull();
  });
});

describe("the camera's height, from the sheet and the heels", () => {
  it("is found without a tape when the student touches the wall, tilted or not", () => { for (const o of [{ lens: 65 }, { lens: 110, th: 3 }]) expect(Math.abs(Number(heightPlanes({ ...room(o), lensCm: 0 }).lensEstCm) - o.lens)).toBeLessThan(0.5); expect(heightPlanes({ ...room(), pitchUp: null }).lensEstCm).toBeNull(); });
  it("asks for the phone to be moved back only when it looks down steeply", () => {
    expect(steepWords(95, 170, "en")).toBe("The phone is about 1.7 m from the wall. Move it back to about 2.5 m, at waist height."); expect(steepWords(95, 170, "hi")).toMatch(/1\.7 मीटर/);
    expect(steepWords(67, 204, "en")).toBe(""); expect(steepWords(100, 250, "en")).toBe(""); expect(steepWords(140, 250, "en")).toMatch(/too high/); expect(steepWords(null, 170, "en")).toBe(""); });
});

describe("the words", () => {
  it("tilt in both languages", () => { expect(tiltWords(1.24, -0.6, "en")).toBe("Tilt 1.2° up, side 0.6°"); expect(tiltWords(-2, 0, "en")).toBe("Tilt 2.0° down, side 0.0°"); expect(tiltWords(0.01, 0, "en")).toBe("Tilt 0.0°, side 0.0°"); expect(tiltWords(null, 0, "en")).toBe("Tilt unknown"); expect(tiltWords(1, 1, "hi")).toMatch(/झुकाव 1.0° ऊपर/); });
  it("distances only when both are known", () => { expect(planeWords(heightPlanes(room({ gap: 10 })), "en")).toBe("A4 210, student 200 cm"); expect(planeWords(heightPlanes({ ...room(), lensCm: 0 }), "en")).toBe(""); });
});
