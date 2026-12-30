// The standing reach of the Standing Vertical Jump found from sustained evidence, not from every frame passing (rule
// 2a, owner 11 Dec 2026;
// docs/history/REJECT_RULES.md V5). KHOJ Test 4: "keeping the dominant arm raised and stretched completely above the
// head. He/she will then touch
// the marked scale on the wall with the tip of the middle finger without raising heels". Pure function, synthetic
// frames only.
import { describe, it, expect } from "vitest";
import {
  findStandingReach,
  VJ_REACH_SHARE,
  VJ_REACH_BRIDGE_MS,
  VJ_REACH_UNSURE_SHARE,
  STANDING_REACH_HOLD_MS,
} from "@src/tests/vertical-jump/standingReach.js";

const CM = 0.25,
  DT = 1000 / 30;
/**
 * N frames at 30 fps. `bad` frames fail the per-frame test (arm not read as up, no tip). `tipAt(k)` is the tip y in px.
 * @param {{n?: number, bad?: number[], up?: (k: number) => boolean, tipAt?: (k: number) => number}} o
 */
function clip({ n = 45, bad = [], up = () => true, tipAt = () => 150 } = {}) {
  const t = [],
    pass = [],
    armUp = [],
    tip = [];
  for (let k = 0; k < n; k++) {
    const isBad = bad.includes(k),
      u = up(k) && !isBad;
    t.push(k * DT);
    armUp.push(u);
    pass.push(u);
    tip.push(u ? tipAt(k) : NaN);
  }
  return { t, pass, armUp, tip, cmPerPx: CM, takeIdx: n };
}
const find = (/** @type {ReturnType<typeof clip>} */ c) => findStandingReach(c);

describe("a hold that is found", () => {
  it("a clean hold of 1.5 s is found and is the latest window", () => {
    const r = find(clip());
    expect(r.status).toBe("found");
    expect(r.reach?.y).toBe(150);
    expect(r.reach?.to).toBe(44); // the window ends just before take-off
  });
  it("2 dropout frames in a 30-frame hold (a one-frame visibility dip twice) still find the hold", () => {
    const r = find(clip({ n: 31, bad: [8, 20] }));
    expect(r.status).toBe("found");
  });
  it("5 random bad frames in 30 (17 percent) still pass at the share of " + VJ_REACH_SHARE, () => {
    const r = find(clip({ n: 31, bad: [3, 9, 14, 21, 27] }));
    expect(r.status).toBe("found");
  });
  it("a dropout of 3 frames in a row (100 ms, under the bridge of " + VJ_REACH_BRIDGE_MS + " ms) is bridged", () => {
    expect(find(clip({ n: 31, bad: [10, 11, 12] })).status).toBe("found");
  });
  it("a fingertip that jitters by 1 cm is steady (the 3 cm limit is on the 10th to 90th percentile range)", () => {
    expect(find(clip({ n: 31, tipAt: k => 150 + (k % 2 ? 2 : -2) })).status).toBe("found"); // +-2 px = 1 cm range
  });
  it("one wild fingertip frame (the tip jumps 12 cm for one frame) does not break the steadiness: min to max would fail, p10 to p90 does not", () => {
    const r = find(clip({ n: 31, tipAt: k => (k === 15 ? 150 - 48 : 150) }));
    expect(r.status).toBe("found");
    expect(r.reach?.y).toBe(150);
  });
});

describe("what is not a hold", () => {
  it("a real moving arm (a sweep through 10 cm in a second) is not a hold", () => {
    const r = find(clip({ n: 31, tipAt: k => 150 + (k / 30) * 40 })); // 40 px = 10 cm in 1 s
    expect(r.reach === null || r.status !== "found").toBe(true);
    expect(r.status).not.toBe("found");
  });
  it("a hold shorter than " + STANDING_REACH_HOLD_MS + " ms is not found", () => {
    expect(find(clip({ n: 25 })).status).not.toBe("found");
  });
  it("40 percent of the frames bad (under the share) is not a hold", () => {
    expect(find(clip({ n: 31, bad: [2, 3, 4, 5, 6, 7, 8, 14, 15, 16, 17, 18, 19, 20] })).status).not.toBe("found");
  });
  it("a hole of 8 frames (267 ms) in the middle is too long to bridge", () => {
    expect(find(clip({ n: 31, bad: [10, 11, 12, 13, 14, 15, 16, 17] })).status).not.toBe("found");
  });
  it("a flicker of every second frame is 50 percent, under the share: no hold, however short each dropout", () => {
    expect(find(clip({ n: 31, up: k => k % 2 === 0 })).status).not.toBe("found");
  });
  it("the arm never up: none (VJ_NO_STANDING_REACH)", () => {
    const r = find(clip({ up: () => false }));
    expect([r.status, r.reach]).toEqual(["none", null]);
  });
  it("the arm up for 0.65 s only: none", () => {
    expect(find(clip({ n: 100, up: k => k >= 80 })).status).toBe("none");
  });
});

