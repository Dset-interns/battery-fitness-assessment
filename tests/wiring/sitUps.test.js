// The sit-up screen is driven by the page, which cannot be unit-tested as a whole. These checks pin the wiring that
// the measurement
// rules depend on; the behaviour itself is checked in a browser (docs/test-evidence/SITUPS-001.md) and in
// tests/fitness/sit-ups/situpCounter.test.js.
import { showSitupsLive } from "@src/tests/sit-ups/liveWords.js";
import { appText, notImported } from "../helpers/source.js";
import { renderAudit } from "@src/scoring/reasons.js";
import { describe, it, expect, beforeAll } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { loadLegacy, tEn, moduleGlobals } from "../helpers/legacy.js";
import { situpFrames, motionFrames, shuttleAt } from "../helpers/gen.js";

const WEB = path.resolve(import.meta.dirname, "../../web");
const page = appText();

describe("sit-up screen wiring", () => {
  it("uses the one counter for the live count: no second counter is left in the page", () => {
    expect(notImported(["newSitUpCount", "stepSitUpCount", "scoreSitUps"])).toEqual([]);
    expect(page).not.toMatch(/newLiveSit|liveSitStep/);
  });
  it("gives 'ready' and 'go' from the guide, to an athlete who lies ready, and counts only from the frame at 'go'", () => {
    expect(page).toMatch(/startSitUpCues\(\)/);
    expect(page).toMatch(/if \(sitUi\.goMs === null\) sitGuideTick\(/);
    expect(page).not.toMatch(/GO_AT_MS/); // no fixed time any more: tests/fitness/sit-ups/situpGuide.test.js
    expect(page).toMatch(
      /goPending[\s\S]{0,200}newSitUpCount\(\{ windowSec: sitUi\.windowSec, goMs: tFrame, thresholds/,
    );
  });
  it("sounds 'stop' and finishes the recording when the counter reports that time is up", () => {
    expect(page).toMatch(/ev\.type === "time_up"[\s\S]{0,200}playCue\("stop"[\s\S]{0,200}finishRecording\(\)/);
  });
  it("scores the recording from the same 'go' time, and scores nothing when 'go' was never reached", () => {
    expect(page).toMatch(/goMs: sitUi \? \(sitUi\.goMs \?\? Infinity\) : null/);
  });
  it("shows the live rep count as text beside the canvas, in a polite status region, written only when it changes (KI-008)", () => {
    expect(page).toMatch(/id="liveRepCount" role="status" aria-live="polite"/);
    expect(page).toMatch(/if \(sitUi\) showLiveReps\(sitUi\)/); // the words themselves: tests/fitness/sit-ups/situpsScreens.test.js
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
  /** @type {ReturnType<typeof loadLegacy>} */
  let L;
  beforeAll(async () => {
    L = loadLegacy({ ...(await moduleGlobals()), t: tEn, state: { lang: "en", athletes: [], results: {}, calib: {} } });
  });
  const TEST = { key: "sit_ups", number: 9, attempts: 1, unit: "reps", mode: "AI" },
    ATH = { id: 1, age: 16, gender: "M" };
  it("counts from 'go': reps before it are not counted", () => {
    const wOf = (/** @type {number} */ t) => (t < 10 ? 0.5 - 0.5 * Math.cos(Math.PI * t) : 0);
    const r = L.computeAttemptResult(TEST, ATH, situpFrames({ seconds: 30, wOf }), 30, null, { goMs: 10000 });
    expect(r.valid).toBe(false);
  });
  it("with 'go' never reached nothing counts, and it is a free retake, not a foul", () => {
    const r = L.computeAttemptResult(TEST, ATH, situpFrames({ seconds: 20 }), 30, null, { goMs: Infinity });
    expect([r.valid, r.method, r.reasons, r.rejectKind]).toEqual([
      false,
      null,
      [{ code: "SITUP_NO_FRAMES" }],
      "nothing",
    ]);
  });
  it("without a 'go' time the first usable frame starts the window (old recordings)", () => {
    expect(L.computeAttemptResult(TEST, ATH, situpFrames({ seconds: 50 }), 30, null).value).toBe(22);
  });
});

describe("pilot file buttons", () => {
  it("the roster screen has both export buttons and both actions are wired in the page", () => {
    expect(page).toMatch(/data-act="csvresults"/);
    expect(page).toMatch(/data-act="csvreference"/);
    expect(page).toMatch(/csvresults: \(\) =>/);
    expect(page).toMatch(/csvreference: \(\) =>/);
  });
  it("the export reads only the athlete's id, age and gender: no name, school or ID number is passed to it", () => {
    const src = fs.readFileSync(path.join(WEB, "src/report/pilotCsv.js"), "utf8");
    expect(src).not.toMatch(/\.name\b|\.school\b|idNo|\.consent\b/);
  });
});

describe("shuttle result", () => {
  /** @type {ReturnType<typeof loadLegacy>} */
  let L;
  beforeAll(async () => {
    L = loadLegacy({ ...(await moduleGlobals()), t: tEn, state: { lang: "en", athletes: [], results: {}, calib: {} } });
  });
  it("carries the four legs and the total to two decimals", () => {
    const frames = motionFrames({ seconds: 16, at: shuttleAt({ legs: [2.4, 2.9, 2.6, 3.1] }) }).map(f => ({
      ...f,
      postureOk: true,
    }));
    const r = L.computeAttemptResult(
      { key: "shuttle_run", number: 8, attempts: 1, unit: "s", mode: "AI" },
      { id: 1, age: 16, gender: "M" },
      frames,
      30,
      { trackLines: { startX: 0.1, finishX: 0.9 } },
    );
    expect(r.valid).toBe(true);
    expect(r.legs).toHaveLength(4);
    expect(r.legs.reduce((/** @type {number} */ a, /** @type {number} */ b) => a + b, 0)).toBeCloseTo(r.value, 1);
    expect(String(r.value)).toMatch(/^\d+(\.\d{1,2})?$/);
    expect(r.audit[0].code).toBe("AUDIT_TIMING_SHUTTLE");
    expect(renderAudit(r.audit[0], "en")).toMatch(
      /^Total \d+\.\d{2} s · legs \d+\.\d{2} \+ \d+\.\d{2} \+ \d+\.\d{2} \+ \d+\.\d{2} s/,
    );
  });
});

describe("capture limits (rulings C27, C37, C38)", () => {
  it("the page keeps no limits of its own: the per-test minima and maxima come from limits.js", () => {
    expect(page).toMatch(/Object\.assign\(b, l\)/);
    expect(page).not.toMatch(/minSec: [1-9]\d*, maxSec: [1-9]/); // only weight keeps 0 and 0: it has no camera recording
  });
  it("the timed tests do not stop on a finish before the minimum length, so the clip is not short by design", () => {
    expect(page).toMatch(/if \(!doneT \|\| captureElapsed < test\.minSec\) return false;/);
  });
  it("a countdown warns before the stop and the recording stops at the maximum", () => {
    expect(page).toMatch(/limit === "near_max"[\s\S]{0,300}secondsLeft/);
    expect(page).toMatch(/return limit === "at_max";/);
    expect(page).toMatch(/if \(recordingSecond\(\)\) finishRecording\(\);/);
  });
  it("a short clip is capped through the pure rule, and the clip length is stored with the attempt", () => {
    expect(page).toMatch(/applyShortClip\(scored, test\.key, clipSec\)/);
    expect(page).toMatch(/clipSec: tenth\(clipSec\)/);
  });
  it("the endurance run's hard stop is the 17 minutes of ruling C38, through the shared table", async () => {
    const { maxSeconds } = await import("@src/protocol/limits.js");
    expect(maxSeconds("endurance_run")).toBe(1020);
  });
});

describe("the count on the full-screen recording view", () => {
  it("sit-ups: the count is also shown in the full-screen recording view", () => {
    /** @type {Record<string, any>} */ const els = { jgStep: { textContent: "" }, liveRepCount: { textContent: "" } };
    showSitupsLive(/** @type {any} */ ({ getElementById: (/** @type {string} */ id) => els[id] || null }), {
      lang: "en",
      phase: "go",
      counting: true,
      done: false,
      reps: 2,
      fouls: 0,
      leftSec: 40,
      flash: null,
      flashAgeMs: 0,
    });
    expect([els.jgStep.textContent, els.liveRepCount.textContent]).toEqual(["REPS 2 · FOULS 0", "REPS 2 · FOULS 0"]);
    expect(page).toMatch(/id="jgStep"/);
  });
});

describe("the page applies the owner's reading", () => {
  it("scores with the measured height of this session as the only scale (measuredHeightCm), never the age table", () => {
    expect(page).toMatch(
      /measuredHeightCm\(state\.results\[cellKey\(athlete\.id, "height"\)\], state\.session\?\.startedAt\)/,
    );
    expect(page).not.toMatch(/scoreSitUps\([^)]*refH\.fromTest1/);
  });
  it("counts only rule fouls as fouls on the live bar and says why an incomplete rep was not counted", () => {
    expect(page).toMatch(/liveSit\.reps\.filter\(r => r\.fouls\.length\)\.length/);
    expect(page).toMatch(/notCountedText\(ev\.rep\)/);
  });
  it("lists an incomplete rep in the report's rep list", () => {
    expect(page).toMatch(/x\.code === "REP_INCOMPLETE"/);
  });
  it("gives the body outline of the athlete (not the partner's) to the posture gate", () => {
    expect(page).toMatch(/if \(sitUps && masks\.length > at\) masks\.unshift\(masks\.splice\(at, 1\)\[0\]\)/);
    expect(page).toMatch(/readAthlete\(people\[0\], maskReader\(masks\[0\]\), at\)/);
  });
});
