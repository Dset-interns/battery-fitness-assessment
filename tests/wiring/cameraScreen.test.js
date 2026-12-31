// The camera screen every test shares: full screen, landscape, tilt, frame rate, and nothing that slides or zooms.
// The page code is read as text (tests/README.md, wiring).
import { appText } from "../helpers/source.js";
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

const page = appText();
const sw = fs.readFileSync(path.resolve(import.meta.dirname, "../../web/sw.js"), "utf8");

describe("the camera screen every test shares", () => {
  it("asks the network first for the page and the app's own modules, so a changed module is never hidden by an old cached copy", () => {
    expect(sw).toMatch(
      /const shell =\s+req\.mode === "navigate"[^;]*\/\(src\\\/\.\+\\\.js\|styles\\\/\.\+\\\.css\)\$\/\.test\(url\.pathname\)/,
    );
    expect(sw).toMatch(/const CACHE = "bfa-shell-v138"/);
  });
  it("keeps the report within the screen: rows wrap, nothing scrolls sideways", () => {
    expect(page).toMatch(/\.jgt\{flex:1;min-width:0;overflow-wrap:anywhere\}/);
    expect(page).toMatch(/an = att && att\.meta \? att\.meta\.analysis : null/);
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
  it("the tilt sensor is switched on when the camera screen opens, and the tilt is shown on the yellow line and in the scale check", () => {
    expect(page).toMatch(/the tilt is needed from the first picture[^/]*\*\/ enableTiltSensor\(\);/);
    expect(page).toMatch(/corrected`, `झुकाव/);
    expect(page).toMatch(/no tilt/);
  });
  it("the camera is asked for 30 fps as a floor first, falls back to the plain request, and the offered frame rates are logged as numbers", () => {
    expect(page).toMatch(
      /frameRate: wantFps === 30 \? \{ min: 30, max: 30 \} : \{ min: Math\.min\(wantFps, 30\), ideal: wantFps \}/,
    ); // 23 Dec: exactly 30 where 30 is wanted expect(page).toMatch(/"CAMERA_FPS_FLOOR_REFUSED"/); expect(page).toMatch(/localStorage\.setItem\("bfa\.camLog"/);
  });
  it("declares liveRef before its first use, so opening the camera does not throw", () => {
    const decl = page.indexOf("liveRef = ");
    const first = page.indexOf("liveRef ?");
    expect(decl).toBeGreaterThan(0);
    expect(first).toBeGreaterThan(decl);
    expect(page.split(/\bliveRef = /).length).toBe(2);
  });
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
