// The order of web/: every file is in the map, one fitness test does not lean on another, rules do not lean on screens,
// and files and functions stay short.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { parse } from "acorn";
import { FOLDERS, filesOf, makeMap, summary } from "../../tools/map/make_map.mjs";

const WEB = path.resolve(import.meta.dirname, "../../web");
const MAX_FILE = 300;
const MAX_FUNCTION = 60;
const MAX_LINE = 120;

/** Files that are longer, with their length: a number here may only go down. */
const LONG_FILES = {
  "app/actions.js": 539,
  "capture/onFrame.js": 418,
  "capture/recorder.js": 376,
  "capture/scalePicker.js": 438,
  "capture/scoreAndSave.js": 478,
  "capture/setupPanel.js": 390,
  "integrity/continuity.js": 326,
  "integrity/declaration.js": 310,
  "report/pilotCsv.js": 437,
  "scoring/attempts.js": 307,
  "scoring/confidenceMeter.js": 339,
  "scoring/reasons.js": 2522,
  "storage/migrate.js": 883,
  "sync/runner.js": 341,
  "sync/syncNow.js": 373,
  "tests/ball-throw/flight3d.js": 392,
  "tests/ball-throw/read.js": 448,
  "tests/broad-jump/measure.js": 624,
  "tests/broad-jump/read.js": 442,
  "tests/height/live.js": 386,
  "tests/shared/motionTiming.js": 388,
  "tests/shared/sidePicture.js": 454,
  "tests/sit-reach/guide.js": 495,
  "tests/sit-reach/handAndHeels.js": 478,
  "tests/sit-reach/measure.js": 719,
  "tests/sit-reach/read.js": 327,
  "tests/sit-ups/counter.js": 892,
  "tests/sit-ups/read.js": 410,
  "tests/vertical-jump/analysis.js": 539,
  "tests/vertical-jump/guide.js": 466,
  "tests/vertical-jump/measure.js": 343,
  "tests/vertical-jump/result.js": 409,
  "ui/screens/report.js": 341,
  "vision/sheet/a4Faint.js": 308,
  "vision/sheet/a4Find.js": 1179,
};

