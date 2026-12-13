// The vertical jump screen is wired to the guided steps, the full-screen camera, the scale warning and the report (the logic itself is tested in tests/core/jumpGuide.test.js,
// jumpChecklist.test.js and tests/ui_jumpOverlay.test.js). The page is read as text, like the other page tests.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

const page = fs.readFileSync(path.resolve(import.meta.dirname, "../ios/iphone-pwa/index.html"), "utf8");
const sw = fs.readFileSync(path.resolve(import.meta.dirname, "../ios/iphone-pwa/sw.js"), "utf8");

describe("the vertical jump flow on the capture page", () => {
  it("imports the guide, the checklist and the overlay text, and caches them for offline use", () => {
    for (const m of ["src/core/jumpGuide.js", "src/core/jumpChecklist.js", "src/ui/jumpOverlay.js"]) { expect(page).toContain(`./${m}`); expect(sw).toContain(m); }
  });
  it("runs the guide on the first person's raw points for this test only, while recording", () => {
    expect(page).toMatch(/if \(test\.key === "vertical_jump"\) jgTick\(people\[0\] \|\| null, W, H, tFrame\);/);
    expect(page).toMatch(/if \(!ov \|\| !isRecording\) return;/);
  });
  it("goes full screen when the recording starts and back when it ends or is cancelled", () => {
    expect(page).toMatch(/isRecording = true;\s*if \(test\.key === "vertical_jump"\) jgStart\(\);/);
    expect(page).toMatch(/closeTake\(\);[^\n]*\n\s*jgEnd\(\);/);
    expect(page).toMatch(/discardRecording\(\); jgEnd\(\);/);
    expect(page).toContain(".cam-wrap.fs{position:fixed;inset:0");
  });
  it("warns before recording without a scale, and goes on only when Start is pressed again", () => {
    expect(page).toMatch(/test\.key === "vertical_jump" && !jgScaleOk\(\) && !jgAckNoScale/);
  });
  it("stops by itself after the landing and shows the rule-by-rule report before the saved screen", () => {
    expect(page).toMatch(/r\.phase === "done" && captureElapsed >= test\.minSec\) setTimeout\(finishRecording, 0\)/);
    expect(page).toMatch(/jgShowReport\(attemptOut[^\n]*\n\s*showCounted\(notSaved, shortClip, test\.key\);/);
  });
  it("reads the saved clip after the recording and lets that result replace the live one, keeping the live one when the read fails", () => {
    expect(page).toMatch(/const A = await analyseVerticalJump\(await wholeVideo\); scored = A\.scored; analysisNote = A\.note;/);
    expect(page).toMatch(/logEvent\("warn", "CLIP_ANALYSIS_FAILED"/);
    expect(page).toMatch(/if \(analysing\) \{ schedule\(\); return; \}/);
    expect(page).toMatch(/if \(analysisNote\) attemptOut\.meta\.analysis = analysisNote;/);
    expect(sw).toContain("src/core/jumpAnalysis.js"); expect(sw).toContain("src/ui/clipReader.js");
  });
  it("starts nothing by itself: a ready panel with a big round button is the only way in, and it takes the assessor to the declaration when that is not ticked", () => {
    expect(page).toMatch(/id="jgReady"/);
    expect(page).toMatch(/\.cam-wrap\.fs \.jgready\{display:none\}/);
    expect(page).toMatch(/jgGoBtn\.onclick = \(\) => \{[^]*?if \(!btnRec\.disabled\) return btnRec\.click\(\);[^]*?scrollIntoView/);
  });
});
