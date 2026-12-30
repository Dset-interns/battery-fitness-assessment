// How long each recording may be (src/protocol/limits.js).
import { renderReason } from "@src/scoring/reasons.js";
import { describe, it, expect } from "vitest";
import * as L from "@src/protocol/limits.js";
import { present } from "../../helpers/narrow.js";

// L.DURATION_SEC is indexed by a test key held in a string here.
const DURATION = /** @type {Record<string, readonly number[]>} */ (L.DURATION_SEC);

describe("duration limits, Concept Note 6.3.1 (seconds)", () => {
  const table = {
    height: [10, 30],
    sit_and_reach: [10, 30],
    vertical_jump: [15, 30],
    broad_jump: [15, 30],
    medicine_ball_throw: [15, 30],
    sprint_30m: [10, 45],
    shuttle_run: [15, 60],
    sit_ups: [30, 60],
    endurance_run: [120, 900],
  };
  for (const [k, [lo, hi]] of Object.entries(table)) {
    it(`${k}: ${lo} to ${hi}`, () => {
      expect(DURATION[k]).toEqual([lo, hi]);
      expect(L.minSeconds(k)).toBe(lo);
    });
  }
  it("covers exactly the nine camera tests", () => {
    expect(Object.keys(L.DURATION_SEC)).toHaveLength(9);
  });
});

describe("the endurance run hard-stops at 17 minutes (C38), not at the Concept Note's 15", () => {
  it("the recording limit is 1020 s", () => {
    expect(L.maxSeconds("endurance_run")).toBe(1020);
    expect(L.ENDURANCE_HARD_STOP_SEC).toBe(1020);
  });
  it("the Concept Note's 900 s is kept for the record", () => {
    expect(L.ENDURANCE_CONCEPT_NOTE_MAX_SEC).toBe(900);
  });
  it("every other test stops at its Concept Note maximum", () => {
    for (const k of Object.keys(L.DURATION_SEC))
      if (k !== "endurance_run") expect(L.maxSeconds(k)).toBe(DURATION[k][1]);
  });
});

describe("what a recording length means (rulings C27 and C37)", () => {
  it("below the minimum is analysed with a warning, never rejected", () => {
    expect(L.durationState("sit_ups", 12)).toBe("below_min");
    expect(L.durationState("sit_ups", 29.9)).toBe("below_min");
  });
  it("within the limits is ok", () => {
    expect(L.durationState("sit_ups", 30)).toBe("ok");
    expect(L.durationState("sit_ups", 53.9)).toBe("ok");
  });
  it("warns before the maximum, by a share of it (10 percent, at least 5 s), and stops at the maximum", () => {
    expect(L.durationState("sit_ups", 54)).toBe("near_max"); // 60 s maximum: warns 6 s before
    expect(L.durationState("sit_ups", 59.9)).toBe("near_max");
    expect(L.durationState("sit_ups", 60)).toBe("at_max");
    expect(L.durationState("sit_ups", 75)).toBe("at_max");
    expect(L.durationState("height", 25)).toBe("near_max"); // 30 s maximum: 10 percent is 3 s, so the 5 s floor applies
    expect(L.durationState("height", 24.9)).toBe("ok");
  });
  it("the endurance run warns 102 s before the 17 minute stop and stops at 1020 s", () => {
    expect(L.durationState("endurance_run", 600)).toBe("ok");
    expect(L.durationState("endurance_run", 917)).toBe("ok");
    expect(L.durationState("endurance_run", 918)).toBe("near_max");
    expect(L.durationState("endurance_run", 1020)).toBe("at_max");
  });
  it("the warning lead time is 10 percent of the maximum with a floor of 5 s", () => {
    expect(L.nearMaxWarningSec("height")).toBe(5);
    expect(L.nearMaxWarningSec("shuttle_run")).toBe(6);
    expect(L.nearMaxWarningSec("endurance_run")).toBe(102);
  });
  it("the countdown shows the seconds left, never negative", () => {
    expect(L.secondsLeft("sit_ups", 50)).toBe(10);
    expect(L.secondsLeft("sit_ups", 61)).toBe(0);
    expect(L.secondsLeft("endurance_run", 1000)).toBe(20);
  });
  it("an unknown test is an error", () => {
    expect(() => L.durationState("weight", 10)).toThrow(/Unknown test/);
  });
  it("size is advisory: oversize and undersize are reported but nothing rejects", () => {
    expect(L.sizeState("height", 1.2 * 1048576)).toBe("ok"); // 2 MB minimum, 50% tolerance: 1 MB and up is ok
    expect(L.sizeState("height", 0.5 * 1048576)).toBe("undersize");
    expect(L.sizeState("height", 22 * 1048576)).toBe("ok"); // 15 MB maximum, 50% tolerance: up to 22.5 MB is ok
    expect(L.sizeState("height", 23 * 1048576)).toBe("oversize");
  });
  it("the weight photo is 100 KB to 1 MB", () => {
    expect(L.WEIGHT_PHOTO_BYTES).toEqual([102400, 1048576]);
  });
});

