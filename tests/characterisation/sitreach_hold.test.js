import { describe, it, expect, beforeAll } from "vitest";
import { loadLegacy, tEn, moduleGlobals } from "../helpers/legacy.js";

/** @type {ReturnType<typeof loadLegacy>} */
let L;
beforeAll(async () => { L = loadLegacy({ ...(await moduleGlobals()), t: tEn }); });
// Sit and Reach hold finder: a hold is a run of frames at least 2 s long whose 10-90 percentile spread is within 3.5 cm.
/** @param {(s: number) => number|null} fn @param {number} seconds @param {number} [fps] */
const series = (fn, seconds, fps = 30) => { const t = [], v = [], use = []; for (let i = 0; i < seconds * fps; i++) { const s = i / fps; t.push(s * 1000); const x = fn(s); v.push(x); use.push(x != null); } return { t, v: v.map(x => x ?? 0), use }; };

describe("Sit and Reach 2 s hold (sitReachBestHold)", () => {
  it("finds a steady 2.5 s hold and reports its median", () => {
    const { t, v, use } = series(s => (s < 1 ? 10 + 15 * s : 25 + 0.0), 4);
    const h = L.sitReachBestHold(t, v, use);
    expect(h).not.toBeNull();
    expect(h.value).toBeCloseTo(25, 6);
    expect(h.holdMs).toBeGreaterThanOrEqual(2000);
  });
  it("does not count a hold shorter than 2 s (1.8 s)", () => {
    const { t, v, use } = series(s => (s < 1 ? 5 : s < 2.8 ? 25 : 5 + (s - 2.8) * 20), 4);
    expect(L.sitReachBestHold(t, v, use)).toBeNull();
  });
  it("does not count a slowly creeping reach (drift above 3.5 cm)", () => {
    const { t, v, use } = series(s => 20 + 3 * s, 4);          // 6 cm of drift over 2 s
    expect(L.sitReachBestHold(t, v, use)).toBeNull();
  });
  it("takes the farthest of two valid holds", () => {
    const { t, v, use } = series(s => (s < 3 ? 20 : s < 4 ? 12 : 30), 8);
    expect(L.sitReachBestHold(t, v, use).value).toBeCloseTo(30, 6);
  });
  it("breaks a hold at a gap in the data", () => {
    const { t, v, use } = series(s => (s > 1.9 && s < 2.2 ? null : 25), 4.2);
    expect(L.sitReachBestHold(t, v, use)).toBeNull();
  });
});
