// When several readings of the A4 sheet agree (src/vision/sheet/a4Detect.js).
import { describe, it, expect } from "vitest";
import { agree, A4_RATIO } from "@src/vision/sheet/a4Detect.js";

const W = 240;

describe("agree", () => {
  const sheet = () =>
    /** @type {any} */ ({
      ok: true,
      ends: [
        { x: 150, y: 170 },
        { x: 150, y: 230 },
      ],
      longPx: 60,
      shortPx: 60 / A4_RATIO,
    });
  it("keeps a result that repeats, and drops one that jumps about or has too few pictures", () => {
    const a = sheet(),
      b = sheet();
    expect(agree([a, b], W)).not.toBe(null);
    expect(agree([a], W)).toBe(null);
    const moved = {
      ...b,
      ends: /** @type {[any, any]} */ ([
        { x: b.ends[0].x + 40, y: b.ends[0].y },
        { x: b.ends[1].x + 40, y: b.ends[1].y },
      ]),
    };
    expect(agree([a, moved], W)).toBe(null);
  });
});
