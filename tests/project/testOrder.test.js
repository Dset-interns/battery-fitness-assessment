// The order of the tests themselves: known folders, one way of naming, a first line that says what a file covers, and
// no file that grows without end. What is where: tests/README.md.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "../..");
const FOLDERS = {
  tests: ["data", "fitness", "helpers", "measuring", "project", "rules", "screens", "wiring"],
  "e2e/tests": ["data", "pages", "recording"],
};
const MAX_FILE = 400;

/** Files that are longer, with their length: a number here may only go down. */
const LONG_FILES = {
  "data/integrity/continuity.test.js": 471,
  "data/storage/migrateResult.test.js": 568,
  "data/storage/stateSave.test.js": 688,
  "data/sync/runner.test.js": 419,
  "data/sync/runnerBackend.test.js": 418,
  "data/sync/uploaderBackend.test.js": 466,
  "fitness/broad-jump/broadJump.test.js": 479,
  "project/pilotCsvNumbers.test.js": 407,
  "rules/scoring/attempts.test.js": 456,
  "screens/pages/resultReasons.test.js": 453,
};

/** Tests outside wiring/ that also read the app's code as text: this list may only get shorter. */
const READS_CODE = [
  "data/storage/coreMigrate.test.js",
  "fitness/broad-jump/broadMoments.test.js",
  "fitness/broad-jump/pageScorer.test.js",
  "fitness/height/pageScorerHeadTop.test.js",
  "fitness/height/sheetWhileRecording.test.js",
  "fitness/shared/testGuides.test.js",
  "fitness/sit-ups/sitTraceGate.test.js",
  "fitness/sit-ups/situpTrace.test.js",
  "fitness/weight/roundingAndAutoStop.test.js",
  "project/looks.test.js",
  "project/offlineStatic.test.js",
  "project/pilotCsvAttempts.test.js",
  "project/version.test.js",
  "rules/protocol/sitReach.test.js",
  "screens/look/edgeColours.test.js",
  "screens/look/motion.test.js",
  "screens/pages/consentSave.test.js",
  "screens/pages/pageImports.test.js",
  "screens/pages/profile.test.js",
  "screens/pages/rulingModes.test.js",
  "screens/pages/savedSheet.test.js",
  "screens/report/legs.test.js",
];

const files = Object.keys(FOLDERS).flatMap(dir =>
  fs
    .readdirSync(path.join(ROOT, dir), { recursive: true })
    .map(f => String(f).split(path.sep).join("/"))
    .filter(f => /\.m?js$/.test(f))
    .map(f => ({ dir, f, text: fs.readFileSync(path.join(ROOT, dir, f), "utf8").replace(/\r/g, "") })),
);
const units = files.filter(x => x.dir === "tests" && x.f.endsWith(".test.js"));

describe("the order of the tests", () => {
  it("every file lies in one of the known folders", () => {
    const known = /** @type {Record<string, string[]>} */ (FOLDERS);
    expect(files.filter(x => !known[x.dir].includes(x.f.split("/")[0])).map(x => x.f)).toEqual([]);
  });
  it("unit tests are named likeThis.test.js, browser tests like-this.spec.mjs", () => {
    const right = { tests: /\/[a-z][A-Za-z0-9]*(\.test)?\.js$/, "e2e/tests": /\/[a-z0-9-]+\.spec\.mjs$/ };
    const named = /** @type {Record<string, RegExp>} */ (right);
    expect(files.filter(x => !named[x.dir].test(x.f)).map(x => x.f)).toEqual([]);
  });
  it("the first line says what the file covers", () => {
    expect(files.filter(x => !/^\/\/ .{15}/.test(x.text)).map(x => x.f)).toEqual([]);
  });
  it("no file is longer than it may be", () => {
    const allowed = /** @type {Record<string, number>} */ (LONG_FILES);
    const long = units.map(x => ({ f: x.f, lines: x.text.split("\n").length - 1 }));
    expect(long.filter(x => x.lines > (allowed[x.f] || MAX_FILE))).toEqual([]);
  });
  it("only wiring/ and the files listed here read the app's code as text", () => {
    const reads = units.filter(x => /helpers\/source\.js"/.test(x.text) && !x.f.startsWith("wiring/")).map(x => x.f);
    expect(reads.filter(f => !READS_CODE.includes(f))).toEqual([]);
  });
});
