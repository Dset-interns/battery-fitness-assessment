// The 720p / 30 fps check on the capture screen: page wiring (the rules themselves are in
// tests/rules/protocol/videoQuality.test.js).
import { codeOf } from "../helpers/legacy.js";
import { appText } from "../helpers/source.js";
import { describe, it, expect } from "vitest";

const page = appText();

describe("video quality on the capture screen", () => {
  it("reads what the camera delivers once the video plays, and the frame rate from the decoder, not the rate asked for", () => {
    expect(page).toMatch(/await videoEl\.play\(\);\s*if \(mine !== captureToken\) return;\s*readVideoQuality\(\);/);
    expect(page).toMatch(/getVideoPlaybackQuality/);
    expect(page).toMatch(/q1\.totalVideoFrames - q0\.totalVideoFrames/);
  });
  it("declares the state before anything that uses it (a use before the declaration would stop the screen opening)", () => {
    const bind = codeOf("bindDeclarations");
    expect(bind.indexOf("vq = checkVideo({})")).toBeLessThan(bind.indexOf("syncDecl();"));
    expect(bind).toContain("vq = checkVideo({})");
  });
  it("blocks the recording only under the block policy, through the one place that decides if recording may start", () => {
    expect(page).toMatch(
      /function readyOk\(\) \{ return \(?declOk\(\) && \(!isSprint \|\| linesOk\(\)\) && videoAction\(vq\) !== "block"/,
    );
  });
  it("caps the stored result at amber and stores the camera's size and rate with the attempt", () => {
    expect(page).toMatch(
      /const limited = applyPhoneLimits\(shortened, .{0,60}?\); return applyCameraSource\(applyVideoQuality\(limited, vq\)/,
    );
    expect(page).toMatch(/camW: vq\.width, camH: vq\.height, camFps:/);
  });
  it("tells the assessor in both languages what to do: a brighter place for a low frame rate, the back camera for a small picture, once and not twice", () => {
    expect(page).toMatch(
      /a little below 30 fps\. A brighter place helps\. You can record; the result is rated amber\./,
    );
    expect(page).toMatch(/30 fps से थोड़ा कम। अधिक रोशनी से मदद मिलती है/);
    expect(page).toMatch(/Move to a brighter place and wait a few seconds\./);
    expect(page).toMatch(/Use the back camera\./);
    expect(page).not.toMatch(/cannot record this test/);
    expect(page).toMatch(/videoAction\(vq\) === "block" \? "" :/); // the line under the camera says it; the hint under the declaration stays empty
  });
});

describe("the frame rate is measured again while it is not good enough", () => {
  it("a slow first look does not keep Done off for good (24 Dec 2026)", () => {
    expect(page).toMatch(/if \(videoAction\(vq\) !== "allow"\) measureFps\(\);/);
    expect(page).toMatch(/token !== captureToken \|\| isRecording\) return;/);
  });
});