describe("unsure: the arm was up for most of the time but the strict hold is not found", () => {
  it("the arm up in 70 percent of the frames with a jittering tip: unsure, with a reach from the best window", () => {
    const jitter = (/** @type {number} */ k) => 150 + (((k * 7) % 5) - 2) * 5; // +-10 px = +-2.5 cm
    const r = find(clip({ n: 60, up: k => k % 10 >= 3, tipAt: jitter }));
    expect(r.status).toBe("unsure");
    expect(r.armUpShare).toBeGreaterThanOrEqual(VJ_REACH_UNSURE_SHARE);
    expect(Number.isFinite(r.reach?.y)).toBe(true);
  });
  it("the arm up in 50 percent of the frames only: none, not unsure", () => {
    expect(find(clip({ n: 60, up: k => k % 2 === 0 })).status).toBe("none");
  });
});

// ---- V2: the body size before take-off against after landing (rule 2a)
// ------------------------------------------------------------------
import {
  bodySizeChange,
  VJ_SIZE_REJECT_PCT,
  VJ_SIZE_AMBER_PCT,
  VJ_SIZE_UPRIGHT_PCT,
} from "@src/tests/vertical-jump/measure.js";
describe("bodySizeChange: the 75th percentile of the shoulder-to-foot size before take-off against after landing", () => {
  const flat = (/** @type {number} */ v, n = 25) => Array.from({ length: n }, () => v);
  it("the same size is ok with a change of 0", () => {
    expect(bodySizeChange(flat(550), flat(550))).toEqual({ status: "ok", pct: 0 });
  });
  it("one wild frame (a spike of 45 percent) in either window is no change", () => {
    const spiky = flat(550);
    spiky[10] = 800;
    expect(bodySizeChange(spiky, flat(550)).status).toBe("ok");
    expect(bodySizeChange(flat(550), spiky).status).toBe("ok");
  });
  it(
    "a landing crouch (the first 6 of 25 frames 20 percent smaller) does not read as a change of size: the upright size is the " +
      VJ_SIZE_UPRIGHT_PCT * 100 +
      "th percentile",
    () => {
      const post = [...flat(440, 6), ...flat(550, 19)];
      expect(bodySizeChange(flat(550), post).status).toBe("ok");
    },
  );
  it("a sustained 25 percent change is a reject (over " + VJ_SIZE_REJECT_PCT + ")", () => {
    const r = bodySizeChange(flat(550), flat(687.5));
    expect([r.status, Math.round(r.pct ?? 0)]).toEqual(["reject", 25]);
  });
  it(
    "a sustained 15 percent change (between " +
      VJ_SIZE_AMBER_PCT +
      " and " +
      VJ_SIZE_REJECT_PCT +
      ") is unsure, in either direction",
    () => {
      expect(bodySizeChange(flat(550), flat(632.5)).status).toBe("unsure");
      expect(bodySizeChange(flat(550), flat(467.5)).status).toBe("unsure");
    },
  );
  it("the limits are inclusive of the lower side: exactly 10 percent is ok, exactly 20 is unsure", () => {
    expect(bodySizeChange(flat(1000), flat(1100)).status).toBe("ok");
    expect(bodySizeChange(flat(1000), flat(1200)).status).toBe("unsure");
  });
  it("too few readings (under 3 in a window) claim nothing", () => {
    expect(bodySizeChange(flat(550, 2), flat(900)).status).toBe("unknown");
    expect(bodySizeChange(flat(550), [NaN, NaN, NaN]).status).toBe("unknown");
  });
});

// ---- V1: the phone moved, by the median tilt before take-off against after landing (rule 2a)
// -------------------------------------------------
import { phoneTiltShift, VJ_PHONE_TILT_MEDIAN_SHIFT_DEG } from "@src/tests/vertical-jump/measure.js";
describe("phoneTiltShift: the median tilt (pitch, roll) before take-off against after landing", () => {
  const still = (/** @type {number} */ pitch, /** @type {number} */ roll, n = 10) =>
    Array.from({ length: n }, () => ({ pitch, roll }));
  it("the same tilt before and after is no shift, even when a jolt in between made the range large (the jump itself shakes the phone)", () => {
    const post = [{ pitch: 9, roll: -6 }, ...still(0.2, 0, 8)]; // the first frames after landing still jolt
    const r = phoneTiltShift(still(0, 0), post);
    expect(r.moved).toBe(false);
    expect(r.shiftDeg).toBeLessThan(VJ_PHONE_TILT_MEDIAN_SHIFT_DEG);
  });
  it("one outlying sample in a window does not move the median", () => {
    const pre = still(0, 0);
    pre[3] = { pitch: 30, roll: 30 };
    expect(phoneTiltShift(pre, still(0, 0)).moved).toBe(false);
  });
  it(
    "a step of the median tilt over the limit (" +
      VJ_PHONE_TILT_MEDIAN_SHIFT_DEG +
      " degrees) is a move, in pitch or in roll",
    () => {
      expect(phoneTiltShift(still(0, 0), still(4.5, 0)).moved).toBe(true);
      expect(phoneTiltShift(still(0, 0), still(0, -4.5)).moved).toBe(true);
    },
  );
  it("exactly at the limit is not past it", () => {
    expect(phoneTiltShift(still(0, 0), still(4, 0)).moved).toBe(false);
  });
  it("without tilt data (under 3 samples in a window) nothing is claimed: do not block", () => {
    expect(phoneTiltShift(still(0, 0, 2), still(9, 9)).moved).toBe(false);
    expect(phoneTiltShift([], still(9, 9)).moved).toBe(false);
  });
});