describe("the limits the capture screen uses come from this one table", () => {
  it("captureLimits gives minimum and maximum seconds and megabytes", () => {
    expect(L.captureLimits("sprint_30m")).toEqual({ minSec: 10, maxSec: 45, minMB: 2, maxMB: 25 });
    expect(L.captureLimits("endurance_run")).toEqual({ minSec: 120, maxSec: 1020, minMB: 20, maxMB: 200 });
  });
  it("a test with no camera limits (weight) has none", () => {
    expect(L.captureLimits("weight")).toBeNull();
  });
  it("every camera test has limits", () => {
    for (const k of Object.keys(L.DURATION_SEC)) expect(L.captureLimits(k)).not.toBeNull();
  });
});

describe("a recording shorter than the minimum is analysed and capped at amber (C27)", () => {
  it("caps a green result at amber and says why", () => {
    const r = L.capForDuration("sit_ups", 20, "GREEN");
    expect(r).toEqual({ confidence: "AMBER", belowMin: true, minSec: 30, seconds: 20 });
  });
  it("leaves amber and red as they are, and still reports the short clip", () => {
    expect(L.capForDuration("sit_ups", 20, "AMBER").confidence).toBe("AMBER");
    expect(L.capForDuration("sit_ups", 20, "RED")).toMatchObject({ confidence: "RED", belowMin: true });
  });
  it("a clip of exactly the minimum is not short", () => {
    expect(L.capForDuration("sit_ups", 30, "GREEN")).toMatchObject({ confidence: "GREEN", belowMin: false });
  });
  it("a longer clip is untouched", () => {
    expect(L.capForDuration("endurance_run", 400, "GREEN")).toMatchObject({ confidence: "GREEN", belowMin: false });
  });
  it("a test without camera limits is untouched", () => {
    expect(L.capForDuration("weight", 1, "GREEN")).toMatchObject({ confidence: "GREEN", belowMin: false });
  });
});

describe("applyShortClip: the rule applied to an attempt result", () => {
  const green = {
    valid: true,
    value: 22,
    confidence: "GREEN",
    reasons: [],
    method: { code: "METHOD_SITUPS" },
    audit: [{ code: "REP_VALID", valid: true }],
  };
  it("caps a green result from a short clip at amber, keeps the value, and says why as the reason SHORT_CLIP", () => {
    const r = L.applyShortClip(green, "sit_ups", 20);
    expect([r.value, r.confidence, r.valid]).toEqual([22, "AMBER", true]);
    expect(r.reasons).toEqual([{ code: "SHORT_CLIP", params: { seconds: 20, minSec: 30 } }]);
    expect(renderReason(r.reasons[0], "en")).toBe(
      "Short clip: 20.00 s recorded, under the 30 s minimum, so the result is capped at amber",
    );
    expect(r.method).toBe(green.method);
    expect(r.audit).toBe(green.audit);
  });
  it("does not change the object it was given", () => {
    const before = JSON.stringify(green);
    L.applyShortClip(green, "sit_ups", 20);
    expect(JSON.stringify(green)).toBe(before);
  });
  it("returns the same object when the clip is long enough", () => {
    expect(L.applyShortClip(green, "sit_ups", 45)).toBe(green);
  });
  it("returns the same object for a result that is not valid", () => {
    const bad = { valid: false, value: null, confidence: "RED", method: null, reasons: [{ code: "NO_START" }] };
    expect(L.applyShortClip(bad, "sit_ups", 5)).toBe(bad);
  });
  it("an amber result stays amber and still gets the reason", () => {
    expect(L.applyShortClip({ ...green, confidence: "AMBER" }, "sit_ups", 5).confidence).toBe("AMBER");
  });
  it("survives a missing result", () => {
    expect(L.applyShortClip(null, "sit_ups", 5)).toBeNull();
  });
});

