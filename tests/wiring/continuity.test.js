// The continuity check on the capture screen: page wiring (the rules themselves are in
// tests/data/integrity/continuity.test.js).
// The page gathers the evidence while it records and keeps the verdict with the attempt. A break the phone itself
// reported caps a green result at amber (owner decision 9 Dec).
import { codeOf, statementsOf } from "../helpers/legacy.js";
import { appText, notImported } from "../helpers/source.js";
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { EVENT_TYPES } from "@src/integrity/continuity.js";

const page = appText();
/**
 * The text of one function of the page, from its declaration to the next declaration at the same indent.
 * @param {string} name
 */
const fn = name => codeOf(name);

describe("continuity of the take on the capture screen", () => {
  it("imports the module, and the service worker ships it", () => {
    expect(notImported(["newTake", "checkContinuity", "takeSummary", "firstReportedBreak", "applyTakeBreak"])).toEqual(
      [],
    );
    const sw = fs.readFileSync(path.resolve(import.meta.dirname, "../../web/sw.js"), "utf8");
    expect(sw).toContain('"src/integrity/continuity.js"');
    expect(sw).toContain('"src/integrity/cameraSource.js"');
  });
  it("starts the evidence with the recording, on the clock the recording length is measured on", () => {
    expect(page).toMatch(/recStartedAt = performance\.now\(\);\s*take = newTake\(recStartedAt\);/);
  });
  it("watches only once the recorder has started, so the recorder's own events can be heard", () => {
    const start = page.indexOf("if (!startRecorder())"),
      watch = page.indexOf("watchTake();", start);
    expect(start).toBeGreaterThan(0);
    expect(watch).toBeGreaterThan(start);
    expect(watch - start).toBeLessThan(600);
  });
  it("notes every frame the analysis loop sees while recording, with the loop's own time", () => {
    // only the set-up sheet being moved may skip a frame before that, and never while recording
    expect(fn("onFrame")).toMatch(/if \(!analysing\) look\(meta\);/);
    expect(fn("look")).toMatch(
      /const now = performance\.now\(\);\s*if \(!isRecording && sheetMoving\(\)\) \{ lastFrameTime = now;[^\n]*? return; \}\s*loopT0 = now;\s*if \(isRecording && take\) take\.frame\(now\);/,
    );
  });
  it("listens to the page, the camera track and the recorder, and notes only event types the module reads", () => {
    const w = fn("watchTake");
    expect(w).toMatch(
      /document\.addEventListener\("visibilitychange", \(\) => note\(document\.hidden \? "hidden" : "visible"\)\(\), o\)/,
    );
    for (const [ev, type] of [
      ["mute", "track_muted"],
      ["unmute", "track_unmuted"],
      ["ended", "track_ended"],
    ])
      expect(w, ev).toContain(`track.addEventListener("${ev}", note("${type}"), o)`);
    for (const [ev, type] of [
      ["pause", "recorder_paused"],
      ["resume", "recorder_resumed"],
      ["error", "recorder_error"],
    ])
      expect(w, ev).toContain(`recorder.addEventListener("${ev}", note("${type}"), o)`);
    const noted = [...w.matchAll(/note\("([a-z_]+)"\)/g)].map(m => m[1]).concat(["hidden", "visible"]);
    expect([...new Set(noted)].sort()).toEqual([...EVENT_TYPES].sort());
  });
  it("notes nothing once the recording is over, and removes its listeners through one handle", () => {
    const w = fn("watchTake");
    expect(w).toMatch(
      /note = type => \(\) => \{ if \(isRecording && take\) take\.note\(type, performance\.now\(\)\); \}/,
    );
    expect(w).toMatch(
      /unwatchTake\(\);\s*try \{\s*takeWatch = new AbortController\(\);\s*const o = \{ signal: takeWatch\.signal \}/,
    );
    expect(fn("unwatchTake")).toMatch(/if \(takeWatch\) \{ takeWatch\.abort\(\); takeWatch = null; \}/);
  });
  it("closes the evidence the moment the recording stops, before the scoring takes its time", () => {
    const f = codeOf("finishRecording") + codeOf("scoreAndSave");
    const closed = f.indexOf("const takeEvidence = closeTake();"),
      scored = f.indexOf("await readRecording(");
    expect(closed).toBeGreaterThan(0);
    expect(closed).toBeLessThan(scored);
    expect(f.slice(0, closed)).toMatch(/isRecording = false;\s*$/); // nothing between the recording ending and the evidence closing
    expect(fn("closeTake")).toMatch(
      /const tk = take; take = null; unwatchTake\(\);\s*try \{ return tk \? tk\.end\(performance\.now\(\)\) : null; \}/,
    );
  });
  it("judges it once the video is stored, with the duration the stored file reports, and before the declaration is signed", () => {
    const f = codeOf("finishRecording") + codeOf("scoreAndSave");
    const stored = f.indexOf("const videoMeta = await storeVideo("),
      judged = f.indexOf(
        "const takeCheck = judgeTake(takeEvidence, takeEvidence ? await blobDurationMs(await wholeVideo) : null);",
      ),
      signed = f.indexOf("await signAttempt(");
    expect(stored).toBeGreaterThan(0);
    expect(judged).toBeGreaterThan(stored);
    expect(signed).toBeGreaterThan(judged);
    expect(fn("judgeTake")).toMatch(
      /try \{ return evidence \? checkContinuity\(\{ \.\.\.evidence, fileDurationMs \}\) : null; \}/,
    );
  });
  it("reads the file's duration without ever holding up or failing the result: a time limit, null when there is none, the object URL released", () => {
    const d = fn("blobDurationMs");
    expect(d).toMatch(/function blobDurationMs\(blob, limitMs = 1500\)/);
    expect(d).toMatch(/const timer = setTimeout\(\(\) => finish\(null\), limitMs\);/);
    expect(d).toMatch(
      /v\.onloadedmetadata = \(\) => finish\(Number\.isFinite\(v\.duration\) && v\.duration > 0 \? v\.duration \* 1000 : null\);/,
    ); // a WebM from the recorder reports Infinity
    expect(d).toMatch(/v\.onerror = \(\) => finish\(null\);/);
    expect(d).toMatch(
      /if \(done\) return; done = true; clearTimeout\(timer\); if \(url\) URL\.revokeObjectURL\(url\); resolve\(ms\);/,
    );
    expect(d).toMatch(
      /catch \(e\) \{ logOnce\("warn", "TAKE_DURATION_UNREADABLE", \{ message: errText\(e\) \}\); finish\(null\); \}/,
    );
    expect(d).not.toMatch(/reject/);
    expect(page).toMatch(/media-src 'self' blob:/); // the page's own policy lets it open a stored video
  });
  it("can never cost an attempt: a failure while watching or judging is logged and the recording goes on without a verdict", () => {
    expect(fn("watchTake")).toMatch(
      /\} catch \(e\) \{ logEvent\("warn", "TAKE_WATCH_FAILED", \{ message: errText\(e\) \}\); \}/,
    );
    expect(fn("closeTake")).toMatch(
      /catch \(e\) \{ logEvent\("warn", "TAKE_CHECK_FAILED", \{ message: errText\(e\) \}\); return null; \}/,
    );
    expect(fn("judgeTake")).toMatch(
      /catch \(e\) \{ logEvent\("warn", "TAKE_CHECK_FAILED", \{ message: errText\(e\) \}\); return null; \}/,
    );
    expect(page).toMatch(
      /if \(takeCheck && out\) out\.meta = \{ \.\.\.\(out\.meta \|\| \{\}\), take: takeSummary\(takeCheck\) \};/,
    ); // no verdict, nothing stored: never a made-up one
  });
  it("keeps the verdict with the attempt and logs a broken take, without personal data", () => {
    expect(page).toMatch(
      /if \(!takeCheck \|\| takeCheck\.continuous !== false\) return; logEvent\("warn", "TAKE_NOT_CONTINUOUS", \{ testKey: test\.key, codes: takeCheck\.findings\.map\(f => f\.code\), maxFrameGapMs: takeCheck\.stats\.maxFrameGapMs, fileMissingMs: takeCheck\.stats\.missingMs \}\);/,
    );
  });
  it("caps a green result at amber for a reported break, through applyTakeBreak and nothing else", () => {
    expect(page).toMatch(/if \(takeCheck && out\) out = applyTakeBreak\(out, takeCheck\);/);
    expect(page).toMatch(/attemptOut = finalResult\(attemptOut, takeCheck\);/);
    const others = ["scoreAndSave", "finalResult", "logTakeBreak", "countAndShow"]
      .flatMap(statementsOf)
      .filter((/** @type {string} */ l) => /\btakeCheck\b/.test(l) && !/applyTakeBreak/.test(l));
    expect(others).toHaveLength(8); // made, stored, logged (2), told, and handed on to the three functions that do it
    for (const line of others)
      expect(line, line.trim().slice(0, 80)).not.toMatch(/confidence|\.valid|reasons|withReasons|rejected\(|rsn\(/);
  });
  it("a cancelled recording, and one the phone could not even note, leave no listener and no evidence behind", () => {
    expect(page).toMatch(
      /isRecording = false; finishedOnce = true;\s*unwatchTake\(\); take = null;\s*discardRecording\(\);/,
    );
    expect(page).toMatch(
      /finishedOnce = true; isRecording = false; unwatchTake\(\); take = null;\s*const rec = recorder; recorder = null;/,
    );
  });
  it("tells the assessor once, after the attempt is saved, only about a break the phone itself reported, and in both languages", () => {
    const f = codeOf("finishRecording") + codeOf("countAndShow");
    expect(f).toMatch(
      /showCounted\(notSaved, shortClip, test\.key\);\s*if \(notSaved\) return;\s*tellTakeBreak\(firstReportedBreak\(takeCheck\)\);/,
    ); // after the saved screen is up, and not when the result could not be saved
    const tell = codeOf("tellTakeBreak");
    expect(tell).toContain('if (takeBreak) toast(t(renderReason(takeBreak, "en"), renderReason(takeBreak, "hi")));'); // the reason is a whole sentence and says amber
    expect(tell).not.toMatch(/nav\(|state\.results|confidence/); // a message only
  });
  it("leaves the reviewed way the saved screen is chosen as it was (tests/data/storage/stateSave.test.js, M-R5-1)", () => {
    expect(page).toMatch(/function showCounted\(notSaved, shortClip, testKey\) \{/);
    expect(page).toContain("showCounted(notSaved, shortClip, test.key);");
  });
});
