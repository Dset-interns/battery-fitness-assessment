// The vertical jump sized by the athlete's own height (src/tests/shared/standingSize.js), checked against a drawn
// camera: a body of known size and place, seen by a tilted phone.
import { describe, it, expect } from "vitest";
import {
  sizeFromStands,
  downAt,
  FOOT_EDGE,
  FOOT_MID,
  HAND_SIDE,
  JOINT_OVER_FLOOR_CM,
} from "@src/tests/shared/standingSize.js";

const H = 1280,
  fPx = 940,
  CAM = 110,
  Z = 260,
  TALL = 170;
/**
 * The row of a point `up` cm over the floor, `ahead` cm from the phone.
 * @param {number} up
 * @param {number} ahead
 * @param {number} pitch
 */
const row = (up, ahead, pitch) => H / 2 + fPx * Math.tan(Math.atan((CAM - up) / ahead) + (pitch * Math.PI) / 180);
const stand = (/** @type {number} */ p) => ({
  headY: row(TALL, Z, p),
  soleY: row(0, Z - FOOT_EDGE * TALL, p),
  jointY: row(JOINT_OVER_FLOOR_CM, Z - FOOT_MID * TALL, p),
});
const size = (/** @type {number} */ p, told = p) =>
  /** @type {NonNullable<ReturnType<typeof sizeFromStands>>} */ (
    sizeFromStands([stand(p), stand(p), stand(p)], { heightCm: TALL, pitchUpDeg: told, fPx, H })
  );

describe("size from the height", () => {
  it("finds the distance and the phone's height, level and tilted", () => {
    for (const p of [-5, 0, 4]) {
      const s = size(p);
      expect(s.distCm).toBeCloseTo(Z, 0);
      expect(Math.abs(s.camHeightCm - CAM)).toBeLessThan(2);
      expect(s.sure).toBe(true);
      expect(Math.abs(/** @type {number} */ (s.offPct))).toBeLessThan(1);
    }
  });
  it("a 40 cm jump is 40 cm with the near hand, with the far hand, and with a tilted phone", () => {
    for (const p of [-5, 0, 4])
      for (const near of [true, false]) {
        const at = Z - (near ? 1 : -1) * HAND_SIDE * TALL;
        expect(size(p).gapCm(row(215, at, p), row(255, at, p), near)).toBeCloseTo(40, 0);
      }
  });
  it("ignoring the tilt would be wrong by more than a centimetre at 4 degrees, so an unknown tilt is not sure", () => {
    const at = Z - HAND_SIDE * TALL;
    expect(Math.abs(size(4, 0).gapCm(row(215, at, 4), row(255, at, 4), true) - 40)).toBeGreaterThan(1);
    expect(sizeFromStands([stand(0), stand(0), stand(0)], { heightCm: TALL, pitchUpDeg: null, fPx, H })?.sure).toBe(
      false,
    );
  });
  it("too few pictures give nothing; an outline that ends elsewhere than the feet is not sure", () => {
    expect(sizeFromStands([stand(0), stand(0)], { heightCm: TALL, pitchUpDeg: 0, fPx, H })).toBeNull();
    const bad = { ...stand(0), soleY: stand(0).soleY + 60 };
    expect(sizeFromStands([bad, bad, bad], { heightCm: TALL, pitchUpDeg: 0, fPx, H })?.sure).toBe(false);
    expect(downAt(H / 2, { pitchUpDeg: 0, fPx, H })).toBe(0);
  });
});
