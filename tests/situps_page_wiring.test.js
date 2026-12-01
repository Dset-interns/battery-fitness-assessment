// The sit-up screen is driven by the page, which cannot be unit-tested as a whole. These checks pin the wiring that the measurement
// rules depend on; the behaviour itself is checked in a browser (docs/test-evidence/SITUPS-001.md) and in tests/measure/situpCounter.test.js.
import { describe, it, expect, beforeAll } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { loadLegacy, tEn, moduleGlobals } from "./helpers/legacy.js";
import { situpFrames } from "./helpers/gen.js";

const WEB = path.resolve(import.meta.dirname, "../ios/iphone-pwa");
const page = fs.readFileSync(path.join(WEB, "index.html"), "utf8");

describe("sit-up screen wiring", () => {
  it("uses the one counter for the live count: no second counter is left in the page", () => {
    expect(page).toMatch(/newSitUpCount, stepSitUpCount, scoreSitUps/);
    expect(page).not.toMatch(/newLiveSit|liveSitStep/);
  });
  it("starts the 'ready' and 'go' cues from the Start tap, and counts only from the frame at 'go'", () => {
    expect(page).toMatch(/startSitUpCues\(\)/);
    expect(page).toMatch(/READY_AT_MS/);
    expect(page).toMatch(/GO_AT_MS/);
    expect(page).toMatch(/goPending[\s\S]{0,200}newSitUpCount\(\{ windowSec: sitUi\.windowSec, goMs: tFrame \}\)/);
  });
  it("sounds 'stop' and finishes the recording when the counter reports that time is up", () => {
    expect(page).toMatch(/ev\.type === "time_up"[\s\S]{0,200}playCue\("stop"[\s\S]{0,200}finishRecording\(\)/);
  });
  it("scores the recording from the same 'go' time, and scores nothing when 'go' was never reached", () => {
    expect(page).toMatch(/goMs: sitUi \? \(sitUi\.goMs \?\? Infinity\) : null/);
  });
  it("no longer treats knees over 90 degrees as a foul on the screen", () => {
    expect(page).not.toMatch(/KNEES STRAIGHT|kneeBentOk/);
  });
  it("the Start button names the sit-up start in both languages", () => {
    expect(page).toMatch(/Start sit-ups \(ready… go\)/);
    expect(page).toMatch(/सिट-अप शुरू करें/);
  });
});

describe("the final score receives the 'go' time through computeAttemptResult", () => {
  let L;
  beforeAll(async () => { L = loadLegacy({ ...(await moduleGlobals()), t: tEn, state: { lang: "en", athletes: [], results: {}, calib: {} } }); });
  const TEST = { key: "sit_ups", number: 9, attempts: 1, unit: "reps", mode: "AI" }, ATH = { id: 1, age: 16, gender: "M" };
  it("counts from 'go': reps before it are not counted", () => {
    const wOf = t => (t < 10 ? 0.5 - 0.5 * Math.cos(Math.PI * t) : 0);
    const r = L.computeAttemptResult(TEST, ATH, situpFrames({ seconds: 30, wOf }), 30, null, { goMs: 10000 });
    expect(r.valid).toBe(false);
  });
  it("with 'go' never reached nothing counts, and it is a free retake, not a foul", () => {
    const r = L.computeAttemptResult(TEST, ATH, situpFrames({ seconds: 20 }), 30, null, { goMs: Infinity });
    expect([r.valid, r.method, r.rejectKind]).toEqual([false, "No usable frames after 'go'", "nothing"]);
  });
  it("without a 'go' time the first usable frame starts the window (old recordings)", () => {
    expect(L.computeAttemptResult(TEST, ATH, situpFrames({ seconds: 50 }), 30, null).value).toBe(22);
  });
});

describe("pilot file buttons", () => {
  it("the roster screen has both export buttons and both actions are wired in the page", () => {
    expect(page).toMatch(/data-act="csvresults"/); expect(page).toMatch(/data-act="csvreference"/);
    expect(page).toMatch(/csvresults: \(\) =>/); expect(page).toMatch(/csvreference: \(\) =>/);
  });
  it("the export reads only the athlete's id, age and gender: no name, school or ID number is passed to it", () => {
    const src = fs.readFileSync(path.join(WEB, "src/export/pilotCsv.js"), "utf8");
    expect(src).not.toMatch(/\.name\b|\.school\b|idNo|\.consent\b/);
  });
});
