// The scoring is frozen against the tag measurement-freeze-2026-12-13 (owner decision 12 Dec): after the tag only
// text and
// layout may change. The old measuring and protocol files and the scoring functions of the old page are compared with
// the
// code of today, piece by piece and by what the code does (tests/helpers/sameCode.js): in which file a piece is now,
// and how
// it is laid out, does not matter. A deliberate retag changes FROZEN_TAG below.
// Needs the tag in the clone (git fetch --tags); without a git checkout (a packaged ZIP) the test is skipped.
import { describe, it, expect } from "vitest";
import { spawnSync } from "node:child_process";
import path from "node:path";
import fs from "node:fs";
import { pieces } from "../helpers/sameCode.js";

const FROZEN_TAG = "measurement-freeze-2026-12-13";
const ROOT = path.resolve(import.meta.dirname, "../..");
const OLD = "ios/iphone-pwa"; // where the app was at the time of the tag
const git = (/** @type {string[]} */ ...a) =>
  spawnSync("git", a, { cwd: ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
const inRepo = git("rev-parse", "--is-inside-work-tree").stdout.trim() === "true";
const hasTag = inRepo && git("rev-parse", "--verify", "--quiet", `${FROZEN_TAG}^{commit}`).status === 0;

/** The page functions that score, evaluate or reject: names that start with one of these. */
const SCORING =
  /^(compute|eval|rejected|sprintAnalyze|shuttleAnalyze|enduranceAnalyze|ballAnalyze|alignPose|levelRow|refHeightReason|refHeightInfo|standingReachBefore|medianFilter|rsn|cellResult|best)/;

/**
 * Files changed on purpose after the tag, by their name at the time (27 Dec 2026: faults found with virtual athletes,
 * see
 * tools/validation/virtual/findings.json, the confidence meter and the re-read recordings, asked for by the user).
 */
const CHANGED_FILES = [
  "src/measure/broadJump.js",
  "src/measure/bodyScale.js",
  "src/measure/calibration.js",
  "src/measure/attempts.js",
  "src/protocol/rejections.js",
  "src/measure/situpCounter.js",
  "src/measure/sitReach.js",
  "src/measure/motionTiming.js",
  "src/measure/confidenceMeter.js",
  "src/measure/fingertip.js",
  "src/measure/ballFlight.js",
  "src/measure/reachPicture.js",
];
/** Page functions changed on purpose after the tag, each with its own test of the change. */
const CHANGED_ON_PURPOSE = [
  "evalHeight",
  "computeAttemptResultCore",
  "evalBroadJump",
  "evaluateLiveFrame",
  "levelRow",
  "evalSitReach",
  "ballAnalyze",
];
/** Functions that have another name since. */
const RENAMED = /** @type {Record<string, string>} */ ({ evalJump: "jumpFrame" });

/** @param {string} dir @returns {string[]} */
const filesIn = dir =>
  fs
    .readdirSync(dir, { withFileTypes: true })
    .flatMap(e => (e.isDirectory() ? filesIn(path.join(dir, e.name)) : [path.join(dir, e.name)]));

/** Every piece of today's app by name; a name can be in more than one file. */
function today() {
  const all = /** @type {Record<string, string[]>} */ ({});
  for (const f of [...filesIn(path.join(ROOT, "web/src")), path.join(ROOT, "tools/validation/targets.js")]) {
    for (const [name, code] of Object.entries(pieces(fs.readFileSync(f, "utf8")))) (all[name] ||= []).push(code);
  }
  return all;
}

describe.skipIf(!inRepo)("scoring is frozen against the tag", () => {
  it(`the tag ${FROZEN_TAG} exists in this clone (fetch tags if not)`, () => {
    expect(hasTag, `git fetch --tags: ${FROZEN_TAG} not found`).toBe(true);
  });

  it.skipIf(!hasTag)("the measuring and protocol files do what they did at the tag", () => {
    const listed = git("ls-tree", "-r", "--name-only", FROZEN_TAG, "--", `${OLD}/src/measure`, `${OLD}/src/protocol`);
    const files = listed.stdout.split("\n").filter(f => f.endsWith(".js"));
    const frozen = files.filter(f => !CHANGED_FILES.includes(f.slice(OLD.length + 1)));
    expect(frozen.length).toBeGreaterThan(8);
    const now = today();
    const changed = [];
    for (const f of frozen) {
      for (const [name, code] of Object.entries(pieces(git("show", `${FROZEN_TAG}:${f}`).stdout))) {
        if (!now[name]?.includes(code)) changed.push(`${name} (${f})`);
      }
    }
    expect(changed).toEqual([]);
  });

  it.skipIf(!hasTag)("the scoring functions of the page do what they did at the tag", () => {
    const html = git("show", `${FROZEN_TAG}:${OLD}/index.html`).stdout;
    const tagged = pieces((/<script type="module">([\s\S]*?)<\/script>/.exec(html) || [])[1] || "");
    const names = Object.keys(tagged).filter(n => SCORING.test(n) && !CHANGED_ON_PURPOSE.includes(n));
    expect(names.length, "the list of scoring functions must not be empty").toBeGreaterThan(5);
    const now = today();
    // A renamed function also has other parameters: there only what it does is compared.
    const body = (/** @type {string} */ code) => JSON.stringify(JSON.parse(code)[1]);
    const same = (/** @type {string} */ n) =>
      RENAMED[n] ? now[RENAMED[n]]?.some(c => body(c) === body(tagged[n])) : now[n]?.includes(tagged[n]);
    expect(names.filter(n => !same(n))).toEqual([]);
  });
});
