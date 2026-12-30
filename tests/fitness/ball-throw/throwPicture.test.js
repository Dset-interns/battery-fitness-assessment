// The moving spots of a picture (src/tests/ball-throw/movingSpots.js) and a place in the world put into the picture
// and back (src/tests/ball-throw/place.js). Drawn pictures only.
import { describe, it, expect } from "vitest";
import { movingSpots } from "@src/tests/ball-throw/movingSpots.js";
import { pictureOf } from "@src/tests/ball-throw/place.js";
import { ray } from "@src/vision/ray.js";

const W = 320,
  H = 180;
/** A textured room with round things in it. @param {Array<{x: number, y: number, r: number}>} balls */
function pic(balls) {
  const data = new Uint8ClampedArray(4 * W * H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const v = balls.some(b => Math.hypot(x + 0.5 - b.x, y + 0.5 - b.y) <= b.r)
        ? 30
        : 140 + 40 * Math.sin(x / 7) * Math.cos(y / 5);
      data.set([v, v, v, 255], 4 * (y * W + x));
    }
  return { data, w: W, h: H };
}

describe("moving spots", () => {
  const ball = (/** @type {number} */ x, r = 6) => ({ x, y: 80, r }),
    still = { x: 250, y: 120, r: 6 };
  it("finds the ball where it is now, to a third of a pixel, and not where it was, where it will be, or a thing that stands still", () => {
    const s = movingSpots(pic([ball(150), still]), pic([ball(110), still]), pic([ball(190), still]), {
      least: 8,
      most: 18,
    });
    expect(s).toHaveLength(1);
    expect(Math.hypot(s[0].x - 150, s[0].y - 80)).toBeLessThan(0.34);
    expect(s[0].size).toBeGreaterThan(10);
    expect(s[0].size).toBeLessThan(13);
  });
  it("leaves out things much too big or too small, and looks only in the box", () => {
    const o = { least: 8, most: 18 };
    expect(movingSpots(pic([ball(150, 30)]), pic([]), pic([]), o)).toEqual([]);
    expect(movingSpots(pic([ball(150, 1)]), pic([]), pic([]), o)).toEqual([]);
    expect(movingSpots(pic([ball(150)]), pic([]), null, { ...o, box: { x0: 0, x1: 100, y0: 0, y1: H } })).toEqual([]);
    expect(movingSpots(pic([ball(150)]), pic([]), null, o)).toHaveLength(1);
  });
});
describe("a place in the picture", () => {
  it("is where ray() sees it, also with a tilted and leaning phone", () => {
    const f = { fPx: 872, pitch: 0.12, roll: -0.05, w: 1280, h: 720 };
    for (const q of [
      { x: -300, d: 90, z: 1000 },
      { x: 420, d: -150, z: 900 },
    ]) {
      const v = ray(pictureOf(q, f), f);
      expect(v.x).toBeCloseTo(q.x / q.z, 9);
      expect(v.down).toBeCloseTo(q.d / q.z, 9);
    }
  });
});
