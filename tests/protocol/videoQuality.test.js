// The 720p, 30 fps video requirement (Concept Note 6.3.4, second-hand), behind a policy flag: warn and cap at amber (the default) or block.
import { describe, it, expect } from "vitest";
import fc from "fast-check";
import * as V from "@src/protocol/videoQuality.js";

describe("checkVideo", () => {
  it("1280x720 at 30 fps meets the requirement", () => { expect(V.checkVideo({ width: 1280, height: 720, fps: 30 })).toMatchObject({ ok: true, shortfalls: [], known: true }); });
  it("portrait 720x1280 meets it too: the shape of the phone does not matter", () => { expect(V.checkVideo({ width: 720, height: 1280, fps: 30 }).ok).toBe(true); });
  it("1080p and 60 fps meet it", () => { expect(V.checkVideo({ width: 1920, height: 1080, fps: 60 }).ok).toBe(true); });
  it("640x480 is below 720p", () => { expect(V.checkVideo({ width: 640, height: 480, fps: 30 })).toMatchObject({ ok: false, shortfalls: ["resolution"] }); });
  it("a wide but short picture is below 720p (1280x500)", () => { expect(V.checkVideo({ width: 1280, height: 500, fps: 30 }).shortfalls).toEqual(["resolution"]); });
  it("24 fps is below 30 fps", () => { expect(V.checkVideo({ width: 1280, height: 720, fps: 24 })).toMatchObject({ ok: false, shortfalls: ["fps"] }); });
  it("29.4 fps is a 30 fps camera: real cameras are never exactly 30", () => { expect(V.checkVideo({ width: 1280, height: 720, fps: 29.4 }).ok).toBe(true); });
  it("28.4 fps is below, 28.5 is not (the same 28.5 the device probe uses)", () => {
    expect(V.checkVideo({ width: 1280, height: 720, fps: 28.4 }).ok).toBe(false);
    expect(V.checkVideo({ width: 1280, height: 720, fps: 28.5 }).ok).toBe(true);
  });
  it("both short gives both shortfalls", () => { expect(V.checkVideo({ width: 640, height: 480, fps: 15 }).shortfalls).toEqual(["resolution", "fps"]); });
  it("an unknown frame rate is not counted against the phone, and the check says it is not fully known", () => {
    const c = V.checkVideo({ width: 1280, height: 720, fps: null });
    expect(c).toMatchObject({ ok: true, known: false, meetsFps: null });
  });
  it("an unknown size is not counted against the phone either", () => { expect(V.checkVideo({ width: 0, height: 0, fps: 30 })).toMatchObject({ ok: true, known: false, meetsResolution: null }); });
  it("rubbish input (NaN, negative, strings) is unknown, never a crash", () => {
    for (const bad of [NaN, -5, "30", undefined, Infinity]) expect(() => V.checkVideo({ width: 1280, height: 720, fps: /** @type {any} */ (bad) })).not.toThrow();
    expect(V.checkVideo({ width: 1280, height: 720, fps: /** @type {any} */ ("30") }).meetsFps).toBeNull();
  });
  it("ok exactly when no shortfall (property)", () => {
    fc.assert(fc.property(fc.integer({ min: 0, max: 4000 }), fc.integer({ min: 0, max: 4000 }), fc.option(fc.double({ min: 0, max: 240, noNaN: true }), { nil: null }), (width, height, fps) => {
      const c = V.checkVideo({ width, height, fps }); return c.ok === (c.shortfalls.length === 0);
    }), { numRuns: 200 });
  });
});

describe("the policy", () => {
  const low = V.checkVideo({ width: 640, height: 480, fps: 30 }), fine = V.checkVideo({ width: 1280, height: 720, fps: 30 });
  it("defaults to warn and cap at amber until the owner decides, after the device probe results", () => { expect(V.VIDEO_QUALITY_POLICY).toBe("warn_amber"); });
  it("a phone that meets the requirement is allowed under either policy", () => {
    expect(V.videoAction(fine, V.POLICY.WARN_AMBER)).toBe("allow"); expect(V.videoAction(fine, V.POLICY.BLOCK)).toBe("allow");
  });
  it("a phone below it is warned under warn_amber and blocked under block", () => {
    expect(V.videoAction(low, V.POLICY.WARN_AMBER)).toBe("warn"); expect(V.videoAction(low, V.POLICY.BLOCK)).toBe("block");
  });
  it("an unknown policy fails closed to the stricter one", () => { expect(V.videoAction(low, "something")).toBe("block"); });
});

describe("applyVideoQuality", () => {
  const green = { valid: true, confidence: "GREEN", method: "m", audit: [] }, low = V.checkVideo({ width: 640, height: 480, fps: 24 });
  it("caps a green result at amber and says why, in the method and the audit", () => {
    const r = V.applyVideoQuality(green, low);
    expect(r.confidence).toBe("AMBER"); expect(r.method).toMatch(/640x480.*24 fps.*below 1280x720 at 30 fps/); expect(r.audit.at(-1)).toMatchObject({ label: "Video quality", valid: true });
  });
  it("leaves a result alone when the video meets the requirement, or the result is not green or not valid", () => {
    const fine = V.checkVideo({ width: 1280, height: 720, fps: 30 });
    expect(V.applyVideoQuality(green, fine)).toBe(green);
    const amber = { ...green, confidence: "AMBER" }, red = { valid: false, confidence: "RED" };
    expect(V.applyVideoQuality(amber, low)).toBe(amber); expect(V.applyVideoQuality(red, low)).toBe(red);
  });
  it("never raises a confidence and does not change its input", () => {
    const before = JSON.stringify(green); V.applyVideoQuality(green, low); expect(JSON.stringify(green)).toBe(before);
  });
  it("a missing check leaves the result alone", () => { expect(V.applyVideoQuality(green, null)).toBe(green); });
});
