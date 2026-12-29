// Height: the recording minimum (10 s) and the still-hold the measurement needs are two different things; the page must use the hold, not the minimum.
import { codeOf } from "../helpers/legacy.js";
import { describe, it, expect } from "vitest";

const loop = codeOf("bindRecord"), heightLoop = loop.slice(loop.indexOf('if (test.key === "height") { const isCurrentlyValid'), loop.indexOf("limitWarning();", loop.indexOf("const isCurrentlyValid")));

describe("Height capture loop", () => {
  it("finishes from holdProgress (hold met and minimum passed), not from the valid seconds reaching the recording minimum", () => {
    expect(heightLoop).toMatch(/holdProgress\(test\.key, \{ elapsedSec: captureElapsed, validSec, validFrames: validCount \}\)/);
    expect(heightLoop).toMatch(/if \(hp\.done\) \{\s*finishRecording\(\)/);
    expect(heightLoop).not.toMatch(/validSec >= test\.minSec/);
  });
  it("shows the hold the athlete has to stand for, and says when only the recording time is left", () => {
    expect(heightLoop).toMatch(/HOLD_REQUIRED\[test\.key\]\.sec/);
    expect(heightLoop).toMatch(/Done standing\. Recording ends in/);
    expect(heightLoop).toMatch(/खड़े रहना पूरा/);
  });
});
