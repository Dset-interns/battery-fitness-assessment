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
    expect(page).toContain(".cam-wrap.fs,.cam-wrap.rd{position:fixed;inset:0");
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
  it("starts nothing by itself: Start capture on the setup page opens the full-screen camera, and only the round button there records", () => {
    expect(page).not.toMatch(/id="jgReady"/);
    expect(page).toMatch(/id="btnStartCapture"/);
    expect(page).toMatch(/startCapBtn\.onclick = \(\) => \{\s*if \(!readyOk\(\)\)[^\n]*\n\s*window\.scrollTo\(0, 0\); wrapEl\.classList\.add\("rd"\)/);
    expect(page).toMatch(/jrGoBtn\.onclick = \(\) => \{ if \(btnRec\.disabled\)[^\n]*btnRec\.click\(\); \}/);
    expect(page).toMatch(/\.gcam #btnRecToggle\{display:none\}/);
    expect(page).toMatch(/\.vj \.cam-hud-top,\.vj \.cam-hud-bottom/);
  });
  it("sets the scale with two draggable handles, a magnifier and presets instead of tapping points into a panel", () => {
    expect(page).toMatch(/function openScalePicker\(checkMode = false\)/);
    expect(page).toMatch(/document\.getElementById\("btnCalTap"\)\.onclick = \(\) => openScalePicker\(\);/);
    expect(page).toMatch(/saveCalib\("tape", L, r\.px\)/);
    expect(page).not.toMatch(/renderTapPanel/);
    expect(sw).toContain("src/core/scalePick.js");
  });
  it("asks the network first for the page and the app's own modules, so a changed module is never hidden by an old cached copy", () => {
    expect(sw).toMatch(/const shell = req\.mode === "navigate"[^\n]*\/src\\\/\.\+\\\.js\$\/\.test\(url\.pathname\)/);
    expect(sw).toMatch(/const CACHE = "bfa-shell-v59"/);
  });
  it("keeps the vertical jump's scale when the picture shifts, so a phone held in the hand still has a scale", () => {
    expect(page).toMatch(/const scaleMovedCounts = \(\/\*\* @type \{string\} \*\/ key\) => key !== "vertical_jump";/);
    expect(page.match(/scaleMovedCounts\(/g)?.length).toBeGreaterThanOrEqual(2);
    expect(page).toMatch(/pictureShifted: !!calibMoved\[test\.key\]/);
  });
  it("keeps the report within the screen: rows wrap, nothing scrolls sideways", () => {
    expect(page).toMatch(/\.jgt\{flex:1;min-width:0;overflow-wrap:anywhere\}/);
    expect(page).toMatch(/\.jgrp\{[^}]*overflow-y:auto;overflow-x:hidden/);
    expect(page).toMatch(/analysis: att && att\.meta \? att\.meta\.analysis : null/);
  });
  it("the scale picker can find the A4 sheet by itself, from three pictures that agree, and still waits for Save", () => {
    expect(page).toMatch(/id="spFind"/);
    expect(page).toMatch(/import \{ agree \} from "\.\/src\/core\/a4Detect\.js"/); expect(page).toMatch(/import \{ findA4, findA4In, sheetPlane \} from "\.\/src\/core\/a4Find\.js"/);
    expect(page).toMatch(/hit = got\.length === 3 \? agree\(got, cw\) : null/);
    expect(page).toMatch(/if \(sheetMode \|\| \(!spPts && !checkMode\)\) autoFind\(\);/);
  });
  it("when the time runs out before the jump, nothing is analysed or counted: it is told as failed and the camera opens again", () => {
    expect(page).toMatch(/if \(lim === "at_max"\) finishRecording\(\);/);
    expect(page).toMatch(/test\.key === "vertical_jump" && durationState\(test\.key, captureElapsed\) === "at_max" && jgLastPhase !== "landed" && jgLastPhase !== "done"\) return failNoJump\(jgLastPhase\)/);
    expect(page).toMatch(/function failNoJump[\s\S]*?discardRecording\(\); jgEnd\(\); stopCamera\(\)[\s\S]*?btnStartCapture"\)\?\.click\(\)/);
  });
  it("the camera screen cannot be zoomed or panned sideways: no double-tap zoom, the fixed screen is as wide as the window, and the app's WebView has zoom off", () => {
    expect(page).toMatch(/html\{touch-action:manipulation;overflow-x:clip\}/);
    expect(page).toMatch(/\.cam-wrap\.fs,\.cam-wrap\.rd\{position:fixed;inset:0;z-index:60;width:100%;[^}]*touch-action:none\}/);
    const kt = fs.readFileSync(path.resolve(import.meta.dirname, "../app/webapp/src/main/java/com/batteryfitness/webapp/WebAppActivity.kt"), "utf8");
    expect(kt).toMatch(/setSupportZoom\(false\)/); expect(kt).toMatch(/builtInZoomControls = false/);
  });
  it("side-on, the far side of the body is hidden: the screen does not show the red full-body gate when the near side is seen, but the frame is still recorded as it was read", () => {
    expect(page).toMatch(/ev\.gate === "GATE_FULL_BODY" && jumpSample\(lm, W, H\)\.present\) evView = \{ \.\.\.ev, postureOk: true/);
    expect(page).toMatch(/showEval\(evView \|\| ev\)/);
    expect(page).toMatch(/const rec = \{ \.\.\.ev, t: tFrame/);
  });
  it("the frame rate that caps a vertical jump is the one of the clip it was read from, and the report says why a result is amber", () => {
    expect(page).toMatch(/analysisNote\.ok && analysisNote\.winFps \? analysisNote\.winFps : effectiveFps\(recordedFrames\)/);
    expect(page).toMatch(/notes: \(\(att && att\.reasons\) \|\| \[\]\)\.map\(x => noDash\(renderReason/);
  });
  it("a watcher puts a sideways slide back at once and keeps only numbers of it, and the camera screen clips instead of scrolling", () => {
    expect(page).toMatch(/\(function watchShift\(\)/);
    expect(page).toMatch(/localStorage\.setItem\("bfa\.shiftLog"/);
    expect(page).toMatch(/\.cam-wrap\{position:relative;[^}]*overflow:clip/);
  });
  it("a rejected clip keeps its per-frame numbers, and the sideways watcher only judges the full-screen camera by its position", () => {
    expect(page).toMatch(/const trace = an\.ok \? null : \{ t: samples\.map/);
    expect(page).toMatch(/\(full && row\.cwl !== 0\)/);
  });
  it("the guide overlay's state classes cannot collide with the page's global classes (a bare .wait is a 22 px dashed circle that once shrank the whole overlay to it)", () => {
    expect(page).toMatch(/ov\.className = `jg t-\$\{o\.tone\} p-\$\{r\.phase\}`/);
    expect(page).toMatch(/\.jg\.t-fix \.jgsub\{/); expect(page).toMatch(/\.jg\.p-hold \.jgbar\{display:block\}/); expect(page).toMatch(/\.jg\.p-jump \.jgtimer\{/);
    expect(page).not.toMatch(/\.jg\.(fix|hold|jump) /);
    expect(page).toMatch(/\.wait\{width:22px;height:22px/);      // the global rule that made the clash: it still exists, so the overlay must never carry a bare "wait"
  });
  it("every camera test, not only the jump, uses the same flow: Start capture, a full-screen ready view, a recording view with Cancel and a round Stop, and the calm status line", () => {
    expect(page).toMatch(/<div class="scr gcam\$\{test\.key === "vertical_jump" \? " vj" : ""\}\$\{test\.key === "height" \? " ht" : ""\}\$\{test\.key === "broad_jump" \? " bj" : ""\}">/);
    expect(page).toMatch(/<div class="jr" id="jrOv">/); expect(page).toMatch(/<div class="jg" id="jgOverlay"/);
    expect(page).toMatch(/<button class="btn primary" id="btnStartCapture" type="button">/);
    expect(page).toMatch(/if \(test\.key === "vertical_jump"\) jgStart\(\); else if \(isBroad\) bgStart\(\); else ovStart\(\);/);
    expect(page).toMatch(/test\.key !== "vertical_jump" && isRecording\) \{ const sub = document\.getElementById\("jgSub"\)/);
    expect(page).toMatch(/\.cam-wrap\.fs \.cam-hud-top,\.cam-wrap\.fs \.cam-hud-bottom/);
  });
  it("the line-setting cards and the height's extra scale options use the same folded style as the scale, and the legacy scale options are only hidden for the jump", () => {
    expect(page).toMatch(/<details class="cfold cline"/);
    expect(page).toMatch(/id="sprintSum"/);
    expect(page).toMatch(/\.vj \.cfold \.cfoldb>:not\(\.spmain\)\{display:none\}/);
    expect(page).not.toMatch(/\.gcam \.cfold \.cfoldb>/);
    expect(page).toMatch(/@media \(orientation:landscape\) and \(max-height:480px\)/);
  });
  it("sit-ups: the count is also shown in the full-screen recording view", () => {
    expect(page).toMatch(/const stp = document\.getElementById\("jgStep"\); if \(stp && stp\.textContent !== lrcText\) stp\.textContent = lrcText;/);
  });
  it("height: the A4 sheet is the default scale, the other ways come from a real drop-down list, the landing page has no wall photo card, and the old controls are hidden", () => {
    expect(page).toMatch(/id="calMethod"/);
    expect(page).toMatch(/\["a4", t\("A4 sheet on the wall \(recommended\)"/);
    for (const m of ["a4", "tape"]) expect(page).toContain(`["${m}", t(`); expect(page).not.toContain('["person", t(');
    expect(page).toMatch(/: "a4"\);      \/\/ height: which way the scale was set/);
    expect(page).toMatch(/\.cmsel select\{appearance:none/); expect(page).toMatch(/\.cm-off\{display:none!important\}/);
    expect(page).not.toMatch(/data-cm="person"><div class="sphelp"/); expect(page).not.toMatch(/data-cm="distance"><div class="sphelp"/);
    expect(page).toMatch(/<div hidden id="legacyScale">/);
    expect(page).toMatch(/const refCard = "";/); expect(page).not.toMatch(/id="cellHeightRefCard"/);
    expect(page).toMatch(/saveCalib\("tape", L, r\.px\);\n          if \(sheetMode\)/);
  });

  it("height: with a scale from a sheet, a tape or a known height no sticky note is searched for; the picture is drawn cleanly with two lines and one label, with no red banner; the preview shows no pills", () => {
    expect(page).toMatch(/const ownScale = test\.key === "height";/); expect(page).toMatch(/const stickyNote = null;/);
    expect(page).toMatch(/ctx\.restore\(\); return;\n        \}\n        if \(test\.key === "height_old"\)/);
    expect(page).toMatch(/\.ht \.cam-hud-top,\.ht \.cam-hud-bottom,\.ht \.capzone \.zl/);
    expect(page).toMatch(/\$\{test\.key === "height" \? " ht" : ""\}/);
  });
  it("height: when the feet-blocked gate fires, the landmark numbers (no picture) are kept for reading from the phone", () => {
    expect(page).toMatch(/ev\.gate === "GATE_FEET_BLOCKED" && performance\.now\(\) - \(window\.__gateLogAt \|\| 0\) > 1000/);
    expect(page).toMatch(/localStorage\.setItem\("bfa\.gateLog"/);
  });
  it("height (23 Dec 2026): the ground line goes through the model's heel points, not the wall-bottom finder; a line set by hand stays until the row is tapped", () => {
    expect(page).toMatch(/import \{ agreeFloor, floorCandidates, nearestFloor \} from "\.\/src\/core\/floorLine\.js"/);
    expect(page).not.toMatch(/updateFloorLine\(videoEl, people\[0\], W, H, performance\.now\(\)\)/);
    expect(page).toMatch(/_floorLine = \{ x: h\.x, y: h\.y \+ \(cmPerPx > 0 \? TUNE\.heelCm \/ cmPerPx : 0\), slope,/);
    expect(page).toMatch(/pitch0: cameraPitchUp\(\), pitchV: 2 \} : \{ pitch0: null \}/);      // the tilt correction is on for a sheet the app found itself
    expect(page).toMatch(/&& a4InView\(\) \? "found"/);      // found only while it is really seen
    expect(page).toMatch(/heelGroundUpdate\(lm, W, H, isA4Scale\(c\) \? c\.cmPerPx : 0\);/);
    expect(page).toMatch(/onGround: \(\) => \{ if \(state\.groundLine\)/);
    expect(page).toMatch(/const floorY = _floorLine && _floorLine\.manual \? _floorLine\.y : null;/);
    expect(sw).toContain("src/core/floorLine.js");
  });
  it("the scale picker has a check mode that only measures the length between the dots from the saved scale", () => {
    expect(page).toMatch(/function openScalePicker\(checkMode = false\)/);
    expect(page).toMatch(/Length between the dots: \$\{cmv\.toFixed\(1\)\} cm/);
    expect(page).toMatch(/id="btnCalCheck"/); expect(page).toMatch(/openScalePicker\(true\)/);
    expect(page).toMatch(/\.sp\.chk #spFind/);
  });
  it("a saved A4 scale is refined from the live picture while the camera only shows it, never while recording", () => {
    expect(page).toMatch(/import \{ liveStep, freshState as liveFresh, opticsPx as a4OpticsPx, A4_CM, LOOK_FIRST_MS, LOOK_LOCKED_MS, pickByOrder, pinned as a4Pinned, HEIGHT_SMOOTH_N, A4_IN_VIEW_MS \} from "\.\/src\/core\/liveA4\.js"/);
    expect(page).toMatch(/isRecording \|\| analysing \|\| !frameW/);
    expect(page).toMatch(/liveA4Look\(now\);/); expect(page).toMatch(/"A4_LOCKED"/); expect(page).toMatch(/live: true/);
    expect(sw).toContain("src/core/liveA4.js");
  });
  it("a small yellow line shows where the A4 scale was set, in every camera view; the scale is refined every 0.5 s", () => {
    expect(page).toMatch(/function drawScaleLine\(\)/); expect(page).toMatch(/function drawCalibOverlay\(\) \{\n        drawScaleLine\(\);/);
    expect(page).toMatch(/ends: method === "tape" && spPts \?/); expect(page).toMatch(/nowMs - liveAt >= \(liveSt\.lock \? LOOK_LOCKED_MS : LOOK_FIRST_MS\)/);
    expect(page).toMatch(/calibMoved\[test\.key\]\) ctx\.setLineDash/);
  });
  it("the scale cannot be saved with the dots left where they started, and a scale far from the distance estimate is flagged", () => {
    expect(page).toMatch(/let placed = !!spPts;/); expect(page).toMatch(/save\.disabled = !r\.ok \|\| !placed;/);
    expect(page).toMatch(/el\.onpointerdown = e => \{ placed = true;/); expect(page).toMatch(/\n            placed = true; loadCands\(\);\n[^\n]*chosen = best \? best\.corners : null; \}\n            note = t\("Found the sheet\./);
    expect(page).toMatch(/> 0\.2;/); expect(page).toMatch(/away from what a phone about/);
  });
  it("a camera-moved flag is cleared when the sheet is seen again where it was set", () => {
    expect(page).toMatch(/calibMoved\[test\.key\] = false; persist\(\);/); expect(page).toMatch(/\["height", "vertical_jump", "broad_jump"\]\.includes\(test\.key\) \|\| isRecording/); expect(page).toMatch(/testKey !== "height" && !!calibMoved\[testKey\]/); expect(page).toMatch(/cst: calibrationState\(/);
  });
  it("the height's A4 scale is put back to a level camera with the tilt sensor reading, for the rows the body spans", () => {
    expect(page).toMatch(/import \{ levelScale, levelLengthCm \} from "\.\/src\/core\/levelScale\.js"/); expect(page).toMatch(/function currentCalib\(lm\)/);
    expect(page).toMatch(/currentCalib\(lm\), athlete, stickyNote\)/); expect(page).toMatch(/pitch0: method === "tape" \? cameraPitchUp\(\) : null/);
    expect(sw).toContain("src/core/levelScale.js");
  });
  it("the tilt sensor is switched on when the camera screen opens, and the tilt is shown on the yellow line and in the scale check", () => {

    expect(page).toMatch(/enableTiltSensor\(\);      \/\/ the tilt is needed from the first picture/);
    expect(page).toMatch(/corrected`, `झुकाव/); expect(page).toMatch(/no tilt/);
  });
  it("each scale check is logged as numbers: plain and corrected length, tilt, sheet and dots", () => {
    expect(page).toMatch(/localStorage\.setItem\("bfa\.checkLog"/); expect(page).toMatch(/corrected: lv === null \? null/);
  });
  it("the height scale uses the camera pitch with the sign checked on a rod, keeps an old reading, and only trusts scales saved with that sign", () => {
    expect(page).toMatch(/function cameraPitchUp\(\)/); expect(page).toMatch(/tiltIn\(deviceTilt\.beta, deviceTilt\.gamma \|\| 0, camTurnNow\(\)\)\.pitchUp/);
    expect(page).toMatch(/c\.pitchV !== 2/); expect(page).toMatch(/pitchV: 2,/);
  });
  it("height: the floor line is found as the edge nearest the feet, can be dragged (snapping only while dragged), and is kept for the session", () => {
    expect(page).toMatch(/import \{ agreeFloor, floorCandidates, nearestFloor \} from "\.\/src\/core\/floorLine\.js"/);
    expect(page).toMatch(/nearestFloor\(_floorCands, Math\.max\(\.\.\.feet\) \+ 0\.012 \* H, 0\.08 \* H\)/);
    expect(page).toMatch(/id="glH"/); expect(page).toMatch(/nearestFloor\(_floorCands, raw, 0\.03 \* frameH\)/);
    expect(page).toMatch(/state\.groundLine = \{ v: 2, y, frameH, at: Date\.now\(\), session: sessionStamp\(\) \}/);
    expect(page).toMatch(/function groundManualY\(H\)/); expect(page).toMatch(/delete state\.groundLine;      \/\/ a new scale/);
    expect(page).toMatch(/id="btnGroundAuto"/); expect(page).toMatch(/\.glh\{position:absolute/);
  });
  it("an amber height that used the A4 scale does not say there was no physical reference", () => {
    expect(page).toMatch(/scaleAmber: \["The scale was measured from the A4 sheet/); expect(page).toMatch(/te\.id === "height" && band === "A" && r\.method && \["METHOD_HEIGHT_TAPE"/);
  });
  it("the camera is asked for 30 fps as a floor first, falls back to the plain request, and the offered frame rates are logged as numbers", () => {
    expect(page).toMatch(/frameRate: wantFps === 30 \? \{ min: 30, max: 30 \} : \{ min: Math\.min\(wantFps, 30\), ideal: wantFps \}/);      // 23 Dec: exactly 30 where 30 is wanted expect(page).toMatch(/"CAMERA_FPS_FLOOR_REFUSED"/); expect(page).toMatch(/localStorage\.setItem\("bfa\.camLog"/);
  });
  it("in the attempts list each attempt opens to show its own rating, its reasons and how it was measured", () => {
    expect(page).toMatch(/function attDetailHtml\(x\)/); expect(page).toMatch(/<details class="attd"><summary class="att">/); expect(page).toMatch(/\$\{attDetailHtml\(x\)\}<\/details>/);
    expect(page).toMatch(/const det = \{ conf: x\.confidence \|\| "", whys: \(x\.reasons \|\| \[\]\)\.map/);
  });
  it("the attempts card on the capture and edit screens opens each attempt too, with the Retake button kept in the row", () => {
    expect(page).toMatch(/<details class="attd"><summary class="att\$\{e\.status === "counted"/); expect(page).toMatch(/\$\{rt\}<span class="chev"/); expect(page).toMatch(/attDetailHtml\(\{ det, ok: x\.valid && x\.value !== null \}\)/);
  });
  it("sheet mode of the picker: only the A4 long side (no typed length), found sheets marked, a moved dot snaps to the nearest, the chosen sheet is pinned, reset starts the search again", () => {
    expect(page).toMatch(/const sheetMode = liveRef && !checkMode;/); expect(page).toMatch(/\.sp\.shm \.spseg,\.sp\.shm \.spother\{display:none!important\}/);
    expect(page).toMatch(/if \(sheetMode\) pts\[i\] = snapTo\(pts\[i\]\);/); expect(page).toMatch(/liveSt = a4Pinned\(/); expect(page).not.toContain("btnCalClear"); expect(page).toMatch(/<polygon points=/); expect(page).toMatch(/state\.calib\[test\.key\]\.corners = near\.corners/);
    expect(page).toMatch(/found = roi \? findA4In\(g, cw, ch, roi, \{ dbg \}\) : findA4\(g, cw, ch, \{ dbg \}\)/); expect(page).not.toMatch(/allowFlat|flatOk|flat: /); expect(page).toMatch(/const g = sheetPlane\(liveCv\.ctx\.getImageData\(0, 0, cw, ch\)\.data, cw \* ch\);/); expect(page).toMatch(/FINE_W = Math\.min\(W, test\.key === "broad_jump" \? 960 : 540\)/); expect(sw).toContain("src/core/a4Find.js");
  });
  it("broad jump: the same clean screen and guided steps as the vertical jump, with no red banner on the picture", () => {
    expect(page).toMatch(/import \{ broadSample, newBroadGuide, stepBroad, broadOverlayText, BROAD_PHASES \} from "\.\/src\/core\/broadGuide\.js"/);
    expect(page).toMatch(/\.bj \.cam-hud-top,\.bj \.cam-hud-bottom,\.bj \.hud-live-metric/); expect(page).toMatch(/function bgTick\(lm, W, H, now\)/);
    expect(page).toMatch(/else if \(isBroad\) bgTick\(people\[0\] \|\| null, W, H, tFrame\);/); expect(page).toMatch(/else if \(isBroad\) bgStart\(\); else ovStart\(\);/);
    expect(page).toMatch(/if \(test\.key === "broad_jump"\) \{ ctx\.restore\(\); return; \}/); expect(page).not.toContain('"TOE LINE"'); expect(sw).toContain("src/core/broadGuide.js");
  });
});

describe("the capture screen opens (a const used in the markup is declared before the markup)", () => {
  it("declares liveRef before its first use, so opening the camera does not throw", () => {
    const decl = page.indexOf("const liveRef = ");
    const first = page.indexOf("liveRef ?");
    expect(decl).toBeGreaterThan(0);
    expect(first).toBeGreaterThan(decl);
    expect(page.split("const liveRef = ").length).toBe(2);
  });
});

describe("landscape and the scale picker", () => {
  it("warns in portrait for the landscape tests, uses the full height in landscape, and keeps the picker box small", () => {
    expect(page).toMatch(/class="cam-wrap\$\{isBroad \|\| isSprint \? " needls" : ""\}"/);
    expect(page).toMatch(/\.cam-wrap\.needls\.q0 \.lswarn\{display:block/);      // the warning comes from the tilt sensor (the phone upright), not the screen shape
    expect(page).not.toMatch(/lsok|lsdrawer|lsSetup|lschips/);      // no landscape layout: the screen never turns
    expect(page).not.toMatch(/\.sp\.shm #spFind/);
    expect(page).toMatch(/\.sp\.shm \.spbot\{background:rgba\(8,11,15,\.72\)/);
    expect(page).toContain("Turn the phone sideways (landscape) and keep it on a stand");
  });
});

describe("landscape only for the sideways tests", () => {
  it("the screen never turns: the frames are turned upright from the tilt sensor, and a turned iPhone screen is asked to lock", () => {
    expect(page).toContain("const LANDSCAPE_TESTS = [\"broad_jump\", \"sprint_30m\", \"shuttle_run\", \"endurance_run\", \"medicine_ball_throw\"];");
    expect(page).toContain(".rotate{display:flex"); expect(page).toContain("Turn on the screen rotation lock");
    expect(page).toMatch(/function syncTurn\(\)/); expect(page).toMatch(/if \(!isRecording && !analysing\) syncTurn\(\)/);
    expect(page).toMatch(/detectForVideo\(camSrcOf\(videoEl\), tsMs\)/); expect(page).not.toMatch(/drawImage\(videoEl/); expect(page).not.toMatch(/sprGray\(videoEl/);
    expect(page).toContain("attemptOut.meta.turn = camTurnNow()");
    expect(fs.readFileSync(path.resolve(import.meta.dirname, "../app/webapp/src/main/AndroidManifest.xml"), "utf8")).toContain(`android:screenOrientation="portrait"`);
  });
});

describe("camera screen texts", () => {
  it("never prints 'of undefined' for the attempt, and the sheet picker does not point to a hidden button", () => {
    expect(page).not.toContain("test.attempts}");
    expect(page).toContain("Number.isFinite(permittedN)");
    expect(page).toMatch(/sheetMode \? t\("Drag the two dots to the two ends of the sheet\. Or press Find the A4 sheet automatically\. A yellow ring/);
  });
});

describe("picker mode class", () => {
  it("does not reuse the bottom-sheet class (it painted the whole picker white)", () => {
    expect(page).not.toMatch(/\.sp\.sheet\b/); expect(page).not.toContain('toggle("sheet", sheetMode)'); expect(page).toContain('toggle("shm", sheetMode)');
  });
});
