// The log: a thing that repeats is written once, and an error becomes a short text (src/shared/log.js).
import { describe, it, expect, beforeEach } from "vitest";
import { logOnce, logEvent, getLog, clearLog, errText } from "@src/shared/log.js";

beforeEach(() => clearLog());
describe("logOnce", () => {
  it("logs a code the first time and not again", () => {
    for (let i = 0; i < 100; i++) logOnce("warn", "MASK_FLOAT_FAILED", { i });
    expect(getLog()).toHaveLength(1);
    expect(getLog()[0]).toMatchObject({ level: "warn", code: "MASK_FLOAT_FAILED", data: { i: 0 } });
  });
  it("logs different codes separately and does not stop a plain logEvent of the same code", () => {
    logOnce("warn", "A");
    logOnce("warn", "B");
    logEvent("warn", "A");
    expect(getLog().map(e => e.code)).toEqual(["A", "B", "A"]);
  });
  it("starts again after clearLog", () => {
    logOnce("info", "X");
    clearLog();
    logOnce("info", "X");
    expect(getLog()).toHaveLength(1);
  });
});
describe("errText", () => {
  it("is the message of an Error and the string form of anything else", () => {
    expect(errText(new Error("boom"))).toBe("boom");
    expect(errText("plain")).toBe("plain");
    expect(errText(null)).toBe("null");
    expect(errText({ message: "x" })).toBe("[object Object]");
  });
});
