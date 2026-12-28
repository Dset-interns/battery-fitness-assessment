// Page wiring for the camera-source check and the ball-throw wind-up text (the rules themselves: tests/integrity/cameraSource.test.js, tests/guideBullets*.test.js).
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { guideBullets } from "@src/core/guideBullets.js";

const page = fs.readFileSync(path.resolve(import.meta.dirname, "../../ios/iphone-pwa/index.html"), "utf8");
const DEVANAGARI = /[\u0900-\u097F]/;

describe("the camera source on the capture screen", () => {
  it("reads the camera's name once the stream plays, and caps a green result through applyCameraSource only", () => {
    expect(page).toMatch(/import \{ checkCameraSource, applyCameraSource \} from "\.\/src\/integrity\/cameraSource\.js";/);
    expect(page).toMatch(/await videoEl\.play\(\);\s*if \(mine !== captureToken\) return;\s*readVideoQuality\(\);\s*const vt = mediaStream\.getVideoTracks\(\)\[0\];\s*camSource = checkCameraSource\(\{ label: vt && vt\.label,/);
    expect(page).toMatch(/let attemptOut = applyCameraSource\(applyVideoQuality\(/);
    expect(page).toMatch(/camera: \{ status: camSource\.status, label: camSource\.label \}/);
  });
});

describe("the ball-throw wind-up in the on-screen guide", () => {
  it("carries the wind-up in both languages, and it sits behind More detail so the screen stays short", () => {
    const english = /guideEn: "(Backward overhead throw(?:[^"\\]|\\.)*)"/.exec(page)?.[1] ?? "";
    const hindi = /guideHi: "(पीछे की ओर सिर के ऊपर से थ्रो(?:[^"\\]|\\.)*)"/.exec(page)?.[1] ?? "";
    expect(english.length).toBeGreaterThan(300);
    expect(english).toMatch(/Wind-up \(KHOJ Test 6\): hold the ball in both hands with the arms straight, raise it to chest height, then swing it down between the legs by bending the knees\./);
    expect(english).toMatch(/Without any pause .* release it above the head, leaning back with the legs, hips and body extended in a backward arch\./);
    expect(hindi).toMatch(DEVANAGARI);
    expect(hindi).toMatch(/वाइंड-अप/);
    for (const text of [english, hindi]) {
      const { lead, more } = guideBullets(text);
      expect(lead.join(" ")).not.toMatch(/Wind-up|वाइंड-अप/);      // the first three sentences stay as they were
      expect(more.join(" ")).toMatch(/Wind-up|वाइंड-अप/);
    }
  });
});
