// The light behind the home page (src/ui/motion/lightForces.js, homeLight.js): it answers the finger, swings back and
// comes to rest, so that nothing is drawn while nobody touches it.
import { describe, it, expect } from "vitest";
import { MAX_WAVES, TRAIL_PX, WAVE_LIFE_S, atRest, drag, letGo, step, touch } from "@src/ui/motion/lightForces.js";
import { eyeColour } from "@src/ui/motion/homeLight.js";

const FRAME = 1 / 60;
/** @param {import("@src/ui/motion/lightForces.js").Forces} f @param {number} seconds */
const run = (f, seconds) => {
  let more = true;
  for (let t = 0; t < seconds; t += FRAME) more = step(f, FRAME);
  return more;
};

describe("the light under the finger", () => {
  it("rests until it is touched", () => {
    const f = atRest();
    expect(step(f, FRAME)).toBe(false);
    expect(f).toEqual(atRest());
  });
  it("a touch pulls and sends one wave, both from the finger; held, it stays pulled", () => {
    const f = atRest();
    touch(f, 100, 300);
    expect([f.x, f.y, f.waves.length, f.waves[0].x]).toEqual([100, 300, 1, 100]);
    expect(run(f, 3)).toBe(true);
    expect(f.pull).toBeCloseTo(1, 2);
  });
  it("runs after a moving finger and arrives; a longer way leaves waves behind, never more than the shader has", () => {
    const f = atRest();
    touch(f, 0, 0);
    drag(f, TRAIL_PX - 1, 0);
    expect(f.waves).toHaveLength(1);
    step(f, FRAME);
    expect(f.x).toBeGreaterThan(0);
    expect(f.x).toBeLessThan(TRAIL_PX / 2);
    for (let i = 1; i < 20; i++) drag(f, i * (TRAIL_PX + 1), 0);
    expect(f.waves).toHaveLength(MAX_WAVES);
    run(f, 2);
    expect(f.x).toBeCloseTo(19 * (TRAIL_PX + 1), 0);
  });
  it("let go, it swings past its place once and comes to rest by itself", () => {
    const f = atRest();
    touch(f, 50, 50);
    run(f, 1);
    letGo(f);
    let low = 0;
    let seconds = 0;
    while (step(f, FRAME) && seconds < 10) {
      low = Math.min(low, f.pull);
      seconds += FRAME;
    }
    expect(low).toBeLessThan(-0.02);
    expect(low).toBeGreaterThan(-0.5);
    expect(seconds).toBeLessThan(2 * WAVE_LIFE_S);
    expect([f.pull, f.vPull, f.waves.length]).toEqual([0, 0, 0]);
  });
  it("a phone that stops for a moment does not throw it away; a finger that is not down moves nothing", () => {
    const f = atRest();
    drag(f, 300, 300);
    expect(f).toEqual(atRest());
    touch(f, 10, 10);
    drag(f, 400, 700);
    for (const s of [5, 0.4, -1, 5]) step(f, s);
    expect(Math.abs(f.pull)).toBeLessThan(2);
    expect(Math.hypot(f.x, f.y)).toBeLessThan(1500);
  });
});
describe("the colours of the light", () => {
  it("are read as the eye sees them: white is 1, black 0, grey has no colour", () => {
    expect(eyeColour("#ffffff").map(v => +v.toFixed(3) + 0)).toEqual([1, 0, 0]);
    expect(eyeColour("#000000")).toEqual([0, 0, 0]);
    expect(Math.hypot(...eyeColour("#808080").slice(1))).toBeLessThan(0.001);
    expect(eyeColour("#36457a")[2]).toBeLessThan(-0.05); // blue
  });
});
