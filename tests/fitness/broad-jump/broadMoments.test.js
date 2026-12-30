// When the athlete stood, left the ground and landed (src/tests/broad-jump/moments.js).
import { appText } from "../../helpers/source.js";
import { describe, it, expect } from "vitest";
import { broadMoments, lookTimes, stillMoments, LOOK_BEFORE_MS, LOOK_AFTER_MS } from "@src/tests/broad-jump/moments.js";

const page = appText();
/**
 * The feet at x 400, leaving at 7500 and landing at 8000 at x 700 (frame times far from zero, as on Android).
 * @param {number} o
 */
const frames = o =>
  Array.from({ length: 400 }, (_, i) => {
    const t = i * 33;
    return { t: o + t, ankX: t < 7500 ? 400 : t > 8000 ? 700 : 400 + (t - 7500) * 0.6 };
  });

describe("when the athlete stood, left and landed", () => {
  const o = 433520000;
  it("the guide's words, with the last stand before the jump", () => {
    expect(
      broadMoments({
        phases: [
          ["ready", o],
          ["jump", o + 2000],
          ["air", o + 7600],
          ["landed", o + 8900],
          ["done", o + 10000],
        ],
        stands: [o + 2000, o + 12000],
        frames: [],
      }),
    ).toEqual({ stand: o + 2000, air: o + 7600, landed: o + 8900 });
  });
  it("28 Dec 2026, attempt 5: the guide missed the jump (it came just after the time ran out); it is found from the feet, with the stand before it", () => {
    const m = /** @type {{stand: number, air: number, landed: number}} */ (
      broadMoments({
        phases: [
          ["ready", o + 600],
          ["jump", o + 2000],
          ["ready:late", o + 7000],
          ["jump", o + 10000],
        ],
        stands: [o + 2000, o + 10000],
        frames: frames(o),
      })
    );
    expect(m.stand).toBe(o + 2000);
    expect(Math.abs(m.air - o - 7575)).toBeLessThan(60);
    expect(Math.abs(m.landed - o - 7950)).toBeLessThan(60);
  });
  it("no stand before the jump, or no feet: nothing", () => {
    expect(broadMoments({ phases: [], stands: [o + 10000], frames: frames(o) })).toBeNull();
    expect(broadMoments({ phases: [], stands: [o], frames: [] })).toBeNull();
  });
  it("a long wait between the stand and the jump is not looked at", () => {
    const t = lookTimes({ standMs: 2000, airMs: 11000, landedMs: 12000 });
    expect(t.some(x => x > 2300 && x < 11000 - LOOK_BEFORE_MS)).toBe(false);
    expect(Math.max(...t)).toBeGreaterThan(12000 + LOOK_AFTER_MS - 100);
    expect(t.length).toBeLessThan(90);
    expect([...t].sort((a, b) => a - b)).toEqual(t);
  });
});

describe("the still moments next to the jump", () => {
  it("28 Dec 2026, attempt 6: feet that drift a little while standing are still up to the jump, wherever the stand began", () => {
    const x = (/** @type {number} */ t) =>
      t < 60 ? 709 : t < 2000 ? 714 + 0.0024 * t : t < 2240 ? 719.5 : t < 3400 ? 719 + (t - 2240) * 0.27 : 1027;
    const s = stillMoments(Array.from({ length: 80 }, (_, i) => ({ t: i * 65, tall: 393, x: x(i * 65), low: false })));
    expect(s).not.toBeNull();
    expect(/** @type {any} */ (s).before.at(-1).t).toBeGreaterThan(2150);
  });
});

describe("page wiring", () => {
  it("the frame clock is taken off before a time is looked up in the recording (28 Dec 2026: on the phone the two clocks are days apart and every jump was refused)", () => {
    expect(page).toContain("bgClock = tFrame - now;");
    expect(page).toContain("t - bgClock - recStartedAt");
  });
  it("what happens after the guide said done, such as taking the phone away, is not scored", () => {
    expect(page).toContain("recordedFrames.filter(f => f.t <= bgDoneAt)");
    expect(page).toContain(
      "const frames = isBroad ? bgFrames() : recordedFrames; return computeAttemptResult(test, athlete, frames,",
    );
  });
});
