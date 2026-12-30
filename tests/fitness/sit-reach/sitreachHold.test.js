// Sit and reach: the reach has to be held for 2 seconds (src/tests/sit-reach/checks.js).
import { describe, it, expect } from "vitest";
import { sitReachBestHold } from "@src/tests/sit-reach/checks.js";
import { present } from "../../helpers/narrow.js";

// The hold finder now lives in src/tests/sit-reach/measure.js (job sitreach); the expected values are unchanged.
const L = { sitReachBestHold };
// Sit and Reach hold finder: a hold is a run of frames at least 2 s long whose 10-90 percentile spread is within 3.5
// cm.
/** @param {(s: number) => number|null} fn @param {number} seconds @param {number} [fps] */
const series = (fn, seconds, fps = 30) => {
  const t = [],
    v = [],
    use = [];
  for (let i = 0; i < seconds * fps; i++) {
    const s = i / fps;
    t.push(s * 1000);
    const x = fn(s);
    v.push(x);
    use.push(x != null);
  }
  return { t, v: v.map(x => x ?? 0), use };
};

describe("Sit and Reach 2 s hold (sitReachBestHold)", () => {
  it("finds a steady 2.5 s hold and reports its median", () => {
    const { t, v, use } = series(s => (s < 1 ? 10 + 15 * s : 25 + 0.0), 4);
    const h = present(L.sitReachBestHold(t, v, use), "a hold");
    expect(h.value).toBeCloseTo(25, 6);
    expect(h.holdMs).toBeGreaterThanOrEqual(2000);
  });
  it("does not count a hold shorter than 2 s (1.8 s)", () => {
    const { t, v, use } = series(s => (s < 1 ? 5 : s < 2.8 ? 25 : 5 + (s - 2.8) * 20), 4);
    expect(L.sitReachBestHold(t, v, use)).toBeNull();
  });
  it("does not count a slowly creeping reach (drift above 3.5 cm)", () => {
    const { t, v, use } = series(s => 20 + 3 * s, 4); // 6 cm of drift over 2 s
    expect(L.sitReachBestHold(t, v, use)).toBeNull();
  });
  it("takes the farthest of two valid holds", () => {
    const { t, v, use } = series(s => (s < 3 ? 20 : s < 4 ? 12 : 30), 8);
    expect(present(L.sitReachBestHold(t, v, use), "a hold").value).toBeCloseTo(30, 6);
  });
  it("breaks a hold at a gap in the data", () => {
    const { t, v, use } = series(s => (s > 1.9 && s < 2.2 ? null : 25), 4.2);
    expect(L.sitReachBestHold(t, v, use)).toBeNull();
  });
});
