// The vertical jump screen is wired to its guide, the full-screen camera, the reading of the clip and the result.
// The page code is read as text (tests/README.md, wiring).
import { appText, notImported } from "../helpers/source.js";
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

const page = appText();
const sw = fs.readFileSync(path.resolve(import.meta.dirname, "../../web/sw.js"), "utf8");

describe("the vertical jump flow on the capture page", () => {
  it("imports the guide, the checklist and the overlay text, and caches them for offline use", () => {
    for (const m of [
      "src/tests/vertical-jump/guide.js",
      "src/tests/vertical-jump/checklist.js",
      "src/tests/vertical-jump/overlay.js",
    ]) {
      expect(sw).toContain(m);
    }
    expect(notImported(["jumpChecklist", "overlayText", "checksHtml"])).toEqual([]);
    expect(page).toMatch(/stepJumpRun\(/);
  });
  it("runs the guide on the first person's raw points for this test only, while recording", () => {
    expect(page).toMatch(/if \(test\.key === "vertical_jump"\) return jgTick\(person, W, H, tFrame\);/);
    expect(page).toMatch(/guideStep\(people\[0\] \|\| null, at\);/);
    expect(page).toMatch(/if \(!ov \|\| !isRecording\) return;/);
  });
  it("goes full screen when the recording starts and back when it ends or is cancelled", () => {
    expect(page).toMatch(/isRecording = true;\s*startGuide\(\);/);
    expect(page).toMatch(/function startGuide[^{]*\{\s*if \(test\.key === "vertical_jump"\) jgStart\(\);/);
    expect(page).toMatch(/closeTake\(\);[\s\S]{0,300}?jgEnd\(\);/);
    expect(page).toMatch(/cancelRecording\(\); jgEnd\(\);/);
    expect(page).toMatch(/function cancelRecording[\s\S]{0,400}?discardRecording\(\);/);
    expect(page).toContain(".cam-wrap.fs,.cam-wrap.rd{position:fixed;inset:0");
  });
  it("takes its size from the athlete's measured height: no sheet is looked for, an old one is dropped, and the athlete stands straight first", () => {
    expect(page).not.toMatch(/jgAckNoScale|jumpSheetState/);
    expect(page).toMatch(/liveRef = test\.key === "height"/);
    expect(page).toMatch(/delete state\.calib\.vertical_jump; persist\(\);/);
    expect(page).toMatch(/standFirst: true/);
    expect(page).toMatch(
      /scale: null, stands, fPx: jgLens, refHeightCm: heightNow\.cm, heightMeasured: heightNow\.fromTest1/,
    );
  });
  it("keeps the phone's work for the recording: the model looks only now and then while recording, and every frame is read afterwards", () => {
    expect(page).toMatch(/if \(test\.key === "vertical_jump" && isRecording && !lookDue\(run, now\)\) return;/);
    expect(page).toMatch(/await readJumpClip\(blob, \{ pose: pl, window: win/);
    for (const m of [
      "src/camera/mp4Frames.js",
      "src/camera/readPictures.js",
      "src/tests/shared/standingSize.js",
      "src/tests/vertical-jump/airTime.js",
      "src/tests/vertical-jump/pictures.js",
    ])
      expect(sw).toContain(m);
  });
  it("shows both lines live and keeps the picture of the highest point with them", () => {
    expect(page).toMatch(/drawJumpLines\(ctx, frameW, frameH, jgLines\(\), state\.lang\)/);
    expect(page).toMatch(/rec\.sum\.jump \? jumpSumLines/);
    expect(page).toMatch(
      /if \(test\.key === "vertical_jump"\) return jgShot; return isBroad \|\| isBall \|\| test\.key === "sit_ups" \? bjShot : null;/,
    );
    expect(page).toMatch(/const shot = rereadPicture\(\);[\s\S]{0,300}await keep\(attempt, shot\.blob, shot\.sum\)/);
    expect(page).toMatch(/VDB\.put\(recKey \+ ":lines", \{ blob, mime: "image\/jpeg"/);
  });
  it("stops by itself after the landing and keeps the rule-by-rule checks for the result sheet, which opens at once", () => {
    expect(page).toMatch(
      /r\.phase === "done" && captureElapsed >= test\.minSec\) setTimeout\(\(\) => finishRecording\(\), 0\)/,
    );
    expect(page).toMatch(
      /jgKeepChecks\(attempt, key, ap\.history\.length\);\s*showCounted\(notSaved, shortClip, test\.key\);/,
    );
    expect(page).toMatch(/VW\.checks\.key === cellKey\(a\.id, te\.key\) && VW\.checks\.n === hist\.length/); // only on the sheet of the attempt they belong to
  });
  it("reads the saved clip after the recording and lets that result replace the live one, keeping the live one when the read fails", () => {
    expect(page).toMatch(/read: async \(video\) => analyseVerticalJump\(await video\)/);
    expect(page).toMatch(/return \{ scored: read\.scored, analysisNote: read\.note \};/);
    expect(page).toMatch(/log: \["warn", "CLIP_ANALYSIS_FAILED"\]/);
    expect(page).toMatch(/logEvent\(reader\.log\[0\], reader\.log\[1\], \{ message: errText\(e\) \}\)/);
    expect(page).toMatch(/if \(!analysing\) look\(meta\);[^;]*schedule\(\);/);
    expect(page).toMatch(/if \(o\.analysisNote\) meta\.analysis = o\.analysisNote;/);
    expect(sw).toContain("src/tests/vertical-jump/analysis.js");
    expect(sw).toContain("src/camera/clipReader.js");
  });
  it("starts nothing by itself: Start capture on the setup page opens the full-screen camera, and only the round button there records", () => {
    expect(page).not.toMatch(/id="jgReady"/);
    expect(page).toMatch(/id="btnStartCapture"/);
    expect(page).toMatch(
      /startCapBtn\.onclick = \(\) => \{\s*if \(!readyOk\(\)\)[\s\S]{0,300}?window\.scrollTo\(0, 0\); wrapEl\.classList\.add\("rd"\)/,
    );
    expect(page).toMatch(/jrGoBtn\.onclick = \(\) => \{ if \(btnRec\.disabled\)[^\n]*btnRec\.click\(\); \}/);
    expect(page).toMatch(/\.gcam #btnRecToggle\{display:none\}/);
    expect(page).toMatch(/\.vj \.cam-hud-top,\.vj \.cam-hud-bottom/);
  });
  it("keeps the vertical jump's scale when the picture shifts, so a phone held in the hand still has a scale", () => {
    expect(page).toMatch(/const scaleMovedCounts = \(\/\*\* @type \{string\} \*\/ key\) => key !== "vertical_jump";/);
    expect(page.match(/scaleMovedCounts\(/g)?.length).toBeGreaterThanOrEqual(1);
    expect(page).toMatch(/pictureShifted: false/);
  });
  it("when the time runs out before the jump, nothing is analysed or counted: it is told as failed and the camera opens again", () => {
    expect(page).toMatch(/return limit === "at_max";/);
    expect(page).toMatch(/return limitReached\(\);/);
    expect(page).toMatch(/if \(recordingSecond\(\)\) finishRecording\(\);/);
    expect(page).toMatch(
      /const noJumpSeen = cap => test\.key === "vertical_jump" && durationState\(test\.key, captureElapsed\) === "at_max" && jgLastPhase !== "landed" && jgLastPhase !== "done";/,
    );
    expect(page).toMatch(/if \(noJumpSeen\(\)\) return failNoJump\(jgLastPhase\)/);
    expect(page).toMatch(
      /function failNoJump[\s\S]*?discardRecording\(\); jgEnd\(\); stopCamera\(\)[\s\S]*?btnStartCapture"\)\?\.click\(\)/,
    );
  });
  it("side-on, the far side of the body is hidden: the screen does not show the red full-body gate when the near side is seen, but the frame is still recorded as it was read", () => {
    expect(page).toMatch(
      /test\.key === "vertical_jump" && ev\.gate === "GATE_FULL_BODY" && jumpSample\(lm, W, H\)\.present\) return \{ \.\.\.ev, postureOk: true/,
    );
    expect(page).toMatch(/showEval\(view\)/);
    expect(page).toMatch(/if \(isRecording\) recordFrame\(ev, people\[0\] \|\| null, at\)/);
    expect(page).toMatch(/const rec = \{ \.\.\.ev, t: at\.tFrame/);
  });
  it("the frame rate that caps a vertical jump is the one of the clip it was read from, and the report says why a result is amber", () => {
    expect(page).toMatch(
      /if \(isBall\) return \(note && note\.winFps\) \|\| null; const fromClip = test\.key === "vertical_jump" \|\| test\.key === "sit_ups"; return fromClip && note && note\.ok && note\.winFps \? note\.winFps : effectiveFps\(recordedFrames\);/,
    );
    expect(page).toMatch(
      /const whysOf = x => \{ const w = \(x\.reasons \|\| \[\]\)\.map\(q => noDash\(renderReason\(q/,
    );
    expect(page).toMatch(/other \? \(lr\.attempt\.reasons \|\| \[\]\)\.length \? whysOf\(lr\.attempt\)/); // the sheet itself says it (src/ui/parts/resultSheet.js), also when another attempt counts
  });
  it("the guide overlay's state classes cannot collide with the page's global classes (a bare .wait is a 22 px dashed circle that once shrank the whole overlay to it)", () => {
    expect(page).toMatch(/ov\.className = `jg t-\$\{o\.tone\} p-\$\{r\.phase\}`/);
    expect(page).toMatch(/\.jg\.t-fix \.jgsub\{/);
    expect(page).toMatch(/\.jg\.p-hold \.jgbar\{display:block\}/);
    expect(page).toMatch(/\.jg\.p-jump \.jgtimer\{/);
    expect(page).not.toMatch(/\.jg\.(fix|hold|jump) /);
    expect(page).toMatch(/\.wait\{width:22px;height:22px/); // the global rule that made the clash: it still exists, so the overlay must never carry a bare "wait"
  });
  it("in the attempts list each attempt opens to show its own rating, its reasons and how it was measured", () => {
    expect(page).toMatch(/function attDetailHtml\(x\)/);
    expect(page).toMatch(/<details class="attd"><summary class="att">/);
    expect(page).toMatch(/\$\{attDetailHtml\(x\)\}<\/details>/);
    expect(page).toMatch(/const det = \{ conf: x\.confidence \|\| "", whys: \(x\.reasons \|\| \[\]\)\.map/);
  });
  it("each attempt of the list opens its own result page, where Retake is, and Back returns to the list", () => {
    expect(page).toMatch(/attempt: el => nav\("saved", \{ attempt: Number\(el\.dataset\.n\) \}\)/);
    expect(page).toMatch(/lastRecorded\(te\.key, hist, nPerm, VW\.attempt\)/);
    expect(page).toMatch(/retakeNo: lr && lr\.status === "counted" && !savedView\.latest \? lr\.no : null/);
    expect(page).toMatch(/stepTrail\(trail, state\.route, parentOf, !!VW\.attempt\)/);
  });
  it("broad jump: the same clean screen and guided steps as the vertical jump, with no red banner on the picture", () => {
    expect(notImported(["broadSample", "newBroadGuide", "stepBroad", "broadOverlayText", "BROAD_PHASES"])).toEqual([]);
    expect(page).toMatch(/\.bj \.cam-hud-top,\.bj \.cam-hud-bottom,\.bj \.hud-live-metric/);
    expect(page).toMatch(/function bgTick\(lm, W, H, now\)/);
    expect(page).toMatch(/bgClock = tFrame - now; if \(isBroad\) bgTick\(person, W, H, tFrame\);/);
    expect(page).toMatch(
      /else if \(isBroad\) bgStart\(\); else if \(isBall\) tgStart\(\); else if \(isReach\) rrStart\(\); else ovStart\(\);/,
    );
    expect(page).toMatch(
      /if \(test\.key === "broad_jump" \|\| test\.key === "medicine_ball_throw"\) \{ ctx\.restore\(\); return; \}/,
    );
    expect(page).not.toContain('"TOE LINE"');
    expect(sw).toContain("src/tests/broad-jump/guide.js");
  });
});
