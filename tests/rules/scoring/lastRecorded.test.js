// Field test 23 Dec 2026: the sheet after a recording must describe the attempt just made.
import { describe, it, expect } from "vitest";
import { lastRecorded } from "@src/scoring/lastRecorded.js";
import { present } from "../../helpers/narrow.js";

/** @param {number|null} value @param {Record<string, any>} [extra] */
const a = (value, extra = {}) => ({
  valid: value !== null,
  value,
  unit: "cm",
  confidence: "GREEN",
  reasons: [],
  method: { code: "M" },
  audit: [],
  ...extra,
});
/** @param {Array<number|null>} vs */
const hist = vs => vs.map(v => a(v));

// Field test 23 Dec 2026: a rejected Height attempt (technical: too close) showed the sheet "Saved · Green · 148.0
// cm", the value of the
// earlier attempt that still counts. The sheet after a recording must describe the attempt just made, and name the
// counted result apart.
describe("lastRecorded: what the sheet after a recording shows", () => {
  const tech = {
    valid: false,
    value: null,
    unit: "cm",
    confidence: "RED",
    reasons: [{ code: "TOO_CLOSE" }],
    audit: [],
  };
  it("a technical rejection after a counted Height reading is the one just recorded, not saved, and the earlier value still counts", () => {
    const r = lastRecorded("height", [a(148), tech], Infinity);
    expect(r).not.toBeNull();
    const x = present(r);
    expect(x.no).toBe(2);
    expect(x.status).toBe("technical");
    expect(x.saved).toBe(false);
    expect(x.attempt.value).toBeNull();
    expect(present(x.stillCounts).value).toBe(148);
    expect(x.stillCountsNo).toBe(1);
  });
  it("a valid Height reading is saved and is itself the counted value", () => {
    const x = present(lastRecorded("height", [a(148), a(150)], Infinity));
    expect(x.saved).toBe(true);
    expect(x.attempt.value).toBe(150);
    expect(x.stillCounts).toBeNull();
  });
  it("best of three: a weaker third jump is saved, and the better first one is the counted result", () => {
    const x = present(lastRecorded("vertical_jump", hist([35, 30]), 3));
    expect(x.saved).toBe(true);
    expect(x.attempt.value).toBe(30);
    expect(present(x.stillCounts).value).toBe(35);
  });
  it("an athlete foul uses the attempt and is not saved as a value", () => {
    const foul = { ...tech, reasons: [{ code: "VJ_RUNUP" }] };
    const x = present(lastRecorded("vertical_jump", [foul], 3));
    expect(x.status).toBe("counted");
    expect(x.saved).toBe(false);
    expect(x.stillCounts).toBeNull();
  });
  it("no history gives null", () => {
    expect(lastRecorded("height", [], Infinity)).toBeNull();
  });
  it("another attempt, opened from the list, is shown as itself; a set-aside one keeps its value", () => {
    const val = (/** @type {number} */ v) => ({ valid: true, value: v, unit: "cm", confidence: "GREEN", reasons: [] }),
      list = /** @type {any[]} */ ([val(35), val(30)]);
    const x = present(lastRecorded("vertical_jump", list, 3, 1));
    expect([x.no, x.saved, x.stillCounts]).toEqual([1, true, null]);
    const y = present(
      lastRecorded("vertical_jump", [{ ...list[0], retake: { code: "RETAKE_OTHER", atMs: 1, by: "" } }, list[1]], 3, 1),
    );
    expect([y.status, y.saved, y.stillCountsNo]).toEqual(["retaken", true, 2]);
  });
});
