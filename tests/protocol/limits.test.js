import { describe, it, expect } from "vitest";
import * as L from "@src/protocol/limits.js";

describe("duration limits, Concept Note 6.3.1 (seconds)", () => {
  const table = {
    height: [10, 30], sit_and_reach: [10, 30], vertical_jump: [15, 30], broad_jump: [15, 30], medicine_ball_throw: [15, 30],
    sprint_30m: [10, 45], shuttle_run: [15, 60], sit_ups: [30, 60], endurance_run: [120, 900],
  };
  for (const [k, [lo, hi]] of Object.entries(table)) {
    it(`${k}: ${lo} to ${hi}`, () => { expect(L.DURATION_SEC[k]).toEqual([lo, hi]); expect(L.minSeconds(k)).toBe(lo); });
  }
  it("covers exactly the nine camera tests", () => { expect(Object.keys(L.DURATION_SEC)).toHaveLength(9); });
});

describe("the endurance run hard-stops at 17 minutes (C38), not at the Concept Note's 15", () => {
  it("the recording limit is 1020 s", () => { expect(L.maxSeconds("endurance_run")).toBe(1020); expect(L.ENDURANCE_HARD_STOP_SEC).toBe(1020); });
  it("the Concept Note's 900 s is kept for the record", () => { expect(L.ENDURANCE_CONCEPT_NOTE_MAX_SEC).toBe(900); });
  it("every other test stops at its Concept Note maximum", () => {
    for (const k of Object.keys(L.DURATION_SEC)) if (k !== "endurance_run") expect(L.maxSeconds(k)).toBe(L.DURATION_SEC[k][1]);
  });
});

describe("what a recording length means (rulings C27 and C37)", () => {
  it("below the minimum is analysed with a warning, never rejected", () => {
    expect(L.durationState("sit_ups", 12)).toBe("below_min");
    expect(L.durationState("sit_ups", 29.9)).toBe("below_min");
  });
  it("within the limits is ok", () => {
    expect(L.durationState("sit_ups", 30)).toBe("ok");
    expect(L.durationState("sit_ups", 54)).toBe("ok");
  });
  it("warns 5 s before the maximum and stops at it", () => {
    expect(L.durationState("sit_ups", 55)).toBe("near_max");
    expect(L.durationState("sit_ups", 59.9)).toBe("near_max");
    expect(L.durationState("sit_ups", 60)).toBe("at_max");
    expect(L.durationState("sit_ups", 75)).toBe("at_max");
  });
  it("the endurance run warns at 1015 s and stops at 1020 s", () => {
    expect(L.durationState("endurance_run", 600)).toBe("ok");
    expect(L.durationState("endurance_run", 1015)).toBe("near_max");
    expect(L.durationState("endurance_run", 1020)).toBe("at_max");
  });
  it("an unknown test is an error", () => { expect(() => L.durationState("weight", 10)).toThrow(/Unknown test/); });
  it("size is advisory: oversize and undersize are reported but nothing rejects", () => {
    expect(L.sizeState("height", 1.2 * 1048576)).toBe("ok");          // 2 MB minimum, 50% tolerance: 1 MB and up is ok
    expect(L.sizeState("height", 0.5 * 1048576)).toBe("undersize");
    expect(L.sizeState("height", 22 * 1048576)).toBe("ok");           // 15 MB maximum, 50% tolerance: up to 22.5 MB is ok
    expect(L.sizeState("height", 23 * 1048576)).toBe("oversize");
  });
  it("the weight photo is 100 KB to 1 MB", () => { expect(L.WEIGHT_PHOTO_BYTES).toEqual([102400, 1048576]); });
});
