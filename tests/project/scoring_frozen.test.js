// The scoring is frozen against the tag measurement-freeze-2026-12-13 (owner decision 12 Dec): after the tag, only text and layout may change. This test fails if anything in
// ios/iphone-pwa/src/measure, ios/iphone-pwa/src/protocol or the scoring functions of index.html differs from the tagged text. A deliberate retag (13b) changes FROZEN_TAG below.
// Needs the tag in the clone (git fetch --tags); with no git checkout at all (a packaged ZIP) the test says so and is skipped.
import { describe, it, expect } from "vitest";
import { spawnSync } from "node:child_process";
import path from "node:path";
import fs from "node:fs";
import { topLevelFunctions } from "../helpers/legacy.js";

const FROZEN_TAG = "measurement-freeze-2026-12-13";
const ROOT = path.resolve(import.meta.dirname, "../..");
const git = (/** @type {string[]} */ ...a) => spawnSync("git", a, { cwd: ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
const inRepo = git("rev-parse", "--is-inside-work-tree").stdout.trim() === "true";
const hasTag = inRepo && git("rev-parse", "--verify", "--quiet", `${FROZEN_TAG}^{commit}`).status === 0;
/** The page functions that score, evaluate or reject: every top-level function whose name starts with one of these, plus the named helpers they call. */
const SCORING = /^(compute|eval|rejected|sprintAnalyze|shuttleAnalyze|enduranceAnalyze|ballAnalyze|alignPose|levelRow|refHeightReason|refHeightInfo|standingReachBefore|medianFilter|rsn|cellResult|best)/;

/** Functions changed on purpose after the tag, on the working branch, with the reason. Each has its own test of the change (tests/height_feet_gate.test.js). */
/** Files of src/measure or src/protocol changed on purpose after the tag (15 Dec: broadJump.js got BJ_SCALE_BODY_DISAGREE, a new constant only; the functions there are unchanged). */
const CHANGED_FILES = ["ios/iphone-pwa/src/measure/broadJump.js", "ios/iphone-pwa/src/measure/bodyScale.js", "ios/iphone-pwa/src/measure/calibration.js", "ios/iphone-pwa/src/measure/attempts.js", "ios/iphone-pwa/src/protocol/rejections.js",
  // 27 Dec 2026, faults found with virtual athletes (tools/validation/virtual/findings.json) and the confidence meter, asked for by the user: situpCounter, sitReach, motionTiming; new: confidenceMeter, fingertip, ballFlight
  "ios/iphone-pwa/src/measure/situpCounter.js", "ios/iphone-pwa/src/measure/sitReach.js", "ios/iphone-pwa/src/measure/motionTiming.js", "ios/iphone-pwa/src/measure/confidenceMeter.js", "ios/iphone-pwa/src/measure/fingertip.js", "ios/iphone-pwa/src/measure/ballFlight.js", "ios/iphone-pwa/src/measure/reachPicture.js"];      // 23 Dec: rejections.js has one new line, the Height check GATE_LOOK_AHEAD (chin up or down) as a technical rejection; no other class changed      // 23 Dec: attempts.js knows an attempt of an earlier assessment (status "earlier": kept, not counted; src/core/newSession.js, tests/core/newSession.test.js); how attempts of one assessment count is unchanged      // 23 Dec: calibration.js cameraMoved takes the allowed shift as an optional 4th argument (field tuning, src/core/tuning.js); the default and the rule are unchanged (tests/core/tuning.test.js)      // 16 Dec: bodyScale.js is new (the body scale of the broad jump); BJ_SCALE_BODY_DISAGREE left broadJump.js for it
const CHANGED_ON_PURPOSE = ["evalHeight", "computeAttemptResultCore", "evalBroadJump", "evaluateLiveFrame", "levelRow", "evalSitReach", "ballAnalyze"];      // 27 Dec: evalSitReach (fingertip, far knee) and ballAnalyze (scale from the fall), see tools/validation/virtual/findings.json      // 23 Dec: levelRow removed with the wall-mark height it served; the same mapping lives in src/core/levelScale.js levelRowOf      // 23 Dec (owner decision, A4 only): evalHeight is now a wrapper of src/tests/height/heightFrame.js, the Height part of computeAttemptResultCore calls src/tests/height/heightResult.js, and evaluateLiveFrame no longer passes a sticky note to evalHeight; tested in tests/height/heightFrame.test.js, tests/height/heightResult.test.js and tests/height/height_vertex_page.test.js.      // 23 Dec (owner request): computeAttemptResultCore, broad jump only: the scale is chosen by the assessor (opts.scaleMode, bodyScale.js pickBroadScale; the athlete's height is the page default, green only when that Height result was green), and a ground line from the feet that disagrees with the sheet's bottom is amber (BJ_GROUND_DISAGREE); evalBroadJump: each frame also carries the feet's lowest row (groundY). Also 23 Dec: with the camera's focal length and tilt (opts.camera) the body scale is worked out on the ground plane (src/core/groundPlane.js bodyGroundCmPerPx), and a camera tilted, leaning or not square is amber (BJ_CAMERA_TILTED, BJ_CAMERA_ROLLED, BJ_CAMERA_NOT_SQUARE); evalBroadJump frames carry headY and soleY. Tested in tests/jumps/broad_jump_rules_page.test.js, tests/measure/bodyScale.test.js, tests/core/groundRow.test.js and tests/core/groundPlane.test.js.      // evalBroadJump (16 Dec): each frame also carries the athlete's height in pixels (staturePx) for the body scale, tested in tests/jumps/broad_jump_rules_page.test.js and tests/measure/bodyScale.test.js;      // computeAttemptResultCore (15 Dec, broad jump only): a second scale from the athlete's own measured height is compared with the sheet scale (BJ_SCALE_BODY_DISAGREE, src/measure/broadJump.js); a disagreement makes the result amber with a reason. // evalHeight, 14 Dec: the feet-blocked check no longer compares the adult-proportion estimate with heels that are plainly seen (children were blocked on a clear view)

/** Scoring functions moved out of the page after the tag: still frozen, their text in the new file must be the tagged text (indentation and type comments aside). */
const MOVED = /** @type {Record<string, {file: string, name: string}>} */ ({ evalJump: { file: "ios/iphone-pwa/src/tests/vjump/jumpFrame.js", name: "jumpFrame" } });
/** The lines of a function after its first one, without indentation and type comments. @param {string} src */
const bodyOf = src => src.split("\n").slice(1).map(l => l.trim().replace(/\/\*\* @type \{[^*]*\} \*\/ /g, "")).join("\n");

describe.skipIf(!inRepo)("scoring is frozen against the tag", () => {
  it(`the tag ${FROZEN_TAG} exists in this clone (fetch tags if not)`, () => { expect(hasTag, `git fetch --tags: ${FROZEN_TAG} not found`).toBe(true); });
  it.skipIf(!hasTag)("src/measure and src/protocol are identical to the tag", () => {
    const d = git("diff", "--stat", FROZEN_TAG, "--", "ios/iphone-pwa/src/measure", "ios/iphone-pwa/src/protocol", ...CHANGED_FILES.map(f => `:(exclude)${f}`));      // a file changed on purpose is left out of this diff
    expect(d.stdout.trim(), d.stdout).toBe("");
  });
  it.skipIf(!hasTag)("the scoring functions of index.html are identical to the tag (text and layout elsewhere may change)", () => {
    const html = (/** @type {string} */ s) => (/<script type="module">([\s\S]*?)<\/script>/.exec(s) || [])[1] || "";
    const tagged = topLevelFunctions(html(git("show", `${FROZEN_TAG}:ios/iphone-pwa/index.html`).stdout));
    const now = topLevelFunctions(html(fs.readFileSync(path.join(ROOT, "ios/iphone-pwa/index.html"), "utf8")));
    const names = Object.keys(tagged).filter(n => SCORING.test(n) && !CHANGED_ON_PURPOSE.includes(n));
    expect(names.length, "the list of scoring functions must not be empty").toBeGreaterThan(5);      // 16 Dec: was 10; three functions are now changed on purpose
    const moved = (/** @type {string} */ n) => {
      const m = MOVED[n]; if (!m || now[n]) return false;
      const src = fs.readFileSync(path.join(ROOT, m.file), "utf8"), at = src.indexOf(`export function ${m.name}(`);
      return at >= 0 && bodyOf(src.slice(at, src.indexOf("\n}", at) + 2)) === bodyOf(tagged[n]);
    };
    const changed = names.filter(n => tagged[n] !== now[n] && !moved(n));
    expect(changed, `scoring functions changed since ${FROZEN_TAG}: ${changed.join(", ")}`).toEqual([]);
  });
});