describe("the still-hold is not the recording minimum (Height)", () => {
  it("Height needs 3 s of standing and 18 valid frames, and the recording runs on to the 10 s minimum", () => {
    expect(L.HOLD_REQUIRED.height).toEqual({ sec: 3, frames: 18 });
    expect(L.holdProgress("height", { elapsedSec: 4, validSec: 3, validFrames: 90 })).toMatchObject({
      holdMet: true,
      minMet: false,
      done: false,
      minSecLeft: 6,
    });
    expect(L.holdProgress("height", { elapsedSec: 10, validSec: 3, validFrames: 90 })).toMatchObject({
      holdMet: true,
      minMet: true,
      done: true,
    });
  });
  it("does not finish on time alone: a 10 s recording with the athlete never standing correctly is not done", () => {
    expect(L.holdProgress("height", { elapsedSec: 12, validSec: 2, validFrames: 80 })).toMatchObject({
      holdMet: false,
      done: false,
      holdSecLeft: 1,
    });
    expect(L.holdProgress("height", { elapsedSec: 12, validSec: 5, validFrames: 17 })).toMatchObject({
      holdMet: false,
      done: false,
    });
  });
  it("does not ask for a 10 s hold: the hold needed is shorter than the minimum recording", () => {
    expect(L.HOLD_REQUIRED.height.sec).toBeLessThan(present(L.minSeconds("height")));
  });
  it("is null for a test with no hold, and counts the hold as not necessarily in one piece", () => {
    expect(L.holdProgress("sit_ups", { elapsedSec: 40, validSec: 40, validFrames: 400 })).toBeNull();
    expect(present(L.holdProgress("height", { elapsedSec: 20, validSec: 3, validFrames: 30 })).holdMet).toBe(true);
  });
});

describe("recording bitrate (C27, C37: an oversized clip is kept inside the limit by recording it small)", () => {
  const KEYS = Object.keys(L.DURATION_SEC);
  it("a recording that runs to its maximum length stays under the size limit, for every test", () => {
    for (const k of KEYS) expect(L.worstCaseMB(k), k).toBeLessThanOrEqual(present(L.captureLimits(k)).maxMB);
  });
  it("stays between the floor and the ceiling, and the endurance run is fixed low", () => {
    for (const k of KEYS) expect(L.recordingBitrate(k)).toBeGreaterThanOrEqual(L.MIN_BPS);
    for (const k of KEYS.filter(x => x !== "endurance_run"))
      expect(L.recordingBitrate(k)).toBeLessThanOrEqual(L.MAX_BPS);
    expect(L.recordingBitrate("endurance_run")).toBe(L.ENDURANCE_BPS);
  });
  it("refuses an unknown test", () => {
    expect(() => L.recordingBitrate("nope")).toThrow(/Unknown test/);
  });
});

describe("the weight photo size (Concept Note 6.3.1: 100 KB to 1 MB; size never refuses a photo, C37)", () => {
  const blobOf = (/** @type {number} */ n) => ({ size: n });
  it("says where a size sits", () => {
    expect(L.photoSizeState(50 * 1024)).toBe("under");
    expect(L.photoSizeState(100 * 1024)).toBe("ok");
    expect(L.photoSizeState(1048576)).toBe("ok");
    expect(L.photoSizeState(1048577)).toBe("over");
  });
  it("keeps the best encoding when it fits, and does not try the others", async () => {
    const tried = /** @type {unknown[]} */ ([]);
    const r = await L.encodePhotoWithinLimit(async step => {
      tried.push(step);
      return /** @type {Blob} */ (/** @type {unknown} */ (blobOf(300000)));
    });
    expect(tried).toHaveLength(1);
    expect(r).toMatchObject({ state: "ok", step: 0 });
  });
  it("steps down until the photo is under the limit", async () => {
    const sizes = [2000000, 1500000, 900000];
    let i = 0;
    const r = await L.encodePhotoWithinLimit(
      async () => /** @type {Blob} */ (/** @type {unknown} */ (blobOf(sizes[i++]))),
    );
    expect(r).toMatchObject({ state: "ok", step: 2 });
  });
  it("returns the smallest step when even that is over, and a photo that is too small as it is", async () => {
    const over = await L.encodePhotoWithinLimit(
      async () => /** @type {Blob} */ (/** @type {unknown} */ (blobOf(5000000))),
    );
    expect(over).toMatchObject({ state: "over", step: L.PHOTO_STEPS.length - 1 });
    const under = await L.encodePhotoWithinLimit(
      async () => /** @type {Blob} */ (/** @type {unknown} */ (blobOf(20000))),
    );
    expect(under).toMatchObject({ state: "under", step: 0 });
  });
});
