// How far the background moved between two pictures (src/vision/bgShift.js).
import { describe, it, expect } from "vitest";
import { stripProfile, profileShift } from "@src/vision/bgShift.js";

const W = 100,
  H = 160;
/**
 * A gray frame whose side strips carry horizontal bands (texture) that sit `down` rows lower, and an athlete bar
 * in the middle.
 * @param {number} down
 * @param {{texture?: boolean, athleteY?: number}} [o]
 */
function frame(down, o = {}) {
  const { texture = true, athleteY = 40 } = o;
  const g = new Uint8Array(W * H).fill(128);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (texture && (x < 18 || x >= W - 18))
        g[y * W + x] = ((Math.floor((y - down) / 7) % 2) + 2) % 2 ? 60 + ((y - down) % 11) : 200 - ((y - down) % 9);
      if (x > 35 && x < 65 && y > athleteY && y < athleteY + 60) g[y * W + x] = 30;
    }
  return { g, w: W, h: H };
}
const body = [{ x: 0.5 }, { x: 0.55 }, { x: 0.45 }];

describe("background shift", () => {
  it("finds a downward shift of the background in rows, to a fraction of a row", () => {
    const ref = stripProfile(frame(0), body),
      cur = stripProfile(frame(5), body);
    expect(ref && cur).toBeTruthy();
    expect(profileShift(/** @type {any} */ (ref), /** @type {any} */ (cur))).toBeCloseTo(5, 0);
    expect(profileShift(/** @type {any} */ (ref), /** @type {any} */ (stripProfile(frame(-4), body)))).toBeCloseTo(
      -4,
      0,
    );
  });
  it("is not fooled by the athlete moving: the same background with the athlete 30 rows higher reads no shift", () => {
    const ref = stripProfile(frame(0), body),
      cur = stripProfile(frame(0, { athleteY: 10 }), body);
    expect(
      Math.abs(/** @type {number} */ (profileShift(/** @type {any} */ (ref), /** @type {any} */ (cur)))),
    ).toBeLessThan(0.3);
  });
  it("says not reliable on a plain wall (no texture in the strips), instead of guessing", () => {
    const ref = stripProfile(frame(0, { texture: false }), body),
      cur = stripProfile(frame(3, { texture: false }), body);
    expect(profileShift(/** @type {any} */ (ref), /** @type {any} */ (cur))).toBe(null);
  });
  it("does not use a frame in which the athlete stands in a strip", () => {
    expect(stripProfile(frame(0), [{ x: 0.1 }, { x: 0.5 }])).toBe(null);
  });
});
