// Height: the recording minimum (10 s) and the still-hold the measurement needs are two different things; the page must use the hold, not the minimum.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

const page = fs.readFileSync(path.resolve(import.meta.dirname, "../../ios/iphone-pwa/index.html"), "utf8");
const heightLoop = page.slice(page.indexOf('if (test.key === "height") {\n              const isCurrentlyValid'), page.indexOf("limitWarning();", page.indexOf('const isCurrentlyValid')));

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
