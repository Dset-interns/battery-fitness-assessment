// How big a clip may be, and when the phone is full (src/protocol/storage.js).
import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { present } from "../../helpers/narrow.js";
import { storageState, maxClipBytes, RESERVE_BYTES, WARN_CLIPS } from "@src/protocol/storage.js";

const MB = 1048576;
describe("maxClipBytes", () => {
  it("is the largest size in the table with 50 percent tolerance: Height 15 MB gives 22.5 MB; the 800 m 200 MB gives 300 MB", () => {
    expect(maxClipBytes("height")).toBe(Math.ceil(22.5 * MB));
    expect(maxClipBytes("endurance_run")).toBe(300 * MB);
  });
  it("is null for a test with no clip (weight) or an unknown one", () => {
    expect(maxClipBytes("weight")).toBeNull();
    expect(maxClipBytes("x")).toBeNull();
  });
});
describe("storageState", () => {
  /** @param {number} free */
  const est = free => ({ quota: 1000 * MB, usage: 1000 * MB - free });
  it("is full when one clip and the reserve do not fit, with the room and the need", () => {
    const need = present(maxClipBytes("sit_ups")),
      s = storageState(est(need + RESERVE_BYTES - 1), "sit_ups");
    expect(s).toEqual({ state: "full", freeBytes: need + RESERVE_BYTES - 1, needBytes: need });
  });
  it("is low when one fits but fewer than three would", () => {
    const need = present(maxClipBytes("sit_ups"));
    expect(storageState(est(need + RESERVE_BYTES), "sit_ups").state).toBe("low");
    expect(storageState(est(need * WARN_CLIPS + RESERVE_BYTES - 1), "sit_ups").state).toBe("low");
    expect(storageState(est(need * WARN_CLIPS + RESERVE_BYTES), "sit_ups").state).toBe("ok");
  });
  it("is unknown, not full, when the phone gives no usable estimate", () => {
    for (const e of [null, undefined, {}, { quota: 0, usage: 0 }, { quota: NaN, usage: 1 }, { quota: 5 * MB }])
      expect(storageState(e, "height").state).toBe("unknown");
  });
  it("is ok for a test with no clip, whatever the room", () => {
    expect(storageState(est(0), "weight").state).toBe("ok");
  });
  it("treats usage above quota as no room", () => {
    expect(storageState({ quota: 100 * MB, usage: 200 * MB }, "height")).toMatchObject({ state: "full", freeBytes: 0 });
  });
  it("gets no better as usage grows (property)", () => {
    /** @type {Record<string, number>} */
    const rank = { ok: 0, low: 1, full: 2 };
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 2000 }), fc.integer({ min: 0, max: 2000 }), (a, b) => {
        const lo = Math.min(a, b),
          hi = Math.max(a, b);
        return (
          rank[storageState({ quota: 2000 * MB, usage: hi * MB }, "broad_jump").state] >=
          rank[storageState({ quota: 2000 * MB, usage: lo * MB }, "broad_jump").state]
        );
      }),
      { numRuns: 200 },
    );
  });
});
