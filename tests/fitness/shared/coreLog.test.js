// The log: structured entries, nothing personal in them (src/shared/log.js).
import { describe, it, expect, beforeEach } from "vitest";
import { logEvent, getLog, clearLog } from "@src/shared/log.js";

beforeEach(() => clearLog());
describe("structured log", () => {
  it("records level, code, data and time", () => {
    logEvent("error", "POSE_MODEL_CORRUPT", { model: "full" }, () => 1234);
    expect(getLog()).toEqual([{ at: 1234, level: "error", code: "POSE_MODEL_CORRUPT", data: { model: "full" } }]);
  });
  it("keeps only the newest 200 entries", () => {
    for (let i = 0; i < 250; i++) logEvent("info", "E" + i, {}, () => i);
    const l = getLog();
    expect(l).toHaveLength(200);
    expect(l[0].code).toBe("E50");
    expect(l[199].code).toBe("E249");
  });
  it("returns a copy, so a caller cannot change the log", () => {
    logEvent("info", "A");
    getLog().pop();
    expect(getLog()).toHaveLength(1);
  });
});
