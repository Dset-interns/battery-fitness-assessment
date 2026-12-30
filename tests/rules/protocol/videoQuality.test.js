// The 720p, 30 fps video requirement (Concept Note 6.3 and 9.1, second-hand), owner decision of 2 Dec: below 1280x720
// or under 27 fps blocks the recording;
// 27 up to 29 fps is allowed and capped at amber; 29 and above counts as 30.
import { renderReason } from "@src/scoring/reasons.js";
import { describe, it, expect } from "vitest";
import fc from "fast-check";
import * as V from "@src/protocol/videoQuality.js";

describe("checkVideo", () => {
  it("1280x720 at 30 fps meets the requirement", () => {
    expect(V.checkVideo({ width: 1280, height: 720, fps: 30 })).toMatchObject({
      ok: true,
      shortfalls: [],
      known: true,
    });
  });
  it("portrait 720x1280 meets it too: the shape of the phone does not matter", () => {
    expect(V.checkVideo({ width: 720, height: 1280, fps: 30 }).ok).toBe(true);
  });
  it("1080p and 60 fps meet it", () => {
    expect(V.checkVideo({ width: 1920, height: 1080, fps: 60 }).ok).toBe(true);
  });
  it("640x480 is below 720p and is blocked", () => {
    expect(V.checkVideo({ width: 640, height: 480, fps: 30 })).toMatchObject({
      ok: false,
      shortfalls: ["resolution"],
      blocked: true,
    });
  });
  it("a wide but short picture is below 720p (1280x500)", () => {
    expect(V.checkVideo({ width: 1280, height: 500, fps: 30 }).shortfalls).toEqual(["resolution"]);
  });
  it("24 fps is below 30 fps, and below the 27 fps minimum", () => {
    expect(V.checkVideo({ width: 1280, height: 720, fps: 24 })).toMatchObject({
      ok: false,
      shortfalls: ["fps"],
      blocked: true,
      capped: false,
    });
  });
  it("29 fps and above counts as 30: real cameras are never exactly 30", () => {
    for (const fps of [29, 29.4, 29.97, 30, 60])
      expect(V.checkVideo({ width: 1280, height: 720, fps }), String(fps)).toMatchObject({
        ok: true,
        blocked: false,
        capped: false,
      });
  });
  it("from 27 up to (not including) 29 fps is allowed but capped at amber", () => {
    for (const fps of [27, 27.5, 28, 28.99])
      expect(V.checkVideo({ width: 1280, height: 720, fps }), String(fps)).toMatchObject({
        ok: false,
        blocked: false,
        capped: true,
        shortfalls: ["fps"],
      });
  });
  it("under 27 fps is blocked", () => {
    for (const fps of [26.99, 20, 15])
      expect(V.checkVideo({ width: 1280, height: 720, fps }).blocked, String(fps)).toBe(true);
  });
  it("both short gives both shortfalls and is blocked", () => {
    expect(V.checkVideo({ width: 640, height: 480, fps: 15 }).shortfalls).toEqual(["resolution", "fps"]);
  });
  it("an unknown frame rate is not counted against the phone, and the check says it is not fully known", () => {
    const c = V.checkVideo({ width: 1280, height: 720, fps: null });
    expect(c).toMatchObject({ ok: true, known: false, meetsFps: null });
  });
  it("an unknown size is not counted against the phone either", () => {
    expect(V.checkVideo({ width: 0, height: 0, fps: 30 })).toMatchObject({
      ok: true,
      known: false,
      meetsResolution: null,
    });
  });
  it("rubbish input (NaN, negative, strings) is unknown, never a crash", () => {
    for (const bad of [NaN, -5, "30", undefined, Infinity])
      expect(() => V.checkVideo({ width: 1280, height: 720, fps: bad })).not.toThrow();
    expect(V.checkVideo({ width: 1280, height: 720, fps: "30" }).meetsFps).toBeNull();
  });
  it("ok exactly when no shortfall (property)", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 4000 }),
        fc.integer({ min: 0, max: 4000 }),
        fc.option(fc.double({ min: 0, max: 240, noNaN: true }), { nil: null }),
        (width, height, fps) => {
          const c = V.checkVideo({ width, height, fps });
          return c.ok === (c.shortfalls.length === 0);
        },
      ),
      { numRuns: 200 },
    );
  });
});

