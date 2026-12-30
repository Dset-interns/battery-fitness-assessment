// The Height camera is wired to the sheet, the ground line and the tilt correction.
// The page code is read as text (tests/README.md, wiring).
import { appText, notImported } from "../helpers/source.js";
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { hasNewCameraScreens } from "@src/tests/shared/setupSheet.js";

const page = appText();
const sw = fs.readFileSync(path.resolve(import.meta.dirname, "../../web/sw.js"), "utf8");

describe("the Height camera", () => {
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
  it("the height's A4 scale is put back to a level camera with the tilt sensor reading, for the rows the body spans", () => {
    expect(notImported(["levelLengthCm"])).toEqual([]);
    expect(page).toMatch(
      /linesHeight\(\{ topY: out\.ev\.vertexY, groundY: out\.ev\.soleY, [^\n]*pitchNow: cameraPitchUp\(\)/,
    );
    expect(page).toMatch(/currentCalib\(\), athlete\)/);
    expect(page).toMatch(/pitch0: method === "tape" \? cameraPitchUp\(\) : null/);
    expect(sw).toContain("src/vision/sheet/levelScale.js");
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
});