/** Functions that are longer, with their length: a number here may only go down. */
const LONG_FUNCTIONS = {
  "app/actions.js#removeAthlete": 70,
  "app/render.js#render": 61,
  "camera/clipReader.js#?": 73,
  "camera/clipReader.js#readClip": 150,
  "camera/exposureGuard.js#startExposureGuard": 117,
  "camera/mp4Frames.js#each": 80,
  "camera/mp4Frames.js#openFrames": 103,
  "camera/mp4Frames.js#parseMp4": 133,
  "camera/readPictures.js#readJumpClip": 80,
  "capture/capture.js#newCapture": 148,
  "capture/drawing.js#drawMeasureOverlay": 72,
  "capture/drawing.js#drawScaleLine": 62,
  "capture/onFrame.js#onFrame": 376,
  "capture/recorder.js#?": 196,
  "capture/recorder.js#bindRecord": 200,
  "capture/scale.js#refreshCalStatus": 63,
  "capture/scalePicker.js#autoFind": 64,
  "capture/scalePicker.js#draw": 123,
  "capture/scalePicker.js#openScalePicker": 405,
  "capture/scoreAndSave.js#scoreAndSave": 396,
  "capture/screen.js#drawCaptureScreen": 75,
  "capture/setupPanel.js#bindSetupPanel": 278,
  "capture/stream.js#startStream": 113,
  "integrity/declaration.js#buildDeclaration": 69,
  "report/exportPdf.js#exportPdf": 81,
  "report/pdf.js#buildPdf": 82,
  "storage/attemptStore.js#recover": 82,
  "storage/migrate.js#migrateResult": 76,
  "storage/migrate.js#parseAuditLine": 151,
  "storage/migrate.js#parseMethod": 143,
  "storage/migrate.js#parseRejection": 124,
  "sync/attemptRows.js#syncAttempts": 76,
  "sync/runner.js#runSync": 213,
  "sync/syncNow.js#buildSyncBatch": 69,
  "sync/syncNow.js#syncDeps": 95,
  "sync/uploader.js#uploadFile": 85,
  "tests/ball-throw/analyseLive.js#ballAnalyze": 96,
  "tests/ball-throw/flight3d.js#findFlight": 69,
  "tests/ball-throw/guide.js#stepThrow": 71,
  "tests/ball-throw/live.js#analyseThrow": 76,
  "tests/ball-throw/movingSpots.js#movingSpots": 68,
  "tests/ball-throw/pictures.js#drawThrow": 75,
  "tests/ball-throw/read.js#readThrow": 316,
  "tests/broad-jump/evaluate.js#evalBroadJump": 158,
  "tests/broad-jump/guide.js#stepBroad": 101,
  "tests/broad-jump/live.js#analyseBroadJump": 87,
  "tests/broad-jump/measure.js#assessTakeOffLine": 70,
  "tests/broad-jump/pictures.js#drawBroadLines": 65,
  "tests/broad-jump/read.js#readBroad": 257,
  "tests/height/live.js#liveA4Look": 188,
  "tests/height/measure.js#evalHeightFrame": 148,
  "tests/height/read.js#readHeightClip": 150,
  "tests/height/reread.js#judgeReread": 109,
  "tests/height/result.js#heightAttemptResult": 135,
  "tests/height/setup.js#setupWords": 69,
  "tests/height/wallFoot.js#findWallFoot": 70,
  "tests/shared/motionTiming.js#enduranceAnalyze": 62,
  "tests/shared/motionTiming.js#shuttleAnalyze": 78,
  "tests/shared/setupSheet.js#bindSetupSheet": 139,
  "tests/shared/sidePicture.js#feetOf": 96,
  "tests/shared/sidePicture.js#matchPictures": 111,
  "tests/sit-reach/evaluate.js#evalSitReach": 192,
  "tests/sit-reach/guide.js#look": 61,
  "tests/sit-reach/guide.js#newReachRun": 128,
  "tests/sit-reach/live.js#analyseReach": 63,
  "tests/sit-reach/measure.js#scoreSitReach": 243,
  "tests/sit-reach/read.js#readReach": 158,
  "tests/sit-ups/counter.js#sitUpResult": 118,
  "tests/sit-ups/counter.js#stepSitUpCount": 161,
  "tests/sit-ups/judge.js#?": 116,
  "tests/sit-ups/judge.js#judgeSitups": 147,
  "tests/sit-ups/live.js#analyseSitups": 82,
  "tests/sit-ups/measure.js#evalSitUps": 137,
  "tests/sit-ups/read.js#?": 117,
  "tests/sit-ups/read.js#readSitups": 185,
  "tests/sit-ups/result.js#situpsResult": 165,
  "tests/vertical-jump/analysis.js#analyzeJump": 356,
  "tests/vertical-jump/checklist.js#jumpChecklist": 177,
  "tests/vertical-jump/frame.js#jumpFrame": 90,
  "tests/vertical-jump/guide.js#jumpSample": 89,
  "tests/vertical-jump/guide.js#stepGuide": 172,
  "tests/vertical-jump/live.js#analyseVerticalJump": 98,
  "tests/vertical-jump/measure.js#findStandingReach": 65,
  "tests/vertical-jump/read.js#jumpFromClip": 159,
  "tests/vertical-jump/result.js#jumpAttemptResult": 375,
  "ui/motion/pages.js#begin": 100,
  "ui/motion/pages.js#createPageMotion": 119,
  "ui/parts/bottomSheet.js#attachSheet": 123,
  "ui/parts/resultView.js#adaptResult": 157,
  "ui/screens/consent.js#bindConsent": 93,
  "ui/screens/manualEntry.js#saveManual": 86,
  "ui/screens/register.js#registerScreen": 64,
  "ui/screens/saved.js#savedScreen": 91,
  "ui/screens/testAttempts.js#cellScreen": 74,
  "vision/sheet/a4Detect.js#detectA4": 77,
  "vision/sheet/a4Faint.js#createFaintFinder": 61,
  "vision/sheet/a4FaintSearch.js#createFaintSearch": 95,
  "vision/sheet/a4Find.js#edgePieces": 86,
  "vision/sheet/a4Find.js#edgeSegments": 74,
  "vision/sheet/a4Find.js#measureSide": 109,
  "vision/sheet/a4Find.js#pieces": 62,
  "vision/sheet/a4Find.js#refineQuad": 133,
  "vision/sheet/liveA4.js#liveStep": 63,
};

/** @param {string} dir @returns {string[]} */
const walk = dir =>
  fs
    .readdirSync(path.join(WEB, dir), { withFileTypes: true })
    .flatMap(e => (e.isDirectory() ? walk(`${dir}/${e.name}`) : [`${dir}/${e.name}`]));

