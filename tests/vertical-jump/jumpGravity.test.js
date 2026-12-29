// The vertical jump by the time in the air (src/tests/vertical-jump/airTime.js): a drawn body that flies at 981 cm/s2
// gives back its jump, whatever the knees do.
import { describe, it, expect } from "vitest";
import { jumpByAirTime } from "@src/tests/vertical-jump/airTime.js";

const H = 1280,
  PX = 4;
/** 33 points of an upright body, `up` cm over the floor. @param {number} up */
const body = up => {
  const y = /** @type {Record<number, number>} */ ({
    7: 155,
    8: 155,
    11: 135,
    12: 135,
    13: 160,
    14: 105,
    15: 185,
    16: 80,
    19: 200,
    20: 65,
    23: 88,
    24: 88,
    25: 46,
    26: 46,
    27: 7,
    28: 7,
    31: 1,
    32: 1,
  });
  return Array.from({ length: 33 }, (_, i) => ({ x: 0.5, y: (1200 - ((y[i] ?? 100) + up) * PX) / H }));
};
/**
 * The feet leave at 3 s, the body rises 40 cm more; tuck: the feet are pulled up this much further (cm).
 * @param {(i: number) => boolean} [keep]
 * @param {number} [tuck]
 */
const film = (keep = () => true, tuck = 0) =>
  Array.from({ length: 150 }, (_, i) => i)
    .filter(keep)
    .map(i => {
      const s = i / 30 - 3,
        v = Math.sqrt(2 * 981 * 40),
        u = v * s - 490.5 * s * s,
        up = s > 0 && u > 0 ? u : 0,
        lm = body(up);
      for (const k of [27, 28, 31, 32]) lm[k].y -= (tuck * Math.min(1, up / 20) * PX) / H;
      return { t: (i * 1000) / 30, lm };
    });
const o = { peakMs: 3286, standFromMs: 500, standToMs: 2500, H, cmPerPx: 1 / PX };

describe("the jump by the time in the air", () => {
  it("gives back the drawn jump, with straight legs and with the knees pulled up", () => {
    for (const tuck of [0, 15]) {
      const g = jumpByAirTime(film(undefined, tuck), o);
      expect(g.ok).toBe(true);
      expect(Math.abs(/** @type {number} */ (g.jumpCm) - 40)).toBeLessThan(2.5);
    }
  });
  it("a wrong size shows: a ruler 30 % too big does not give the same jump twice", () => {
    const g = jumpByAirTime(film(), { ...o, cmPerPx: 1.3 / PX });
    expect(40 * 1.3 - /** @type {number} */ (g.jumpCm)).toBeGreaterThan(8);
  });
  it("one picture lost is fine, more at the take-off is not; no jump gives nothing", () => {
    expect(
      jumpByAirTime(
        film(i => i !== 91),
        o,
      ).ok,
    ).toBe(true);
    expect(
      jumpByAirTime(
        film(i => i < 89 || i > 92),
        o,
      ).ok,
    ).toBe(false);
    expect(
      jumpByAirTime(
        film().map(f => ({ ...f, lm: body(0) })),
        o,
      ),
    ).toMatchObject({ ok: false, jumpCm: null });
    expect(jumpByAirTime([], o).ok).toBe(false);
  });
});
