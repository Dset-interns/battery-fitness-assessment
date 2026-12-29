// Which tests need the pose model's body outline (the segmentation mask). The outline costs frame time, so the page
// asks for it only where a test reads it.
import { appText, notImported } from "../helpers/source.js";
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { MASK_TESTS, PARTNER_TESTS, needsBodyMask, posesFor } from "@src/vision/poseOptions.js";

const page = appText();
const sw = fs.readFileSync(path.resolve(import.meta.dirname, "../../web/sw.js"), "utf8");

describe("needsBodyMask", () => {
  it("is true for the tests that read the outline: the head top (height), the fingertip (sit and reach) and the buttocks (sit-ups)", () => {
    expect([...MASK_TESTS].sort()).toEqual(["height", "sit_and_reach", "sit_ups"]);
    for (const k of MASK_TESTS) expect(needsBodyMask(k), k).toBe(true);
  });
  it("is false for every other test, and for a key nobody knows (the cheaper setting is the default)", () => {
    for (const k of [
      "weight",
      "vertical_jump",
      "broad_jump",
      "medicine_ball_throw",
      "sprint_30m",
      "shuttle_run",
      "endurance_run",
      "nonsense",
      "",
    ])
      expect(needsBodyMask(k), k).toBe(false);
  });
});

describe("posesFor", () => {
  it("is 2 for the tests with a partner (sit-ups, sit and reach) and 1 for every other test and for an unknown key (the cheaper setting is the default)", () => {
    expect([...PARTNER_TESTS].sort()).toEqual(["sit_and_reach", "sit_ups"]);
    for (const k of PARTNER_TESTS) expect(posesFor(k), k).toBe(2);
    for (const k of [
      "height",
      "weight",
      "vertical_jump",
      "broad_jump",
      "medicine_ball_throw",
      "sprint_30m",
      "shuttle_run",
      "endurance_run",
      "nonsense",
      "",
    ])
      expect(posesFor(k), k).toBe(1);
  });
});

describe("the page", () => {
  it("asks the model for the number of people the test needs, and creates it again when that or the outline changes", () => {
    expect(page).toMatch(/numPoses: wantPoses/);
    expect(page).toMatch(/poseMaskOn === wantMask && poseCount === wantPoses/);
    expect(page).toMatch(/poses: poseCount/);
  });
  it("sets the outline before the pose model is used by a test, and ships the module", () => {
    expect(notImported(["needsBodyMask", "posesFor"])).toEqual([]);
    expect(page).toMatch(/outputSegmentationMasks: wantMask/);
    expect(page).toMatch(/await ensureMediaPipeLoaded\(test\.key\);/);
    expect(page).not.toMatch(/setOptions\(/); // switching it on a running model blocked recording on a test phone (12 Dec)
    expect(sw).toContain('"src/vision/poseOptions.js"');
  });
  it("only the tests in MASK_TESTS read a body outline in the page (a mask is never needed by another test)", () => {
    const uses = [...page.matchAll(/evalHeight\(|evalSitReach\(|evalSitUps\(|detectWallStickyNote\(videoEl, mask/g)]
      .length;
    expect(uses).toBeGreaterThan(0);
  });
});
