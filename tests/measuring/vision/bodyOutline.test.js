// The rear of the body outline from the segmentation mask (src/vision/bodyOutline.js): used for the heel-to-buttocks
// distance of the sit-ups
// (KHOJ Test 9: "heels not more than 30cms (12 inches) from the buttocks"). Synthetic masks only.
import { describe, it, expect } from "vitest";
import { rearOfBodyX } from "@src/vision/bodyOutline.js";

/**
 * A mask the size of the frame (scale 1), with filled rectangles [x0, x1, y0, y1] in pixels (end excluded).
 * @param {number[][]} rects
 * @param {number} [w]
 * @param {number} [h]
 */
function mask(rects, w = 200, h = 100) {
  const data = new Float32Array(w * h);
  for (const [x0, x1, y0, y1] of rects) for (let r = y0; r < y1; r++) for (let c = x0; c < x1; c++) data[r * w + c] = 1;
  return { data, w, h, thr: 0.5 };
}
const AT = { x: 100, y: 50 };

describe("rearOfBodyX", () => {
  it("finds the end of the outline away from the feet, at the anchor's rows", () => {
    expect(rearOfBodyX(mask([[40, 160, 40, 60]]), 200, 100, AT, -1, 6)).toBeCloseTo(40, 0);
    expect(rearOfBodyX(mask([[40, 160, 40, 60]]), 200, 100, AT, +1, 6)).toBeCloseTo(159, 0);
  });
  it("works at another mask resolution (the mask is smaller than the frame)", () => {
    const m = mask([[20, 80, 20, 30]], 100, 50); // half the size of a 200 x 100 frame
    expect(rearOfBodyX(m, 200, 100, AT, -1, 6)).toBeCloseTo(40, -1);
  });
  it("reads a mask whose values are bytes (threshold 128)", () => {
    const m = mask([[40, 160, 40, 60]]);
    const u = { data: Uint8Array.from(m.data, v => v * 255), w: m.w, h: m.h, thr: 128 };
    expect(rearOfBodyX(u, 200, 100, AT, -1, 6)).toBeCloseTo(40, 0);
  });
  it("stops at a gap: a second body further away is not part of this outline", () => {
    expect(
      rearOfBodyX(
        mask([
          [60, 160, 40, 60],
          [5, 20, 40, 60],
        ]),
        200,
        100,
        AT,
        -1,
        6,
      ),
    ).toBeCloseTo(60, 0);
  });
  it("takes the middle of the rows' ends, so one ragged row does not move it", () => {
    const m = mask([
      [40, 160, 44, 47],
      [40, 160, 48, 52],
      [90, 160, 52, 53],
      [40, 160, 53, 56],
    ]);
    expect(rearOfBodyX(m, 200, 100, AT, -1, 6)).toBeCloseTo(40, 0);
  });
  it("gives null, never a guess: no mask, an anchor outside the body, too few rows, nothing in the band", () => {
    expect(rearOfBodyX(null, 200, 100, AT, -1, 6)).toBeNull();
    expect(rearOfBodyX(mask([[150, 190, 40, 60]]), 200, 100, AT, -1, 6)).toBeNull();
    expect(rearOfBodyX(mask([[40, 160, 50, 52]]), 200, 100, AT, -1, 6)).toBeNull();
    expect(rearOfBodyX(mask([[40, 160, 0, 20]]), 200, 100, AT, -1, 6)).toBeNull();
    expect(rearOfBodyX(mask([[40, 160, 40, 60]]), 200, 100, { x: NaN, y: 50 }, -1, 6)).toBeNull();
  });
});
