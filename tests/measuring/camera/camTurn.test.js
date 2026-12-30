// Which way up a camera frame is (src/camera/camTurn.js).
import { describe, it, expect } from "vitest";
import {
  screenUp,
  nextQuarter,
  tiltIn,
  worldSize,
  toWorld,
  screenToWorldVec,
  worldToScreenVec,
  TURN_SWITCH_DEG,
} from "@src/camera/camTurn.js";

describe("camTurn: which way up the camera frame is", () => {
  it("an upright phone (beta 90) needs no turn", () => {
    expect(screenUp(90, 0).ang).toBeCloseTo(0, 6);
    expect(nextQuarter(90, 0, 0)).toBe(0);
  });
  it("a phone on its side gives a quarter turn, and the other side the opposite quarter", () => {
    const a = nextQuarter(0, 90, 0),
      b = nextQuarter(0, -90, 0);
    expect([1, 3]).toContain(a);
    expect(b).toBe((a + 2) % 4);
  });
  it("an upside-down phone gives a half turn", () => {
    expect(nextQuarter(-90, 0, 0)).toBe(2);
  });
  it("keeps the turn near the 45 degree border and when the phone lies flat", () => {
    const q = nextQuarter(0, 90, 0);
    expect(nextQuarter(Math.cos(Math.PI / 4) * 90, 45, 0)).toBe(0); // half way: no flip
    expect(nextQuarter(2, 3, q)).toBe(q); // nearly flat on its back
  });
  it("switches once the phone is inside the switching margin of the new quarter", () => {
    // gamma alone with beta 0 points up straight to a side; 90 - TURN_SWITCH_DEG + 1 from the border is inside
    expect(nextQuarter(0, 90, 0)).not.toBe(0);
    expect(TURN_SWITCH_DEG).toBeLessThan(45);
  });
  it("the pitch matches the old 90 - beta for an upright phone and the roll is what is left after the turn", () => {
    expect(tiltIn(80, 0, 0).pitchUp).toBeCloseTo(-10, 6); // leaning back, screen up: the back camera looks down
    expect(tiltIn(100, 0, 0).pitchUp).toBeCloseTo(10, 6);
    expect(tiltIn(0, 0, 0).pitchUp).toBeCloseTo(-90, 6); // flat on a table: straight down
    expect(Math.abs(tiltIn(90, 0, 0).roll)).toBeLessThan(1e-9);
    const q = nextQuarter(0, 90, 0);
    expect(Math.abs(tiltIn(0, 90, q).roll)).toBeLessThan(1e-6);
    expect(Math.abs(tiltIn(0, 80, q).pitchUp)).toBeCloseTo(10, 6); // a sideways phone leaning back 10 degrees
  });
  it("sizes and points turn with the frame", () => {
    expect(worldSize(720, 1280, 1)).toEqual({ w: 1280, h: 720 });
    expect(worldSize(720, 1280, 2)).toEqual({ w: 720, h: 1280 });
    expect(toWorld({ x: 0, y: 0 }, 720, 1280, 1)).toEqual({ x: 1280, y: 0 });
    expect(toWorld({ x: 720, y: 0 }, 720, 1280, 1)).toEqual({ x: 1280, y: 720 });
    expect(toWorld({ x: 10, y: 20 }, 720, 1280, 2)).toEqual({ x: 710, y: 1260 });
    expect(toWorld({ x: 10, y: 20 }, 720, 1280, 3)).toEqual({ x: 20, y: 710 });
  });
  it("a screen movement and its way back agree for every turn", () => {
    for (let q = 0; q < 4; q++) {
      const w = screenToWorldVec(3, -7, q),
        s = worldToScreenVec(w.x, w.y, q);
      expect(s.x).toBeCloseTo(3, 9);
      expect(s.y).toBeCloseTo(-7, 9);
    }
  });
  it("a frame turned by q and shown turned back puts a moved point where the finger moved", () => {
    // device point moved by (dx, dy) on the screen: its world point moves by screenToWorldVec
    for (let q = 0; q < 4; q++) {
      const a = toWorld({ x: 100, y: 200 }, 720, 1280, q),
        b = toWorld({ x: 105, y: 190 }, 720, 1280, q),
        v = screenToWorldVec(5, -10, q);
      expect(b.x - a.x).toBeCloseTo(v.x, 9);
      expect(b.y - a.y).toBeCloseTo(v.y, 9);
    }
  });
});
