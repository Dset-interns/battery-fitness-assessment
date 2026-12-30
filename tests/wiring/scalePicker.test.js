// The A4 scale: the picker with its two dots, the sheet found by itself, and the scale kept up to date.
// The page code is read as text (tests/README.md, wiring).
import { appText, notImported } from "../helpers/source.js";
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

const page = appText();
const sw = fs.readFileSync(path.resolve(import.meta.dirname, "../../web/sw.js"), "utf8");

describe("the A4 scale and its picker", () => {
  it("sets the scale with two draggable handles, a magnifier and presets instead of tapping points into a panel", () => {
    expect(page).toMatch(/function openScalePicker\(checkMode = false\)/);
    expect(page).toMatch(/onAdjust: \(\) => openScalePicker\(\)/);
    expect(page).toMatch(/saveCalib\(p\.cap, "tape", L, r\.px\)/);
    expect(page).not.toMatch(/renderTapPanel/);
    expect(sw).toContain("src/vision/sheet/scalePick.js");
  });
  it("the scale picker can find the A4 sheet by itself, from three pictures that agree, and still waits for Save", () => {
    expect(page).toMatch(/id="spFind"/);
    expect(notImported(["agree"])).toEqual([]);
    expect(notImported(["findA4", "findA4In", "sheetPlane"])).toEqual([]);
    expect(page).toMatch(/const same = seen\.length === FIND_PICTURES \? agree\(seen, small\.w\) : null;/);
    expect(page).toMatch(/const FIND_PICTURES = 3;/);
    expect(page).toMatch(/if \(p\.sheetMode \|\| \(!spPts && !checkMode\)\) autoFind\(p\);/);
  });
  it("the scale picker has a check mode that only measures the length between the dots from the saved scale", () => {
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
  it("each scale check is logged as numbers: plain and corrected length, tilt, sheet and dots", () => {
    expect(page).toMatch(/localStorage\.setItem\("bfa\.checkLog"/);
    expect(page).toMatch(/corrected: level === null \? null/);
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
  it("warns in portrait for the landscape tests, uses the full height in landscape, and keeps the picker box small", () => {
    expect(page).toMatch(/class="cam-wrap\$\{isBroad \|\| isBall \|\| isSprint \? " needls" : ""\}"/);
    expect(page).toMatch(/\.cam-wrap\.needls\.q0 \.lswarn\{display:block/); // the warning comes from the tilt sensor (the phone upright), not the screen shape
    expect(page).not.toMatch(/lsok|lsdrawer|lsSetup|lschips/); // no landscape layout: the screen never turns
    expect(page).not.toMatch(/\.sp\.shm #spFind/);
    expect(page).toMatch(/\.sp\.shm \.spbot\{background:rgba\(8,11,15,\.72\)/);
    expect(page).toContain("Turn the phone sideways (landscape) and keep it on a stand");
  });
  it("never prints 'of undefined' for the attempt, and the sheet picker does not point to a hidden button", () => {
    expect(page).not.toContain("test.attempts}");
    expect(page).toContain("Number.isFinite(permittedN)");
    expect(page).toMatch(
      /sheetMode \? t\("Drag the two dots to the two ends of the sheet\. Or press Find the A4 sheet automatically\. A yellow ring/,
    );
  });
  it("does not reuse the bottom-sheet class (it painted the whole picker white)", () => {
    expect(page).not.toMatch(/\.sp\.sheet\b/);
    expect(page).not.toMatch(/toggle\("sheet", (?:p\.)?sheetMode\)/);
    expect(page).toContain('toggle("shm", p.sheetMode)');
  });
});