describe("what to do", () => {
  const block = V.checkVideo({ width: 640, height: 480, fps: 30 }),
    warn = V.checkVideo({ width: 1280, height: 720, fps: 28 }),
    fine = V.checkVideo({ width: 1280, height: 720, fps: 30 });
  it("allows a phone that meets the requirement, warns for 27 to 29 fps, blocks below 720p or under 27 fps", () => {
    expect([
      V.videoAction(fine),
      V.videoAction(warn),
      V.videoAction(block),
      V.videoAction(V.checkVideo({ width: 1280, height: 720, fps: 20 })),
    ]).toEqual(["allow", "warn", "block", "block"]);
  });
  it("the thresholds are the owner's: 27 and 29", () => {
    expect([V.BLOCK_BELOW_FPS, V.FULL_FPS_FROM]).toEqual([27, 29]);
  });
  it("a fact that could not be read is never blocked: unknown fps, unknown size", () => {
    expect(V.videoAction(V.checkVideo({ width: 1280, height: 720, fps: null }))).toBe("allow");
    expect(V.videoAction(V.checkVideo({}))).toBe("allow");
  });
  it("is blocked, warned or allowed, never two at once (property)", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 4000 }),
        fc.integer({ min: 0, max: 4000 }),
        fc.option(fc.double({ min: 0, max: 240, noNaN: true }), { nil: null }),
        (width, height, fps) => {
          const c = V.checkVideo({ width, height, fps });
          return !(c.blocked && c.capped) && (c.ok ? !c.blocked && !c.capped : c.blocked || c.capped);
        },
      ),
      { numRuns: 300 },
    );
  });
});

describe("applyVideoQuality", () => {
  const green = { valid: true, confidence: "GREEN", method: { code: "METHOD_VJUMP" }, reasons: [], audit: [] },
    low = V.checkVideo({ width: 1280, height: 720, fps: 28 });
  it("caps a green result at amber and says why, as the reason VIDEO_BELOW_REQUIRED with the numbers", () => {
    const r = V.applyVideoQuality(green, low);
    expect(r.confidence).toBe("AMBER");
    expect(r.reasons).toEqual([
      { code: "VIDEO_BELOW_REQUIRED", params: { w: 1280, h: 720, fps: 28, reqW: 1280, reqH: 720, reqFps: 30 } },
    ]);
    expect(renderReason(r.reasons[0], "en")).toMatch(/1280x720 at 28\.0 fps, below 1280x720 at 30 fps/);
    expect(renderReason(r.reasons[0], "hi")).toMatch(/1280x720, 28\.0 fps/);
    expect(r.method).toBe(green.method);
  });
  it("leaves a result alone when the video meets the requirement, or the result is not green or not valid", () => {
    const fine = V.checkVideo({ width: 1280, height: 720, fps: 30 });
    expect(V.applyVideoQuality(green, fine)).toBe(green);
    const amber = { ...green, confidence: "AMBER" },
      red = { valid: false, confidence: "RED" };
    expect(V.applyVideoQuality(amber, low)).toBe(amber);
    expect(V.applyVideoQuality(red, low)).toBe(red);
  });
  it("never raises a confidence and does not change its input", () => {
    const before = JSON.stringify(green);
    V.applyVideoQuality(green, low);
    expect(JSON.stringify(green)).toBe(before);
  });
  it("a missing check leaves the result alone", () => {
    expect(V.applyVideoQuality(green, null)).toBe(green);
  });
});
