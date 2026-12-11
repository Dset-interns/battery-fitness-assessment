// The scoring is frozen against the tag measurement-freeze-2026-12-13 (owner decision 12 Dec): after the tag, only text and layout may change. This test fails if anything in
// ios/iphone-pwa/src/measure, ios/iphone-pwa/src/protocol or the scoring functions of index.html differs from the tagged text. A deliberate retag (13b) changes FROZEN_TAG below.
// Needs the tag in the clone (git fetch --tags); with no git checkout at all (a packaged ZIP) the test says so and is skipped.
import { describe, it, expect } from "vitest";
import { spawnSync } from "node:child_process";
import path from "node:path";
import fs from "node:fs";
import { topLevelFunctions } from "./helpers/legacy.js";

const FROZEN_TAG = "measurement-freeze-2026-12-13";
const ROOT = path.resolve(import.meta.dirname, "..");
const git = (/** @type {string[]} */ ...a) => spawnSync("git", a, { cwd: ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
const inRepo = git("rev-parse", "--is-inside-work-tree").stdout.trim() === "true";
const hasTag = inRepo && git("rev-parse", "--verify", "--quiet", `${FROZEN_TAG}^{commit}`).status === 0;
/** The page functions that score, evaluate or reject: every top-level function whose name starts with one of these, plus the named helpers they call. */
const SCORING = /^(compute|eval|rejected|sprintAnalyze|shuttleAnalyze|enduranceAnalyze|ballAnalyze|alignPose|levelRow|refHeightReason|refHeightInfo|standingReachBefore|medianFilter|rsn|cellResult|best)/;

describe.skipIf(!inRepo)("scoring is frozen against the tag", () => {
  it(`the tag ${FROZEN_TAG} exists in this clone (fetch tags if not)`, () => { expect(hasTag, `git fetch --tags: ${FROZEN_TAG} not found`).toBe(true); });
  it.skipIf(!hasTag)("src/measure and src/protocol are identical to the tag", () => {
    const d = git("diff", "--stat", FROZEN_TAG, "--", "ios/iphone-pwa/src/measure", "ios/iphone-pwa/src/protocol");
    expect(d.stdout.trim(), d.stdout).toBe("");
  });
  it.skipIf(!hasTag)("the scoring functions of index.html are identical to the tag (text and layout elsewhere may change)", () => {
    const html = (/** @type {string} */ s) => (/<script type="module">([\s\S]*?)<\/script>/.exec(s) || [])[1] || "";
    const tagged = topLevelFunctions(html(git("show", `${FROZEN_TAG}:ios/iphone-pwa/index.html`).stdout));
    const now = topLevelFunctions(html(fs.readFileSync(path.join(ROOT, "ios/iphone-pwa/index.html"), "utf8")));
    const names = Object.keys(tagged).filter(n => SCORING.test(n));
    expect(names.length, "the list of scoring functions must not be empty").toBeGreaterThan(10);
    const changed = names.filter(n => tagged[n] !== now[n]);
    expect(changed, `scoring functions changed since ${FROZEN_TAG}: ${changed.join(", ")}`).toEqual([]);
  });
});
