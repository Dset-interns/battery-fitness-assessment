// How far the picture moved, from the turn sensor (src/camera/gyroShift.js).
import { describe, it, expect } from "vitest";
import { betaAt, fitGyro, gyroShifts, FIT_MIN_R } from "@src/camera/gyroShift.js";

/** A hand shake: tilt in degrees over time (two frequencies), sensor logged at 60 Hz. */
const tilt = (/** @type {number} */ t) => 90 + 1.2 * Math.sin(t / 150) + 0.5 * Math.sin(t / 61);
const sensor = Array.from({ length: 700 }, (_, i) => ({ t: i * 16.7, beta: tilt(i * 16.7) }));
const PX_PER_DEG = 17.5,
  LAG = 140;
/** The picture's shift the camera saw: the tilt `LAG` ms later on the sensor clock than in the clip. */
const frames = (/** @type {number} */ noise) =>
  Array.from({ length: 200 }, (_, i) => {
    const t = i * 33.3;
    return { t, bg: PX_PER_DEG * tilt(t + LAG) + noise * Math.sin(i * 7.1) };
  });

describe("betaAt", () => {
  it("interpolates between samples and is null outside the log", () => {
    const s = [
      { t: 0, beta: 10 },
      { t: 100, beta: 20 },
    ];
    expect(betaAt(s, 50)).toBeCloseTo(15, 6);
    expect(betaAt(s, -1)).toBe(null);
    expect(betaAt(s, 101)).toBe(null);
    expect(betaAt([], 5)).toBe(null);
  });
});

describe("fitGyro", () => {
  it("learns the lag and the pixels per degree from a background that was followed", () => {
    const fit = fitGyro(frames(0.3), sensor);
    expect(fit).not.toBe(null);
    if (fit) {
      expect(Math.abs(fit.lagMs - LAG)).toBeLessThanOrEqual(20);
      expect(fit.pxPerDeg).toBeGreaterThan(15);
      expect(fit.pxPerDeg).toBeLessThan(20);
      expect(fit.r).toBeGreaterThan(FIT_MIN_R);
    }
  });
  it("makes no fit when the phone was still (nothing to fit against), or the background was not followed", () => {
    expect(
      fitGyro(
        Array.from({ length: 100 }, (_, i) => ({ t: i * 33, bg: 0.4 * Math.sin(i) })),
        sensor,
      ),
    ).toBe(null);
    expect(
      fitGyro(
        frames(0).map(f => ({ ...f, bg: null })),
        sensor,
      ),
    ).toBe(null);
  });
  it("makes no fit when the shift does not follow the tilt", () => {
    const noise = Array.from({ length: 200 }, (_, i) => ({
      t: i * 33.3,
      bg: 20 * Math.sin(i * 2.3) * Math.cos(i * 0.37),
    }));
    expect(fitGyro(noise, sensor)).toBe(null);
  });
});

describe("gyroShifts", () => {
  it("gives the shift of each frame from the tilt alone, the same as the background saw (up to a constant)", () => {
    const fit = fitGyro(frames(0), sensor);
    expect(fit).not.toBe(null);
    if (!fit) return;
    const fr = frames(0),
      g = gyroShifts(
        fr.map(f => f.t),
        sensor,
        fit,
      );
    const off = /** @type {number} */ (g[0]) - fr[0].bg;
    for (let i = 0; i < fr.length; i += 7)
      expect(Math.abs(/** @type {number} */ (g[i]) - off - fr[i].bg)).toBeLessThan(2);
  });
  it("is null for frames the tilt log does not cover", () => {
    const fit = { lagMs: 0, pxPerDeg: 10, r: 1, n: 99, ampPx: 9 };
    expect(gyroShifts([-5, 1e6], sensor, fit)).toEqual([null, null]);
  });
});
