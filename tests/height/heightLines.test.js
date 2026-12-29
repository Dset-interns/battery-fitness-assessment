// Height, the whole calculation (src/tests/height/pictureLines.js): sheet, two lines, the tilt and the wall distance,
// and nothing else. A made-up flat wall.
import { describe, it, expect } from "vitest";
import {
  linesHeight,
  tiltWords,
  tiltCmWords,
  wallCmWords,
  groundWords,
  sumLines,
  HEAD_AHEAD_CM,
} from "@src/tests/height/pictureLines.js";
import { focalPx } from "@src/vision/sheet/levelScale.js";

const W = 720,
  H = 1280,
  f = focalPx(W, H);
/**
 * a wall 230 cm away, the lens 100 cm up, the camera pitched; a mark at `top` cm, the floor at 0, the sheet from
 * 80 to 109.7
 */
const wall = (/** @type {number} */ pitch, top = 160) => {
  const row = (/** @type {number} */ z) => H / 2 - f * Math.tan(Math.atan((z - 100) / 230) - (pitch * Math.PI) / 180),
    ends = [
      { x: 200, y: row(109.7) },
      { x: 200, y: row(80) },
    ];
  return {
    topY: row(top),
    groundY: row(0),
    refPx: ends[1].y - ends[0].y,
    refCm: 29.7,
    ends,
    pitch0: pitch,
    pitchNow: pitch,
    W,
    H,
  };
};
describe("height from the two lines", () => {
  it("a level camera: pixels times the sheet's pixel size, and no tilt correction", () => {
    const h = /** @type {any} */ (linesHeight(wall(0)));
    expect(h.cm - h.wallCm).toBeCloseTo(160, 3);
    expect(h.plainCm).toBeCloseTo(160, 3);
    expect(h.tiltCm).toBeCloseTo(0, 6);
    expect(h.tiltKnown).toBe(true);
  });
  it("a tilted camera: the correction gives the true height back, and says how much it was", () => {
    for (const p of [-8, -4, 3, 7]) {
      const h = /** @type {any} */ (linesHeight(wall(p)));
      expect(Math.abs(h.cm - h.wallCm - 160)).toBeLessThan(0.3);
      expect(h.plainCm + h.tiltCm + h.wallCm).toBeCloseTo(h.cm, 9);
    }
    expect(Math.abs(/** @type {any} */ (linesHeight(wall(7))).tiltCm)).toBeGreaterThan(1);
  });
  it("the tilt not known: not corrected, and it says so", () => {
    const h = /** @type {any} */ (linesHeight({ ...wall(5), pitchNow: null }));
    expect(h.tiltCm).toBe(0);
    expect(h.cm).toBeCloseTo(h.plainCm + h.wallCm, 9);
    expect(h.tiltKnown).toBe(false);
    expect(tiltCmWords(h, "en")).toBe("Not corrected for tilt");
    expect(tiltCmWords(h, "hi")).toMatch(/नहीं/);
  });
  it("lines the wrong way round, or no sheet: no height", () => {
    expect(linesHeight({ ...wall(0), groundY: 10 })).toBeNull();
    expect(linesHeight({ ...wall(0), refPx: 0 })).toBeNull();
  });
});
describe("the words", () => {
  it("the tilt, up or down", () => {
    expect(tiltWords(2.04, -0.5, "en")).toBe("Tilt 2.0° up, side 0.5°");
    expect(tiltWords(-3, 0, "hi")).toBe("झुकाव 3.0° नीचे, बगल 0.0°");
    expect(tiltWords(0, 0, "en")).toBe("Tilt 0.0°, side 0.0°");
    expect(tiltWords(null, 0, "en")).toBe("Tilt unknown");
  });
  it("the sum, line by line", () => {
    const s = {
      refPx: 108,
      refCm: 29.7,
      topY: 451,
      groundY: 1091,
      pitchUp: 2.7,
      roll: 1.1,
      plainCm: 176,
      tiltCm: -0.24,
      cm: 175.76,
      tiltKnown: true,
    };
    expect(sumLines(s, "en")).toEqual([
      "A4: 108.0 pixels = 29.7 cm, so 1 pixel = 0.2750 cm",
      "Head to ground: 640 pixels = 176.0 cm",
      "Tilt 2.7° up, side 1.1°. Tilt correction −0.2 cm",
      "Height in this picture: 175.8 cm",
    ]);
    expect(sumLines(s, "hi")[3]).toMatch(/175\.8 सेमी/);
  });
  it("wall distance: a head in front of the wall is read at its true height, whatever the tilt", () => {
    for (const pitch of [-5, 0, 4])
      for (const tall of [90, 130, 164, 190]) {
        // the head's own row: it is HEAD_AHEAD_CM nearer than the wall, the heels stand at the wall
        const topY = H / 2 - f * Math.tan(Math.atan((tall - 100) / (230 - HEAD_AHEAD_CM)) - (pitch * Math.PI) / 180),
          h = /** @type {any} */ (linesHeight({ ...wall(pitch), topY }));
        expect(Math.abs(h.cm - tall)).toBeLessThan(0.3);
        expect(Math.sign(h.wallCm)).toBe(tall > 100 ? -1 : 1); // a head below the lens is read too low, so it is added
      }
  });
  it("two people against tapes at their own heights (24 Dec 2026): the head line comes to within 1 cm of the tape", () => {
    const at = {
      refPx: 105.4,
      refCm: 29.7,
      ends: [
        { x: 385, y: 616 },
        { x: 385, y: 721.4 },
      ],
      groundY: 1074,
      W,
      H,
    };
    for (const [topY, tapeY, pitch] of [
      [459, 478.5, 2.88],
      [506, 519.4, 2.78],
    ]) {
      const head = /** @type {any} */ (linesHeight({ ...at, topY, pitch0: pitch, pitchNow: pitch })),
        tape = /** @type {any} */ (linesHeight({ ...at, topY: tapeY, pitch0: pitch, pitchNow: pitch }));
      expect(Math.abs(head.cm - (tape.cm - tape.wallCm))).toBeLessThan(1); // the tape is flat on the wall: no wall distance
    }
  });
  it("wall distance and ground line in words", () => {
    expect(wallCmWords({ wallCm: -2.53 }, "en")).toBe("Wall distance correction −2.5 cm");
    expect(wallCmWords({ wallCm: 0.4 }, "hi")).toMatch(/\+0\.4 सेमी/);
    expect(groundWords("floor", "en")).toMatch(/wall meets the floor/);
    expect(groundWords("heels", "en")).toMatch(/at the heels/);
    expect(groundWords("hand", "en")).toMatch(/by hand/);
    for (const k of /** @type {const} */ (["floor", "heels", "hand"])) expect(groundWords(k, "hi")).toMatch(/[ऀ-ॿ]/);
    const s = {
      refPx: 108,
      refCm: 29.7,
      topY: 451,
      groundY: 1091,
      pitchUp: 2.7,
      roll: 1.1,
      plainCm: 176,
      tiltCm: -0.24,
      wallCm: -2.5,
      cm: 173.26,
      tiltKnown: true,
      groundFrom: /** @type {const} */ ("floor"),
    };
    const l = sumLines(s, "en");
    expect(l).toHaveLength(6);
    expect(l[2]).toBe(groundWords("floor", "en"));
    expect(l[4]).toBe("Wall distance correction −2.5 cm");
    expect(l[5]).toBe("Height in this picture: 173.3 cm");
  });
});
