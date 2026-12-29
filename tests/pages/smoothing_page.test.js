import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { appText, notImported } from "../helpers/source.js";

const page = appText();
const sw = fs.readFileSync(path.resolve(import.meta.dirname, "../../web/sw.js"), "utf8");

describe("the page smooths the landmarks it reads", () => {
  it("imports the smoother and runs the athlete's landmarks through it before the live evaluation", () => {
    expect(notImported(["newSmoother", "smoothLandmarks"])).toEqual([]);
    expect(page).toMatch(/const lm = smoothLandmarks\(lmSmoother, people\[0\], tFrame\);\s*const tE = performance\.now\(\);\s*ev = isReach \? reachPlace\(lm, W, H\) : evaluateLiveFrame\(test\.key, lm,/);
  });
  it("makes a new smoother when the test on screen changes", () => {
    expect(page).toContain("if (!lmSmoother || lmSmoother.testKey !== test.key) lmSmoother = newSmoother(test.key);");
  });
  it("keeps no list of tests of its own: which tests are smoothed is the module's table", () => {
    const i = page.indexOf("lmSmoother = newSmoother"), around = page.slice(i - 400, i + 400);
    expect(around).not.toMatch(/"height"|"sit_and_reach"/);
  });
  it("is cached for offline use", () => {
    expect(sw).toContain('"src/vision/landmarkSmoother.js"');
  });
});
