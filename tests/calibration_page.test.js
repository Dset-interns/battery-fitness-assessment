// The page's getCalib applies the freshness rule: a stored reference is used only while it is valid and fresh.
import { describe, it, expect, beforeAll } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { loadLegacy, tEn, moduleGlobals } from "./helpers/legacy.js";

const NOW = 1_800_000_000_000;
const page = fs.readFileSync(path.resolve(import.meta.dirname, "../ios/iphone-pwa/index.html"), "utf8");
let mk;
beforeAll(async () => {
  const g = await moduleGlobals();
  mk = calib => loadLegacy({ ...g, t: tEn, Date: { now: () => NOW }, state: { lang: "en", athletes: [], results: {}, calib, cameraDistanceM: 2.5 } });
});
const tape = (o = {}) => ({ cmPerPx: 0.25, method: "tape", frameW: 720, frameH: 1280, at: NOW - 60_000, ...o });

describe("getCalib uses a stored reference only while it is fresh", () => {
  it("a fresh reference is used as it is", () => { expect(mk({ vertical_jump: tape() }).getCalib("vertical_jump", 720, 1280).cmPerPx).toBe(0.25); });
  it("a reference from three hours ago is not used (no reference at all for a jump)", () => {
    expect(mk({ vertical_jump: tape({ at: NOW - 3 * 3600_000 }) }).getCalib("vertical_jump", 720, 1280)).toBeNull();
  });
  it("a stale Height reference falls back to the assumed camera distance, which is not a measured reference", () => {
    const c = mk({ height: tape({ at: NOW - 3 * 3600_000 }) }).getCalib("height", 720, 1280);
    expect([c.method, c.confidence]).toEqual(["distance", "AMBER"]);
  });
  it("a reference with no time is not used", () => { expect(mk({ broad_jump: tape({ at: undefined }) }).getCalib("broad_jump", 720, 1280)).toBeNull(); });
  it("a reference for another picture shape is not used", () => { expect(mk({ broad_jump: tape() }).getCalib("broad_jump", 1280, 720)).toBeNull(); });
  it("the Broad Jump takes a fresh reference", () => { expect(mk({ broad_jump: tape() }).getCalib("broad_jump", 720, 1280).cmPerPx).toBe(0.25); });
});

describe("page wiring", () => {
  it("the Broad Jump offers the calibration panel, so it can be rated green", () => { expect(page).toMatch(/const supportsCalib = [^;]*test\.key === "broad_jump"/); });
  it("an expired reference is shown as expired on the status line", () => { expect(page).toMatch(/cst === "stale" \|\| cst === "size_changed"/); });
  it("the Broad Jump is rated green only with a reference: no reference means amber", () => { expect(page).toMatch(/confidence: \(calib && travelAgrees\) \? "GREEN" : "AMBER"/); });
});
