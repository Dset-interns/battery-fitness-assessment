// 4 x 10 m shuttle: four legs and the total (KHOJ Test 8: the time of the 4 x 10 m course in seconds to two decimals).
// Synthetic runners with known leg times; no camera, no footage.
import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { shuttleAnalyze } from "@src/tests/shuttle/measure.js";
import { motionFrames, shuttleAt } from "../../helpers/gen.js";
import { ok, failed, present } from "../../helpers/narrow.js";

const LS = { startX: 0.1, finishX: 0.9 };
const FRAME = 1000 / 30;
/** @param {number[]} legs @param {{ t0?: number, startX?: number, finishX?: number }} [o] */
const frames = (legs, o = {}) =>
  motionFrames({ seconds: 2 + legs.reduce((a, b) => a + b, 0) + 2, at: shuttleAt({ legs, ...o }) });
/** @param {number[]} legs @param {{ t0?: number, startX?: number, finishX?: number }} [o] */
const run = (legs, o) => shuttleAnalyze(frames(legs, o), LS);

describe("shuttle legs", () => {
  it("reads four equal runs of 2.7 s as four legs of 2.7 s, within two frames each, and a total of 10.8 s", () => {
    const r = ok(run([2.7, 2.7, 2.7, 2.7]));
    expect(r.err).toBeUndefined();
    expect(r.legs).toHaveLength(4);
    r.legs.forEach(l => expect(Math.abs(l - 2.7)).toBeLessThan((2 * FRAME) / 1000));
    expect(Math.abs(r.time - 10.8)).toBeLessThan(0.1);
  });
  it("the four legs add up to the total exactly (to rounding)", () => {
    const r = ok(run([2.4, 2.9, 2.6, 3.1]));
    expect(r.legs.reduce((a, b) => a + b, 0)).toBeCloseTo(r.time, 9);
  });
  it("tells fast legs from slow legs: 2.4, 2.9, 2.6, 3.1 are read within 0.1 s each", () => {
    const want = [2.4, 2.9, 2.6, 3.1],
      r = ok(run(want));
    r.legs.forEach((l, i) => expect(Math.abs(l - want[i])).toBeLessThan(0.1));
  });
  it("the cumulative splits end at the total", () => {
    const r = ok(run([2.5, 2.5, 2.5, 2.5]));
    expect(r.splits).toHaveLength(4);
    expect(r.splits[3]).toBeCloseTo(r.time, 9);
    expect(r.splits[0]).toBeCloseTo(r.legs[0], 9);
  });
  it("still reads a short or noisy turn: a runner who stops 5 percent short of each line", () => {
    const r = ok(
      shuttleAnalyze(
        motionFrames({
          seconds: 15,
          at: t => {
            const a = shuttleAt({ leg: 2.7 })(t);
            return { ...a, cx: a.cx === 0.1 ? a.cx : 0.1 + (present(a.cx) - 0.1) * 0.95 };
          },
        }),
        LS,
      ),
    );
    expect(r.err).toBeUndefined();
    expect(r.legs).toHaveLength(4);
  });
  it("reports an athlete who never reaches the far line as too few lengths, with no legs", () => {
    const r = failed(
      shuttleAnalyze(
        motionFrames({
          seconds: 15,
          at: t => {
            const a = shuttleAt({ leg: 2.7 })(t);
            return { ...a, cx: 0.1 + (present(a.cx) - 0.1) * 0.6 };
          },
        }),
        LS,
      ),
    );
    expect(r.err).toBe("turns");
    expect(/** @type {{ legs?: number[] }} */ (r).legs).toBeUndefined(); // an error carries no legs
  });
  // Realistic legs only (a 10 m run in 2.0 to 3.6 s). With legs as unlike as 1.8 s and 4.5 s side by side the turn
  // time, read as the middle of the time within 3% of the line, is off by up to 0.13 s; that is a limit of the
  // method, to be checked on real runs (docs/development/TUNABLES.md, VERTEX_BAND).
  it("legs are right at any start delay and run direction (property)", () => {
    const arb = fc.record({
      legs: fc.array(fc.double({ min: 2.0, max: 3.6, noNaN: true }), { minLength: 4, maxLength: 4 }),
      t0: fc.double({ min: 1.5, max: 5, noNaN: true }),
      flip: fc.boolean(),
    });
    fc.assert(
      fc.property(arb, ({ legs, t0, flip }) => {
        const L = flip ? { startX: 0.9, finishX: 0.1 } : LS;
        const r = shuttleAnalyze(
          motionFrames({
            seconds: t0 + legs.reduce((a, b) => a + b, 0) + 2,
            at: shuttleAt({ legs, t0, startX: L.startX, finishX: L.finishX }),
          }),
          L,
        );
        return (
          r.err === undefined &&
          r.legs.every((l, i) => Math.abs(l - legs[i]) < 0.12) &&
          Math.abs(r.time - legs.reduce((a, b) => a + b, 0)) < 0.12
        );
      }),
      { numRuns: 40 },
    );
  });
});