const code = walk("src").map(file => ({ file, text: fs.readFileSync(path.join(WEB, file), "utf8") }));

/** @param {string} file @param {string} text @returns {string[]} the files of web/ it imports */
const imports = (file, text) =>
  [...text.matchAll(/^(?:import|export)[^;]*?from "(\.[^"]+)"/gm)].map(m => path.posix.join(path.posix.dirname(file), m[1]));

/** Every function of a file with its length in lines. @param {string} text @returns {Array<[string, number]>} */
function functions(text) {
  const out = /** @type {Array<[string, number]>} */ ([]);
  const visit = (/** @type {any} */ n, /** @type {string} */ name) => {
    if (!n || typeof n !== "object") return;
    if (Array.isArray(n)) return n.forEach(x => visit(x, name));
    if (!n.type) return;
    if (/Function/.test(n.type)) out.push([n.id?.name || name, n.loc.end.line - n.loc.start.line + 1]);
    const inner = n.type === "VariableDeclarator" ? n.id.name : n.type === "Property" ? n.key.name : undefined;
    for (const k in n) if (k !== "loc") visit(n[k], inner || "?");
  };
  visit(parse(text, { ecmaVersion: 2022, sourceType: "module", locations: true }), "?");
  return out;
}

describe("the map of web/", () => {
  it("knows every folder", () => {
    const known = FOLDERS.map(([dir]) => dir);
    const real = [...walk("src"), ...walk("styles")].map(f => path.posix.dirname(f));
    expect([...new Set(real)].filter(d => !known.includes(d))).toEqual([]);
  });
  it("has a line for every file, taken from the file's first comment", () => {
    const silent = FOLDERS.flatMap(([dir]) =>
      filesOf(dir).filter(f => summary(fs.readFileSync(path.join(WEB, dir, f), "utf8")).length < 10),
    );
    expect(silent).toEqual([]);
  });
  it("is up to date (npm run map)", () => {
    expect(fs.readFileSync(path.join(WEB, "MAP.md"), "utf8").replace(/\r/g, "")).toBe(makeMap());
  });
});

describe("who may import whom", () => {
  const testOf = (/** @type {string} */ f) => /^src\/tests\/([^/]+)\//.exec(f)?.[1];
  it("a fitness test imports no other fitness test", () => {
    const wrong = code.flatMap(({ file, text }) => {
      const own = testOf(file);
      const others = imports(file, text).filter(f => own && testOf(f) && testOf(f) !== own && testOf(f) !== "shared");
      return others.map(f => `${file} -> ${f}`);
    });
    expect(wrong).toEqual([]);
  });
  it("measuring, rules and scoring import no screen, no camera and no page state", () => {
    const pure = /^src\/(protocol|scoring)\/|\/measure\.js$/;
    const wrong = code.flatMap(({ file, text }) =>
      pure.test(file)
        ? imports(file, text)
            .filter(f => /^src\/(ui|capture|camera|app)\//.test(f))
            .map(f => `${file} -> ${f}`)
        : [],
    );
    expect(wrong).toEqual([]);
  });
});

describe("short files, short functions, short lines", () => {
  it("no file is longer than it may be", () => {
    const long = code.flatMap(({ file, text }) => {
      const name = file.slice(4);
      const lines = text.split("\n").length - 1;
      return lines > (/** @type {Record<string, number>} */ (LONG_FILES)[name] || MAX_FILE) ? [`${name}: ${lines}`] : [];
    });
    expect(long).toEqual([]);
  });
  it("no function is longer than it may be", () => {
    const long = code.flatMap(({ file, text }) =>
      functions(text).flatMap(([fn, lines]) => {
        const name = `${file.slice(4)}#${fn}`;
        const max = /** @type {Record<string, number>} */ (LONG_FUNCTIONS)[name] || MAX_FUNCTION;
        return lines > max ? [`${name}: ${lines}`] : [];
      }),
    );
    expect(long).toEqual([]);
  });
  it("no line of code is longer than 120 characters (texts, markup and patterns may be)", () => {
    const long = code.flatMap(({ file, text }) =>
      text.split("\n").flatMap((l, i) => (l.length > MAX_LINE && !/["'`<>]|\/.+\//.test(l) ? [`${file}:${i + 1}`] : [])),
    );
    expect(long).toEqual([]);
  });
});
