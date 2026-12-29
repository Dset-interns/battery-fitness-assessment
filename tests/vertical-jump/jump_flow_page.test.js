// The vertical jump screen is wired to the guided steps, the full-screen camera, the scale warning and the report
// (the logic itself is tested in tests/vertical-jump/jumpGuide.test.js,
// jumpChecklist.test.js and tests/vertical-jump/ui_jumpOverlay.test.js). The page is read as text, like the other
// page tests.
import { appText, notImported } from "../helpers/source.js";
import { showSitupsLive } from "@src/tests/sit-ups/liveWords.js";
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { hasNewCameraScreens } from "@src/tests/shared/setupSheet.js";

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
  it("sets the scale with two draggable handles, a magnifier and presets instead of tapping points into a panel", () => {
    expect(page).toMatch(/function openScalePicker\(checkMode = false\)/);
    expect(page).toMatch(/onAdjust: \(\) => openScalePicker\(\)/);
    expect(page).toMatch(/saveCalib\(p\.cap, "tape", L, r\.px\)/);
    expect(page).not.toMatch(/renderTapPanel/);
    expect(sw).toContain("src/vision/sheet/scalePick.js");
  });
  it("asks the network first for the page and the app's own modules, so a changed module is never hidden by an old cached copy", () => {
    expect(sw).toMatch(
      /const shell =\s+req\.mode === "navigate"[^;]*\/\(src\\\/\.\+\\\.js\|styles\\\/\.\+\\\.css\)\$\/\.test\(url\.pathname\)/,
    );
    expect(sw).toMatch(/const CACHE = "bfa-shell-v135"/);
  });
  it("keeps the vertical jump's scale when the picture shifts, so a phone held in the hand still has a scale", () => {
    expect(page).toMatch(/const scaleMovedCounts = \(\/\*\* @type \{string\} \*\/ key\) => key !== "vertical_jump";/);
    expect(page.match(/scaleMovedCounts\(/g)?.length).toBeGreaterThanOrEqual(1);
    expect(page).toMatch(/pictureShifted: false/);
  });
  it("keeps the report within the screen: rows wrap, nothing scrolls sideways", () => {
    expect(page).toMatch(/\.jgt\{flex:1;min-width:0;overflow-wrap:anywhere\}/);
    expect(page).toMatch(/an = att && att\.meta \? att\.meta\.analysis : null/);
  });
  it("the scale picker can find the A4 sheet by itself, from three pictures that agree, and still waits for Save", () => {
    expect(page).toMatch(/id="spFind"/);
    expect(notImported(["agree"])).toEqual([]);
    expect(notImported(["findA4", "findA4In", "sheetPlane"])).toEqual([]);
    expect(page).toMatch(/const same = seen\.length === FIND_PICTURES \? agree\(seen, small\.w\) : null;/);
    expect(page).toMatch(/const FIND_PICTURES = 3;/);
    expect(page).toMatch(/if \(p\.sheetMode \|\| \(!spPts && !checkMode\)\) autoFind\(p\);/);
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
  it("the camera screen cannot be zoomed or panned sideways: no double-tap zoom, the fixed screen is as wide as the window, and the app's WebView has zoom off", () => {
    expect(page).toMatch(/html\{touch-action:manipulation;overflow-x:clip\}/);
    expect(page).toMatch(
      /\.cam-wrap\.fs,\.cam-wrap\.rd\{position:fixed;inset:0;z-index:60;width:100%;[^}]*touch-action:none\}/,
    );
    const kt = fs.readFileSync(
      path.resolve(import.meta.dirname, "../../app/webapp/src/main/java/com/batteryfitness/webapp/WebAppActivity.kt"),
      "utf8",
    );
    expect(kt).toMatch(/setSupportZoom\(false\)/);
    expect(kt).toMatch(/builtInZoomControls = false/);
  });
  it("side-on, the far side of the body is hidden: the screen does not show the red full-body gate when the near side is seen, but the frame is still recorded as it was read", () => {
    expect(page).toMatch(
      /test\.key === "vertical_jump" && ev\.gate === "GATE_FULL_BODY" && jumpSample\(lm, W, H\)\.present\) return \{ \.\.\.ev, postureOk: true/,
    );
    expect(page).toMatch(/showEval\(view\)/);
    expect(page).toMatch(/if \(isRecording\) recordFrame\(ev, people\[0\] \|\| null, at\)/);
    expect(page).toMatch(/const rec = \{ \.\.\.ev, t: at\.tFrame/);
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
  it("a watcher puts a sideways slide back at once and keeps only numbers of it, and the camera screen clips instead of scrolling", () => {
    expect(page).toMatch(/\(function watchShift\(\)/);
    expect(page).toMatch(/localStorage\.setItem\("bfa\.shiftLog"/);
    expect(page).toMatch(/\.cam-wrap\{position:relative;[^}]*overflow:clip/);
  });
  it("a rejected clip keeps its per-frame numbers, and the sideways watcher only judges the full-screen camera by its position", () => {
    expect(
      fs.readFileSync(path.resolve(import.meta.dirname, "../../web/src/tests/vertical-jump/read.js"), "utf8"),
    ).toMatch(/const trace = an\.ok\s+\? null\s+: \{\s+t: samples\.map/);
    expect(page).toMatch(/\(full && row\.cwl !== 0\)/);
  });
  it("the guide overlay's state classes cannot collide with the page's global classes (a bare .wait is a 22 px dashed circle that once shrank the whole overlay to it)", () => {
    expect(page).toMatch(/ov\.className = `jg t-\$\{o\.tone\} p-\$\{r\.phase\}`/);
    expect(page).toMatch(/\.jg\.t-fix \.jgsub\{/);
    expect(page).toMatch(/\.jg\.p-hold \.jgbar\{display:block\}/);
    expect(page).toMatch(/\.jg\.p-jump \.jgtimer\{/);
    expect(page).not.toMatch(/\.jg\.(fix|hold|jump) /);
    expect(page).toMatch(/\.wait\{width:22px;height:22px/); // the global rule that made the clash: it still exists, so the overlay must never carry a bare "wait"
  });
  it("every camera test, not only the jump, uses the same flow: Start capture, a full-screen ready view, a recording view with Cancel and a round Stop, and the calm status line", () => {
    expect(page).toMatch(
      /<div class="scr gcam\$\{test\.key === "vertical_jump" \? " vj" : ""\}\$\{newCam \? " ht" : ""\}\$\{isBroad \|\| isBall \? " bj" : ""\}">/,
    );
    expect(page).toMatch(/<div class="jr" id="jrOv">/);
    expect(page).toMatch(/<div class="jg" id="jgOverlay"/);
    expect(page).toMatch(/<button class="k-btn k-main" id="btnStartCapture" type="button">/);
    expect(page).toMatch(
      /if \(test\.key === "vertical_jump"\) jgStart\(\); else if \(isBroad\) bgStart\(\); else if \(isBall\) tgStart\(\); else if \(isReach\) rrStart\(\); else ovStart\(\);/,
    );
    expect(page).toMatch(
      /test\.key !== "vertical_jump" && !isBroad && !isBall && isRecording\) \{ const sub = document\.getElementById\("jgSub"\)/,
    );
    expect(page).toMatch(/\.cam-wrap\.fs \.cam-hud-top,\.cam-wrap\.fs \.cam-hud-bottom/);
  });
  it("the old folded set-up cards are gone from the camera page", () => {
    expect(page).not.toMatch(/<details class="cfold cline/); // every camera test has the shared set-up screen now, with no folded panels
    expect(page).not.toMatch(/\.gcam \.cfold \.cfoldb>/);
    expect(page).toMatch(/@media \(orientation:landscape\) and \(max-height:480px\)/);
  });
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
    expect(page).toMatch(/if \(sitUi\) showLiveReps\(sitUi\)/);
  });
  it("height: the A4 sheet is the only scale; the old ways (sticky note, wall photo, printed marker, wall taps, typed height, heel zone) are out of the page and stay out", () => {
    for (const old of [
      /sticky/i,
      /useA4Marker/,
      /calMethod/,
      /legacyScale/,
      /height_old/,
      /RefPhoto/,
      /detectA4Marker/,
      /renderWallPanel/,
      /renderPersonPanel/,
      /VALID HEEL ZONE/,
      /updateFloorLine/,
    ])
      expect(
        page
          .replace(/position:sticky/g, "")
          .replace(/Everything set earlier by another way \(a sticky note/g, "")
          .replace(/c\.method === "sticky150"/g, ""),
      ).not.toMatch(old);
    expect(page).not.toMatch(/id="calStatusLong"/); // no hidden old Scale panel behind the set-up screen
    expect(page).toMatch(/saveCalib\(p\.cap, "tape", L, r\.px\);\s*if \(p\.sheetMode\) pinSheet\(p, r\.px\)/);
  });
  it("height: the picture is drawn by its own module: the sheet's outline (only while seen) and the ground line", () => {
    expect(page).toMatch(
      /if \(isRecording \|\| a4InView\(\)\) drawSheet\(ctx, c0, frameW, frameH, !!calibMoved\.height\); return;/,
    );
    expect(page).toMatch(/if \(test\.key === "height" && gl\) drawGround\(ctx, gl, frameW\);/);
    expect(page).toMatch(/newCam = hasNewCameraScreens\(test\.key\);/);
    expect(hasNewCameraScreens("height")).toBe(true);
  });
  it("height: when the feet-blocked gate fires, the landmark numbers (no picture) are kept for reading from the phone", () => {
    expect(page).toMatch(/if \(ev\.gate !== "GATE_FEET_BLOCKED" \|\| !due\(window\.__gateLogAt\)\) return;/);
    expect(page).toMatch(/const due = last => performance\.now\(\) - \(last \|\| 0\) > LOG_EVERY_MS;/);
    expect(page).toMatch(/const LOG_EVERY_MS = 1000;/);
    expect(page).toMatch(/addLine\("bfa\.gateLog", line/);
    expect(page).toMatch(/localStorage\.setItem\(key, JSON\.stringify\(\[\.\.\.lines, line\]\.slice\(-LOG_KEEP\)\)\)/);
  });
  it("height (23 Dec 2026): the ground line comes from the heels (src/tests/height/groundAndSheet.js) and one set by hand stays until its row is tapped", () => {
    expect(page).toMatch(/_floorLine = nextGround\(_floorLine, \{/);
    expect(page).toMatch(/manualY: manualGroundY\(state\.groundLine,/);
    expect(page).toMatch(/heelGroundUpdate\(lm, W, H, isA4Scale\(c\) \? c\.cmPerPx : 0\);/);
    expect(page).toMatch(
      /const floorY = _floorLine && \(_floorLine\.manual \|\| _floorLine\.foot\) \? _floorLine\.y : null;/,
    );
    expect(page).toMatch(/onGround: \(\) => \{ if \(!state\.groundLine\) return; delete state\.groundLine;/);
    expect(page).toMatch(/pitch0: cameraPitchUp\(\), pitchV: 3 \} : \{ pitch0: null \}/); // the tilt correction is on for a sheet the app found itself
    expect(page).toMatch(/if \(has && !calibMoved\.height && a4InView\(\)\) return "found";/); // found only while it is really seen
  });
  it("the scale picker has a check mode that only measures the length between the dots from the saved scale", () => {
    expect(page).toMatch(/function openScalePicker\(checkMode = false\)/);
    expect(page).toMatch(/const cm = \(level \?\? plain\)\.toFixed\(1\);[^;]*Length between the dots: \$\{cm\} cm/);
    // The broad jump had the only button for it; it takes no sheet any more (user, 28 Dec 2026)
    expect(page).toMatch(/\.sp\.chk #spFind/);
  });
  it("a saved A4 scale is refined from the live picture while the camera only shows it; while recording only for Height", () => {
    expect(
      notImported([
        "liveStep",
        "freshState",
        "opticsPx",
        "A4_CM",
        "LOOK_FIRST_MS",
        "LOOK_LOCKED_MS",
        "pickByOrder",
        "pinned",
        "HEIGHT_SMOOTH_N",
        "A4_IN_VIEW_MS",
        "LOOK_RECORDING_MS",
      ]),
    ).toEqual([]);
    expect(page).toMatch(
      /if \(test\.key !== "height" \|\| \(isRecording && \(!liveSt\.lock \|\| liveSt\.lock\.pinned\)\) \|\| analysing \|\| !frameW/,
    ); // the jumps never; Height follows the sheet it holds
    expect(page).toMatch(/liveA4Look\(now\);/);
    expect(page).toMatch(/"A4_LOCKED"/);
    expect(page).toMatch(/live: true/);
    expect(sw).toContain("src/vision/sheet/liveA4.js");
  });
  it("a small yellow line shows where the A4 scale was set, in every camera view; the scale is refined every 0.5 s", () => {
    expect(page).toMatch(/function drawScaleLine\(\)/);
    expect(page).toMatch(/function drawCalibOverlay\(\) \{\s*drawScaleLine\(\);/);
    expect(page).toMatch(/ends: method === "tape" && spPts \?/);
    expect(page).toMatch(
      /nowMs - liveAt >= \(isRecording \? LOOK_RECORDING_MS : liveSt\.lock \? LOOK_LOCKED_MS : LOOK_FIRST_MS\)/,
    );
    expect(page).toMatch(/calibMoved\[test\.key\]\) ctx\.setLineDash/);
  });
  it("the scale cannot be saved with the dots left where they started, and a scale far from the distance estimate is flagged", () => {
    expect(page).toMatch(/placed: !!spPts,/);
    expect(page).toMatch(/save\.disabled = !r\.ok \|\| !p\.placed;/);
    expect(page).toMatch(/dot\.onpointerdown = e => \{ p\.placed = true;/);
    expect(page).toMatch(/p\.placed = true; loadSheets\(p\); p\.chosen = outlineAt\(p\);/);
    expect(page).toMatch(/if \(ends\) putDotsOn\(p, ends\); p\.note = ends \? t\("Found the sheet\./);
    expect(page).toMatch(/Math\.abs\(off\) > FAR_SHARE;/);
    expect(page).toMatch(/const FAR_SHARE = 0\.2;/);
    expect(page).toMatch(/away from what a phone about/);
  });
  it("a camera-moved flag is cleared when the sheet is seen again where it was set", () => {
    expect(page).toMatch(/if \(!isRecording\) calibMoved\[test\.key\] = false;/);
    expect(page).toMatch(/if \(test\.key !== "height" \|\| \(isRecording && /);
    expect(page).toMatch(/testKey !== "height" && !!calibMoved\[testKey\]/);
    expect(page).toMatch(/scaleState: calibrationState\(/);
  });
  it("the height's A4 scale is put back to a level camera with the tilt sensor reading, for the rows the body spans", () => {
    expect(notImported(["levelLengthCm"])).toEqual([]);
    expect(page).toMatch(
      /linesHeight\(\{ topY: out\.ev\.vertexY, groundY: out\.ev\.soleY, [^\n]*pitchNow: cameraPitchUp\(\)/,
    );
    expect(page).toMatch(/currentCalib\(\), athlete\)/);
    expect(page).toMatch(/pitch0: method === "tape" \? cameraPitchUp\(\) : null/);
    expect(sw).toContain("src/vision/sheet/levelScale.js");
  });
  it("the tilt sensor is switched on when the camera screen opens, and the tilt is shown on the yellow line and in the scale check", () => {
    expect(page).toMatch(/the tilt is needed from the first picture[^/]*\*\/ enableTiltSensor\(\);/);
    expect(page).toMatch(/corrected`, `झुकाव/);
    expect(page).toMatch(/no tilt/);
  });
  it("each scale check is logged as numbers: plain and corrected length, tilt, sheet and dots", () => {
    expect(page).toMatch(/localStorage\.setItem\("bfa\.checkLog"/);
    expect(page).toMatch(/corrected: level === null \? null/);
  });
  it("the height scale uses the camera pitch with the sign checked on a rod, keeps an old reading, and only trusts scales saved with that sign", () => {
    expect(page).toMatch(/function cameraPitchUp\(\)/);
    expect(page).toMatch(
      /tiltFor\(tiltIn\(deviceTilt\.beta, deviceTilt\.gamma \|\| 0, camTurnNow\(\)\), frontCam\(\)\)\.pitchUp/,
    );
    expect(page).toMatch(/c\.pitchV === 3/);
    expect(page).toMatch(/pitchV: 3,/);
  });
  it("height: a ground line dragged by hand is kept for the session and dropped with a new scale", () => {
    expect(page).toMatch(
      /state\.groundLine = \{ v: 2, y, frameH: frameH, at: Date\.now\(\), session: sessionStamp\(\) \}/,
    );
    expect(page).toMatch(/delete state\.groundLine; \/\* a new scale/);
    expect(page).toMatch(/\.glh\{position:absolute/);
  });
  it("an amber height that used the A4 scale does not say there was no physical reference", () => {
    expect(page).toMatch(/scaleAmber: \["The scale was measured from the A4 sheet/);
    expect(page).toMatch(/te\.id === "height" && band === "A" && r\.method && \["METHOD_HEIGHT_TAPE"/);
  });
  it("the camera is asked for 30 fps as a floor first, falls back to the plain request, and the offered frame rates are logged as numbers", () => {
    expect(page).toMatch(
      /frameRate: wantFps === 30 \? \{ min: 30, max: 30 \} : \{ min: Math\.min\(wantFps, 30\), ideal: wantFps \}/,
    ); // 23 Dec: exactly 30 where 30 is wanted expect(page).toMatch(/"CAMERA_FPS_FLOOR_REFUSED"/); expect(page).toMatch(/localStorage\.setItem\("bfa\.camLog"/);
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
  it("sheet mode of the picker: only the A4 long side (no typed length), found sheets marked, a moved dot snaps to the nearest, the chosen sheet is pinned, reset starts the search again", () => {
    expect(page).toMatch(/sheetMode: liveRef && !checkMode,/);
    expect(page).toMatch(/\.sp\.shm \.spseg,\.sp\.shm \.spother\{display:none!important\}/);
    expect(page).toMatch(/p\.pts\[i\] = p\.sheetMode \? snapTo\(p, moved\) : moved;/);
    expect(page).toMatch(/liveSt = a4Pinned\(/);
    expect(page).not.toContain("btnCalClear");
    expect(page).toMatch(/<polygon points=/);
    expect(page).toMatch(/state\.calib\[test\.key\]\.corners = near\.corners/);
    expect(page).toMatch(/found = roi \? findA4In\(g, cw, ch, roi, \{ dbg \}\) : findA4\(g, cw, ch, \{ dbg \}\)/);
    expect(page).not.toMatch(/allowFlat|flatOk|flat: /);
    expect(page).toMatch(/g = sheetPlane\(rgba, cw \* ch\)/);
    expect(page).toMatch(/Math\.min\(p\.W, LOOK_WIDTH\)/);
    expect(page).toMatch(/const LOOK_WIDTH = 540;/);
    expect(sw).toContain("src/vision/sheet/a4Find.js");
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

describe("the capture screen opens (a const used in the markup is declared before the markup)", () => {
  it("declares liveRef before its first use, so opening the camera does not throw", () => {
    const decl = page.indexOf("liveRef = ");
    const first = page.indexOf("liveRef ?");
    expect(decl).toBeGreaterThan(0);
    expect(first).toBeGreaterThan(decl);
    expect(page.split(/\bliveRef = /).length).toBe(2);
  });
});

describe("landscape and the scale picker", () => {
  it("warns in portrait for the landscape tests, uses the full height in landscape, and keeps the picker box small", () => {
    expect(page).toMatch(/class="cam-wrap\$\{isBroad \|\| isBall \|\| isSprint \? " needls" : ""\}"/);
    expect(page).toMatch(/\.cam-wrap\.needls\.q0 \.lswarn\{display:block/); // the warning comes from the tilt sensor (the phone upright), not the screen shape
    expect(page).not.toMatch(/lsok|lsdrawer|lsSetup|lschips/); // no landscape layout: the screen never turns
    expect(page).not.toMatch(/\.sp\.shm #spFind/);
    expect(page).toMatch(/\.sp\.shm \.spbot\{background:rgba\(8,11,15,\.72\)/);
    expect(page).toContain("Turn the phone sideways (landscape) and keep it on a stand");
  });
});

describe("landscape only for the sideways tests", () => {
  it("the screen never turns: the frames are turned upright from the tilt sensor, and a turned iPhone screen is asked to lock", () => {
    expect(page).toContain(
      'const LANDSCAPE_TESTS = ["broad_jump", "sprint_30m", "shuttle_run", "endurance_run", "medicine_ball_throw"];',
    );
    expect(page).toContain(".rotate{display:flex");
    expect(page).toContain("Hold the phone upright");
    expect(page).toMatch(/function syncTurn\(\)/);
    expect(page).toMatch(/if \(!isRecording && !analysing\) syncTurn\(\)/);
    expect(page).toMatch(/detectForVideo\(camSrcOf\(videoEl\), tsMs\)/);
    expect(page).not.toMatch(/drawImage\(videoEl/);
    expect(page).not.toMatch(/sprGray\(videoEl/);
    expect(page).toContain("meta.turn = camTurnNow()");
    expect(
      fs.readFileSync(path.resolve(import.meta.dirname, "../../app/webapp/src/main/AndroidManifest.xml"), "utf8"),
    ).toContain(`android:screenOrientation="portrait"`);
  });
});

describe("camera screen texts", () => {
  it("never prints 'of undefined' for the attempt, and the sheet picker does not point to a hidden button", () => {
    expect(page).not.toContain("test.attempts}");
    expect(page).toContain("Number.isFinite(permittedN)");
    expect(page).toMatch(
      /sheetMode \? t\("Drag the two dots to the two ends of the sheet\. Or press Find the A4 sheet automatically\. A yellow ring/,
    );
  });
});

describe("picker mode class", () => {
  it("does not reuse the bottom-sheet class (it painted the whole picker white)", () => {
    expect(page).not.toMatch(/\.sp\.sheet\b/);
    expect(page).not.toMatch(/toggle\("sheet", (?:p\.)?sheetMode\)/);
    expect(page).toContain('toggle("shm", p.sheetMode)');
  });
});
