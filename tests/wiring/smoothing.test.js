// The page smooths the points of the body it reads.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { appText, notImported } from "../helpers/source.js";
import { codeOf } from "../helpers/legacy.js";

const page = appText();
const sw = fs.readFileSync(path.resolve(import.meta.dirname, "../../web/sw.js"), "utf8");

describe("the page smooths the landmarks it reads", () => {
  it("imports the smoother and runs the athlete's landmarks through it before the live evaluation", () => {
    expect(notImported(["newSmoother", "smoothLandmarks"])).toEqual([]);
    expect(page).toMatch(
      /const lm = smoothLandmarks\(lmSmoother, person, tFrame\);\s*const tE = performance\.now\(\);\s*const ev = judgePose\(lm, mask, W, H\);/,
    );
    expect(page).toMatch(
      /if \(isReach\) return reachPlace\(lm, W, H\); const live = evaluateLiveFrame\(test\.key, lm,/,
    );
  });
  it("makes a new smoother when the test on screen changes", () => {
    expect(page).toContain("if (!lmSmoother || lmSmoother.testKey !== test.key) lmSmoother = newSmoother(test.key);");
  });
  it("keeps no list of tests of its own: which tests are smoothed is the module's table", () => {
    // everything up to the reading of the pose
    const around = codeOf("readAthlete").split("logSoles(")[0];
    expect(around).toContain("lmSmoother = newSmoother");
    expect(around).toContain("judgePose(");
    expect(around).not.toMatch(/"height"|"sit_and_reach"/);
  });
  it("is cached for offline use", () => {
    expect(sw).toContain('"src/vision/landmarkSmoother.js"');
  });
});
