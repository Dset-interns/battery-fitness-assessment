// The page's getCalib applies the freshness rule: a stored reference is used only while it is valid and fresh.
import { appText } from "../helpers/source.js";
import { describe, it, expect, beforeAll } from "vitest";
import { loadLegacy, tEn, moduleGlobals } from "../helpers/legacy.js";

const NOW = 1_800_000_000_000;
const page = appText();
/** @type {(calib: Record<string, unknown>) => ReturnType<typeof loadLegacy>} */
let mk;
beforeAll(async () => {
  const g = await moduleGlobals();
  mk = calib =>
    loadLegacy({
      ...g,
      t: tEn,
      Date: { now: () => NOW },
      state: { lang: "en", athletes: [], results: {}, calib, cameraDistanceM: 2.5 },
    });
});
/** @param {Record<string, unknown>} [o] */
const tape = (o = {}) => ({
  cmPerPx: 0.25,
  method: "tape",
  frameW: 720,
  frameH: 1280,
  at: NOW - 60_000,
  session: "none",
  ...o,
}); // "none" is the stamp when no session has been started

describe("getCalib uses a stored reference only while it is fresh", () => {
  it("a fresh reference is used as it is", () => {
    expect(mk({ vertical_jump: tape() }).getCalib("vertical_jump", 720, 1280).cmPerPx).toBe(0.25);
  });
  it("a reference from three hours ago is not used (no reference at all for a jump)", () => {
    expect(mk({ vertical_jump: tape({ at: NOW - 3 * 3600_000 }) }).getCalib("vertical_jump", 720, 1280)).toBeNull();
  });
  it("a stale Height reference falls back to the assumed camera distance, which is not a measured reference", () => {
    const c = mk({ height: tape({ at: NOW - 3 * 3600_000 }) }).getCalib("height", 720, 1280);
    expect([c.method, c.confidence]).toEqual(["distance", "AMBER"]);
  });
  it("a reference with no time is not used", () => {
    expect(mk({ broad_jump: tape({ at: undefined }) }).getCalib("broad_jump", 720, 1280)).toBeNull();
  });
  it("a reference for another picture shape is not used", () => {
    expect(mk({ broad_jump: tape() }).getCalib("broad_jump", 1280, 720)).toBeNull();
  });
  it("the Broad Jump takes a fresh reference", () => {
    expect(mk({ broad_jump: tape() }).getCalib("broad_jump", 720, 1280).cmPerPx).toBe(0.25);
  });
});

describe("page wiring", () => {
  it("the Broad Jump offers no calibration panel any more: its size comes from the athlete's height (user, 28 Dec 2026)", () => {
    expect(page).toMatch(/supportsCalib = test\.key === "height";/);
    expect(page).toMatch(/const J = broadResult\(live, r, \{ heightCm: h\.cm, heightMeasured: h\.fromTest1/);
  });
  it("an expired reference is shown as expired on the status line", () => {
    expect(page).toMatch(
      /cst === "stale" \|\| cst === "size_changed" \|\| cst === "other_session" \|\| cst === "moved"/,
    );
  });
  it("the Broad Jump is rated green only with a trusted scale (the sheet, or the body scale from a green Height result): otherwise amber", () => {
    expect(page).toMatch(
      /confidence: scale\.pick\.greenScale && size\.travelOk && reasons\.length === 0 \? "GREEN" : "AMBER"/,
    );
  });
});

describe("getCalib: a reference from another session, or after the phone moved, is not used", () => {
  /** @param {Record<string, unknown>} calib @param {{ startedAt: number }} session */
  const mkS = (calib, session) =>
    loadLegacy({
      ...G,
      t: tEn,
      Date: { now: () => NOW },
      state: { lang: "en", athletes: [], results: {}, calib, cameraDistanceM: 2.5, session },
    });
  /** @type {Record<string, unknown>} */
  let G;
  beforeAll(async () => {
    G = await moduleGlobals();
  });
  it("a reference stamped with the current session is used", () => {
    expect(
      mkS({ vertical_jump: tape({ session: "111" }) }, { startedAt: 111 }).getCalib("vertical_jump", 720, 1280).cmPerPx,
    ).toBe(0.25);
  });
  it("a reference from the previous session is not used, although it is fresh", () => {
    expect(
      mkS({ vertical_jump: tape({ session: "111" }) }, { startedAt: 222 }).getCalib("vertical_jump", 720, 1280),
    ).toBeNull();
  });
  it("a Height reference from the previous session falls back to the assumed distance, rated amber", () => {
    const c = mkS({ height: tape({ session: "111" }) }, { startedAt: 222 }).getCalib("height", 720, 1280);
    expect([c.method, c.confidence]).toEqual(["distance", "AMBER"]);
  });
});

describe("scale references expire on a new session and when the phone moves (page wiring)", () => {
  it("passes the session and the moved flag to the trust check, and stamps every reference it sets", () => {
    expect(page).toMatch(
      /usableCalibration\(state\.calib\?\.\[testKey\], Date\.now\(\), W, H, \{ sessionId: sessionStamp\(\), moved: testKey !== "vertical_jump" && testKey !== "height" && !!calibMoved\[testKey\],/,
    );
    expect((page.match(/stampCalib\(/g) || []).length).toBe(3); // the definition, the place a reference is set by hand (the picker), and a sheet the camera finds at a new place
    expect(page).toMatch(
      /method: "tape", frameW: frameW, frameH: frameH, at: Date\.now\(\), session: sessionStamp\(\), live: true/,
    );
    expect(page).toMatch(/c\.session = sessionStamp\(\)/);
  });
  it("looks for a moved camera before recording, from the picture saved with the reference", () => {
    expect(page).toMatch(/supportsCalib && !isRecording && now - moveCheckAt > 1000[\s\S]{0,80}checkCameraMoved\(\)/);
    expect(page).toMatch(/cameraMoved\(sprShift\(ref, cur\), cur\.w, cur\.h, TUNE\.moveFraction\)/); // 23 Dec: the allowed shift can be tuned in the debug settings
  });
  it("tells the assessor in both languages", () => {
    expect(page).toMatch(/The saved reference is from an earlier session/);
    expect(page).toMatch(/पिछले सत्र का है/);
    expect(page).toMatch(/The phone moved since the reference was set/);
    expect(page).toMatch(/फ़ोन हिला/);
  });
});
