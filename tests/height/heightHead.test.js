// The head looking straight ahead (src/tests/height/headNod.js): a made-up head seen by a pinhole camera.
import { describe, it, expect } from "vitest";
import { headNodDeg, NOSE_AHEAD_CM, NOSE_BELOW_CM } from "@src/tests/height/headNod.js";

const F = 940,
  H = 1280,
  D = 210;
/** ears at 138 cm, 205 cm from the lens; the head nodded by `deg` (chin down +), the lens at `lens` cm */
const seen = (/** @type {number} */ deg, /** @type {number} */ lens) => {
  const a = (deg * Math.PI) / 180,
    ahead = NOSE_AHEAD_CM * Math.cos(a) - NOSE_BELOW_CM * Math.sin(a),
    below = NOSE_BELOW_CM * Math.cos(a) + NOSE_AHEAD_CM * Math.sin(a);
  const row = (/** @type {number} */ h, /** @type {number} */ d) => H / 2 - (F * (h - lens)) / d;
  return headNodDeg({
    noseY: row(138 - below, D - 5 - ahead),
    earY: row(138, D - 5),
    cmPerPx: (D - 8) / F,
    fPx: F,
    horizonY: H / 2,
  });
};

describe("headNodDeg", () => {
  it("looking straight ahead reads near 0 with the camera low or high", () => {
    for (const lens of [65, 110, 140]) expect(Math.abs(seen(0, lens))).toBeLessThan(3);
  });
  it("chin down is +, chin up is -, within 5 degrees of the truth", () => {
    for (const lens of [65, 110])
      for (const d of [-25, -15, 15, 25]) expect(Math.abs(seen(d, lens) - d)).toBeLessThan(5);
  });
  it("an impossible nose row stays a number", () => {
    expect(headNodDeg({ noseY: 900, earY: 300, cmPerPx: 0.2, fPx: F, horizonY: 640 })).toBeCloseTo(90, 5);
  });
});
