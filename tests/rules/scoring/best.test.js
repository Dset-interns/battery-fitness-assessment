// The best attempt is the score (src/scoring/best.js).
import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { bestAttempt } from "@src/scoring/best.js";
import { present } from "../../helpers/narrow.js";

/** @param {number|null|undefined} value @param {boolean} [valid] @param {Record<string, unknown>} [extra] */
const a = (value, valid = true, extra = {}) => ({ valid, value, ...extra });

describe("the best attempt is the score", () => {
  it("jumps, reach, ball and sit-ups: the highest (KHOJ: the best of three)", () => {
    for (const k of ["vertical_jump", "broad_jump", "sit_and_reach", "medicine_ball_throw", "sit_ups"])
      expect(present(bestAttempt(k, [a(30), a(41), a(38)])).value).toBe(41);
  });
  it("timed runs: the lowest time (30 m: best of two)", () => {
    for (const k of ["sprint_30m", "shuttle_run", "endurance_run"])
      expect(present(bestAttempt(k, [a(5.4), a(5.1), a(5.9)])).value).toBe(5.1);
  });
  it("height: the latest valid reading, not the highest", () => {
    expect(present(bestAttempt("height", [a(171.2), a(170.4)])).value).toBe(170.4);
  });
  it("weight: the latest valid reading, not the highest (owner decision 8 Dec: the latest value stands)", () => {
    expect(present(bestAttempt("weight", [a(52), a(50)])).value).toBe(50);
  });
  it("an invalid attempt never wins, even with a better number", () => {
    expect(present(bestAttempt("broad_jump", [a(200, false), a(180)])).value).toBe(180);
  });
  it("an attempt with no number is skipped", () => {
    expect(present(bestAttempt("broad_jump", [a(null), a(undefined), a(NaN), a(150)])).value).toBe(150);
  });
  it("no valid attempt gives null", () => {
    expect([bestAttempt("sit_ups", []), bestAttempt("sit_ups", [a(10, false)])]).toEqual([null, null]);
  });
  it("a tie keeps the earlier attempt", () => {
    const first = a(40, true, { id: 1 }),
      second = a(40, true, { id: 2 });
    expect(bestAttempt("vertical_jump", [first, second])).toBe(first);
    expect(bestAttempt("sprint_30m", [first, second])).toBe(first);
  });
  it("returns the attempt itself, with its video and audit", () => {
    const x = a(9, true, { video: { key: "v1" } });
    expect(bestAttempt("sit_ups", [a(3), x])).toBe(x);
  });
  it("is never worse than any valid attempt (property)", () => {
    fc.assert(
      fc.property(
        fc.constantFrom("vertical_jump", "sprint_30m", "sit_ups", "height"),
        fc.array(fc.double({ min: 0, max: 1000, noNaN: true }), { minLength: 1, maxLength: 6 }),
        (k, vs) => {
          const best = present(
              bestAttempt(
                k,
                vs.map(v => a(v)),
              ),
            ),
            bv = present(best.value);
          if (k === "height") return bv === vs[vs.length - 1];
          return vs.every(v => (k === "sprint_30m" ? bv <= v : bv >= v));
        },
      ),
      { numRuns: 200 },
    );
  });
});
