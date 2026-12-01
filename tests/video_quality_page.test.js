// The 720p / 30 fps check on the capture screen: page wiring (the rules themselves are in tests/protocol/videoQuality.test.js).
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

const page = fs.readFileSync(path.resolve(import.meta.dirname, "../ios/iphone-pwa/index.html"), "utf8");

describe("video quality on the capture screen", () => {
  it("reads what the camera delivers once the video plays, and the frame rate from the decoder, not the rate asked for", () => {
    expect(page).toMatch(/await videoEl\.play\(\);\s*readVideoQuality\(\);/);
    expect(page).toMatch(/getVideoPlaybackQuality/);
    expect(page).toMatch(/q1\.totalVideoFrames - q0\.totalVideoFrames/);
  });
  it("declares the state before anything that uses it (a use before the declaration would stop the screen opening)", () => {
    expect(page.indexOf("let vq = checkVideo({})")).toBeLessThan(page.indexOf("const readyOk ="));
    expect(page.indexOf("const readyOk =")).toBeLessThan(page.indexOf("syncDecl();\n      let curDecl"));
  });
  it("blocks the recording only under the block policy, through the one place that decides if recording may start", () => {
    expect(page).toMatch(/const readyOk = \(\) => declOk\(\) && \(!isSprint \|\| linesOk\(\)\) && videoAction\(vq, VIDEO_QUALITY_POLICY\) !== "block"/);
  });
  it("caps the stored result at amber and stores the camera's size and rate with the attempt", () => {
    expect(page).toMatch(/applyVideoQuality\(applyPhoneLimits\(shortened/);
    expect(page).toMatch(/camW: vq\.width, camH: vq\.height, camFps:/);
  });
  it("tells the assessor in both languages, and says plainly when the phone cannot record the test", () => {
    expect(page).toMatch(/is below the required 1280×720 at 30 fps\. Recording is allowed; the result is rated amber\./);
    expect(page).toMatch(/आवश्यक 1280×720, 30 fps से कम है/);
    expect(page).toMatch(/This phone cannot record this test\./);
  });
});
