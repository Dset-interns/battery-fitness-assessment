// The page wires the attempt rules; it keeps no count of its own. Pinned here because the page cannot be unit-tested
// as a whole; the
// behaviour is run in a browser by e2e/tests/pages/attempts.spec.mjs. Names quote the handbook clause or ruling.
import { appText } from "../helpers/source.js";
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

const WEB = path.resolve(import.meta.dirname, "../../web");
const resultSheet = fs.readFileSync(path.resolve(import.meta.dirname, "../../web/src/ui/parts/resultSheet.js"), "utf8"); // the sheet after a recording
const page = appText();

describe("the page keeps no attempt count of its own (never hard-code a protocol rule outside src/protocol)", () => {
  it("the test table has no attempts number", () => {
    expect(page).not.toMatch(/^\s*attempts: \d, unit:/m);
  });
  it("nothing reads a count from the test table", () => {
    expect(page).not.toMatch(/te\.b\.attempts|b\.attempts\b/);
  });
});

describe('KHOJ "best of the permitted attempts": the screens follow the permitted number', () => {
  it("the cell screen takes its counts from the attempts view built on the rules in force", () => {
    expect(page).toMatch(/function cellScreen\([\s\S]{0,900}attemptsView\(hist, nAtt\)/);
  });
  it("the Start capture button is off when no attempt is left, and the old 'extra attempt' label is gone", () => {
    expect(page).toMatch(/id="btnOpenCamera"[^>]*\$\{view\.canRecord \? "" : "disabled"\}/);
    expect(page).not.toMatch(/extra attempt/);
  });
  it("recording is refused at the camera when no attempt is left (fail closed), before anything is recorded", () => {
    expect(page).toMatch(/btnRec\.onclick[\s\S]{0,200}startRecording\(\)/);
    expect(page).toMatch(/function cannotRecord[^{]*\{\s*if \(!attemptsView\([^;]{0,120}\.canRecord\) \{/);
    expect(page).toMatch(
      /const why = cannotRecord\(\);\s*if \(why\) return capHint\(why\);[\s\S]*?isRecording = true;/,
    );
  });
  it("a finished recording joins the history only through appendAttempt, and the stored result comes from cellResult", () => {
    expect(page).toMatch(/appendAttempt\(prevHistory, attempt, permittedN\)/);
    expect(page).toMatch(/cellResult\(test\.key, ap\.history, permittedN\)/);
    expect(page).not.toMatch(/const newHistory = \[\.\.\.prevHistory, attemptOut\]/);
  });
  it("a typed result joins the history through appendAttempt too, and is refused when no attempt is left", () => {
    expect(page).toMatch(/function saveManual[\s\S]{0,3500}appendAttempt\(/);
  });
  it("the Re-take button on the saved screen follows the view, not a number", () => {
    expect(page).toMatch(/function savedScreen\([\s\S]{0,600}attemptsView\(/);
  });
});

describe('ruling C23: "upto the assessor if they want to retake an attempt"', () => {
  it("each attempt that counts has a retake button, and the reasons offered are the protocol's list", () => {
    expect(page).toMatch(/retakelast: /);
    expect(page).toMatch(/RETAKE_REASON_CODES\.map/);
    expect(page).toMatch(/retakeConfirm: /);
  });
  it("a retake is saved through markRetake and the result is rewritten from cellResult; a failed save puts the state back", () => {
    expect(page).toMatch(/markRetake\(/);
    expect(page).toMatch(/function applyRetake[\s\S]{0,1800}cellResult\([\s\S]{0,600}persist\(\)/);
  });
  it("the retake texts are in both languages", () => {
    expect(resultSheet).toMatch(/Not fair\? Retake/);
    expect(resultSheet).toMatch(/निष्पक्ष नहीं\? दोबारा लें/);
  });
  it("the audit line naming the replaced attempt is shown on the result sheet and the cell screen", () => {
    expect(page).toMatch(/replacedLine\(/);
  });
});

describe("results made before the limit: recounted loudly at load, never silently", () => {
  it("the loaded state goes through recountResults, every change is logged and the assessor is told", () => {
    expect(page).toMatch(/recountResults\(/);
    expect(page).toMatch(/logEvent\("warn", "ATTEMPTS_RECOUNTED"/);
  });
});

describe("owner decision 8 Dec: every retake and every replaced reading shows on the report, with its reason", () => {
  it("the report card (the screen and the PDF share recordBody) has a box listing retakes, with the reason, and replaced Height/Weight readings with their time", () => {
    expect(page).toMatch(/function retakesBox\(a\)/);
    expect(page).toMatch(/\$\{retakesBox\(a\)\}/);
    expect(page).toMatch(/Retakes and replaced readings/);
    expect(page).toMatch(/पुनः लिए गए और बदले गए रीडिंग/);
  });
  it("the result sheet lists every attempt's note (set aside, replaced, not counted, technical)", () => {
    expect(page).toMatch(/x\.note \? `<div class="small"/);
  });
  it("technical rejections are named as such and do not use an attempt, in both languages", () => {
    expect(page).toMatch(/Technical problem: not counted as an attempt/);
    expect(page).toMatch(/तकनीकी समस्या: प्रयास में नहीं गिना गया/);
  });
  it("Height and Weight show the readings so far and that the latest counts, with no retake button", () => {
    expect(
      fs.readFileSync(path.resolve(import.meta.dirname, "../../web/src/tests/shared/testPage.js"), "utf8"),
    ).toMatch(/replaced: L\(lang, "Replaced"/); // the older ones say so
    expect(page).toMatch(/view\.latest/);
  });
  it("the page stamps the time on every attempt it records", () => {
    expect(page).toMatch(/atMs: Date\.now\(\)/);
  });
});

describe("senior review round 1", () => {
  it("logs ATTEMPTS_RECOUNTED once per change, not for every unchanged cell on every start (NIT 2)", () => {
    expect(page).toMatch(
      /for \(const c of recounted\.changes\) if \(c\.changed\) logEvent\("warn", "ATTEMPTS_RECOUNTED"/,
    );
  });
  it("the sync batch logs a truncation (no silent drop of attempts)", () => {
    expect(page).toMatch(
      /syncAttempts\(a\.id, te\.key, hist, permittedAttempts\(rules\(a\), te\.key\)\.count, e => logEvent\("warn", e\.code, e\)\)/,
    );
  });
  it("a new Weight reading inherits the earlier photo only when the number is the same (MINOR 6)", () => {
    // the choice is made in src/tests/weight/entry.js (run in tests/fitness/weight/weightEntry.test.js); the page hands it
    // the earlier photo and the earlier number
    expect(page).toMatch(/weightPhoto\(\{ [^}]*blob: E\.photoBlob, prevPhoto, prevValue, value: val \}\)/);
    expect(fs.readFileSync(path.join(WEB, "src/tests/weight/entry.js"), "utf8")).toMatch(/photoForReading\(/);
    expect(page).not.toMatch(/else if \(prevPhoto\) entry\.photo = prevPhoto;/);
  });
  it("the comment above rejected() no longer says a technical rejection uses an attempt, and rejectKind is said to be informational (MINOR 3)", () => {
    expect(page).not.toMatch(/both use up an attempt until the assessor sets it aside/);
    expect(page).toMatch(/informational only/);
  });
});
