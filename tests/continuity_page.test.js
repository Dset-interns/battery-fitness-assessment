// The continuity check on the capture screen: page wiring (the rules themselves are in tests/integrity/continuity.test.js).
// The page gathers the evidence while it records and keeps the verdict with the attempt. It must not change a result.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { EVENT_TYPES } from "@src/integrity/continuity.js";

const page = fs.readFileSync(path.resolve(import.meta.dirname, "../ios/iphone-pwa/index.html"), "utf8");
/** The text of one function of the page, from its declaration to the next declaration at the same indent. @param {string} name */
const fn = name => { const start = page.indexOf(`function ${name}(`); expect(start, name).toBeGreaterThan(0); const next = page.indexOf("\n      function ", start + 10), nextAsync = page.indexOf("\n      async function ", start + 10); return page.slice(start, Math.min(...[next, nextAsync].filter(i => i > 0))); };

describe("continuity of the take on the capture screen", () => {
  it("imports the module, and the service worker ships it", () => {
    expect(page).toMatch(/import \{ newTake, checkContinuity, takeSummary \} from "\.\/src\/integrity\/continuity\.js";/);
    expect(fs.readFileSync(path.resolve(import.meta.dirname, "../ios/iphone-pwa/sw.js"), "utf8")).toContain('"src/integrity/continuity.js"');
  });
  it("starts the evidence with the recording, on the clock the recording length is measured on", () => {
    expect(page).toMatch(/recStartedAt = performance\.now\(\);\s*take = newTake\(recStartedAt\);/);
  });
  it("watches only once the recorder has started, so the recorder's own events can be heard", () => {
    const start = page.indexOf("if (!startRecorder())"), watch = page.indexOf("watchTake();", start);
    expect(start).toBeGreaterThan(0);
    expect(watch).toBeGreaterThan(start);
    expect(watch - start).toBeLessThan(600);
  });
  it("notes every frame the analysis loop sees while recording, with the loop's own time", () => {
    expect(fn("onFrame")).toMatch(/const now = performance\.now\(\);\s*if \(isRecording && take\) take\.frame\(now\);/);
  });
  it("listens to the page, the camera track and the recorder, and notes only event types the module reads", () => {
    const w = fn("watchTake");
    expect(w).toMatch(/document\.addEventListener\("visibilitychange", \(\) => note\(document\.hidden \? "hidden" : "visible"\)\(\), o\)/);
    for (const [ev, type] of [["mute", "track_muted"], ["unmute", "track_unmuted"], ["ended", "track_ended"]]) expect(w, ev).toContain(`track.addEventListener("${ev}", note("${type}"), o)`);
    for (const [ev, type] of [["pause", "recorder_paused"], ["resume", "recorder_resumed"], ["error", "recorder_error"]]) expect(w, ev).toContain(`recorder.addEventListener("${ev}", note("${type}"), o)`);
    const noted = [...w.matchAll(/note\("([a-z_]+)"\)/g)].map(m => m[1]).concat(["hidden", "visible"]);
    expect([...new Set(noted)].sort()).toEqual([...EVENT_TYPES].sort());
  });
  it("notes nothing once the recording is over, and removes its listeners through one handle", () => {
    const w = fn("watchTake");
    expect(w).toMatch(/note = type => \(\) => \{ if \(isRecording && take\) take\.note\(type, performance\.now\(\)\); \}/);
    expect(w).toMatch(/unwatchTake\(\);\s*try \{\s*takeWatch = new AbortController\(\);\s*const o = \{ signal: takeWatch\.signal \}/);
    expect(fn("unwatchTake")).toMatch(/if \(takeWatch\) \{ takeWatch\.abort\(\); takeWatch = null; \}/);
  });
  it("closes and judges the evidence the moment the recording stops, before the scoring takes its time", () => {
    const f = page.slice(page.indexOf("async function finishRecording()"));
    const closed = f.indexOf("const takeCheck = closeTake();"), scored = f.indexOf("computeAttemptResult(");
    expect(closed).toBeGreaterThan(0);
    expect(closed).toBeLessThan(scored);
    expect(f.slice(0, closed)).toMatch(/isRecording = false;\s*$/);      // nothing between the recording ending and the evidence closing
    expect(fn("closeTake")).toMatch(/const tk = take; take = null; unwatchTake\(\);\s*try \{ return tk \? checkContinuity\(tk\.end\(performance\.now\(\)\)\) : null; \}/);
  });
  it("can never cost an attempt: a failure while watching or judging is logged and the recording goes on without a verdict", () => {
    expect(fn("watchTake")).toMatch(/\} catch \(e\) \{ logEvent\("warn", "TAKE_WATCH_FAILED", \{ message: errText\(e\) \}\); \}/);
    expect(fn("closeTake")).toMatch(/catch \(e\) \{ logEvent\("warn", "TAKE_CHECK_FAILED", \{ message: errText\(e\) \}\); return null; \}/);
    expect(page).toMatch(/if \(takeCheck\) attemptOut\.meta\.take = takeSummary\(takeCheck\);/);      // no verdict, nothing stored: never a made-up one
  });
  it("keeps the verdict with the attempt and logs a broken take, without personal data", () => {
    expect(page).toMatch(/if \(takeCheck\) attemptOut\.meta\.take = takeSummary\(takeCheck\);/);
    expect(page).toMatch(/if \(takeCheck && takeCheck\.continuous === false\) logEvent\("warn", "TAKE_NOT_CONTINUOUS", \{ testKey: test\.key, codes: takeCheck\.findings\.map\(f => f\.code\), maxFrameGapMs: takeCheck\.stats\.maxFrameGapMs \}\);/);
  });
  it("does not change the result: the verdict is used for nothing but the stored summary and the log", () => {
    const uses = [...page.matchAll(/takeCheck\b[^\n]*/g)].map(m => m[0]);
    expect(uses).toHaveLength(3);      // made, stored, logged
    for (const line of [...page.matchAll(/[^\n]*\btakeCheck\b[^\n]*/g)].map(m => m[0])) expect(line, line.trim().slice(0, 80)).not.toMatch(/confidence|\.valid|reasons|withReasons|rejected\(|rsn\(/);
  });
  it("a cancelled recording, and one the phone could not even note, leave no listener and no evidence behind", () => {
    expect(page).toMatch(/isRecording = false; finishedOnce = true;\s*unwatchTake\(\); take = null;\s*discardRecording\(\);/);
    expect(page).toMatch(/finishedOnce = true; isRecording = false; unwatchTake\(\); take = null;\s*const rec = recorder; recorder = null;/);
  });
});
