// The ground plane: checked against a synthetic pinhole camera over a flat ground (no pictures). Synthetic numbers
// only.
import { describe, it, expect } from "vitest";
import {
  focalPxFor,
  typicalFocalPx,
  horizonRow,
  bodyGroundCmPerPx,
  yawFromTape,
  GP_FOCAL_TRUST,
} from "@src/vision/groundPlane.js";

const W = 720,
  H = 1280,
  F = 940,
  R = Math.PI / 180;
/**
 * A camera camH cm over the ground, pitched up by pitchUp degrees and turned by yaw degrees; a point (x across, y
 * up, z ahead, cm) to picture px.
 */
const cam =
  (/** @type {number} */ camH, /** @type {number} */ pitchUp, yaw = 0) =>
  (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ z) => {
    const c = Math.cos(yaw * R),
      s = Math.sin(yaw * R),
      x1 = c * x - s * z,
      z1 = s * x + c * z,
      y1 = y - camH;
    const a = pitchUp * R,
      yc = Math.cos(a) * y1 - Math.sin(a) * z1,
      zc = Math.sin(a) * y1 + Math.cos(a) * z1;
    return { x: W / 2 + (F * x1) / zc, y: H / 2 - (F * yc) / zc };
  };

describe("focal length in picture px", () => {
  it("from the lens: 4.7 mm on a 6.4 mm wide sensor across 1280 px is 940 px", () => {
    expect(focalPxFor([{ facing: "back", focalMm: [4.7], sensorMm: [6.4, 4.8] }], "back", W, H)).toEqual({
      fPx: 940,
      from: "lens",
    });
  });
  it("the camera facing the other way, no list, or a value far from the typical one: the typical value", () => {
    const typ = typicalFocalPx(W, H);
    expect(focalPxFor([{ facing: "front", focalMm: [4.7], sensorMm: [6.4, 4.8] }], "back", W, H)).toEqual({
      fPx: typ,
      from: "typical",
    });
    expect(focalPxFor(null, "back", W, H).from).toBe("typical");
    expect(
      focalPxFor([{ facing: "back", focalMm: [4.7 * (1 + GP_FOCAL_TRUST) * 1.3], sensorMm: [6.4, 4.8] }], "back", W, H)
        .from,
    ).toBe("typical");
  });
});

describe("the horizon row", () => {
  it("level: the middle; pitched up 10 degrees: below the middle by f tan 10", () => {
    expect(horizonRow(0, F, H)).toBe(H / 2);
    expect(horizonRow(10, F, H)).toBeCloseTo(H / 2 + F * Math.tan(10 * R), 6);
  });
});

describe("the scale along the ground at the feet, from the athlete's height", () => {
  for (const [camH, pitchUp] of [
    [100, 0],
    [100, -8],
    [140, -14],
    [60, 5],
  ]) {
    it(`camera ${camH} cm high, pitched ${pitchUp} degrees: the scale equals the true scale across the feet`, () => {
      const P = cam(camH, pitchUp),
        Z = 350,
        hCm = 150;
      const foot = P(0, 0, Z),
        head = P(0, hCm, Z),
        far = P(100, 0, Z);
      const truth = 100 / (far.x - foot.x);
      expect(
        bodyGroundCmPerPx({ heightCm: hCm, headY: head.y, footY: foot.y, fPx: F, pitchUpDeg: pitchUp, H }),
      ).toBeCloseTo(truth, 6);
    });
  }
  it("with no tilt it is the plain height over the height in px", () => {
    const P = cam(100, 0),
      foot = P(0, 0, 350),
      head = P(0, 150, 350);
    expect(bodyGroundCmPerPx({ heightCm: 150, headY: head.y, footY: foot.y, fPx: F, pitchUpDeg: 0, H })).toBeCloseTo(
      150 / (foot.y - head.y),
      6,
    );
  });
  it("the plain scale is off on a tilted camera: the correction matters", () => {
    const P = cam(140, -14),
      foot = P(0, 0, 350),
      head = P(0, 150, 350),
      truth = 100 / (P(100, 0, 350).x - foot.x);
    expect(Math.abs(150 / (foot.y - head.y) / truth - 1)).toBeGreaterThan(0.01);
  });
  it("rows that cannot be a standing person (feet above the horizon, head below the feet) give null", () => {
    expect(bodyGroundCmPerPx({ heightCm: 150, headY: 100, footY: 500, fPx: F, pitchUpDeg: 0, H })).toBeNull();
    expect(bodyGroundCmPerPx({ heightCm: 150, headY: 900, footY: 800, fPx: F, pitchUpDeg: 0, H })).toBeNull();
  });
});

describe("the camera's turn from square, read from the take-off tape", () => {
  for (const [yaw, pitchUp] of [
    [0, 0],
    [4, 0],
    [-6, -10],
    [2, 5],
  ]) {
    it(`turned ${yaw} degrees, pitched ${pitchUp}: read back`, () => {
      const P = cam(100, pitchUp, yaw),
        a = P(30, 0, 300),
        b = P(30, 0, 450); // a tape straight away from the camera's square direction, 30 cm across
      const slope = (b.x - a.x) / (b.y - a.y);
      expect(Math.abs(yawFromTape({ xPx: a.x, footY: a.y, slope, pitchUpDeg: pitchUp, fPx: F, W, H }))).toBeCloseTo(
        Math.abs(yaw),
        4,
      ); // the size of the turn (its side is only a sign convention)
    });
  }
});
