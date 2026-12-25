// The Standing Broad Jump through the page's scorer, with the take-off line (KHOJ Test 5): "The athlete stands behind a line marked on the
// ground" and "The measurement is taken from take- off line to the nearest point of contact on the landing (back of the heels)".
// Synthetic frames only; no footage. The line arrives as the page resolves it (status and x in pixels of the first recorded frame).
import { guideSteps } from "@src/core/testGuides.js";
import { bjumpSetupWords } from "@src/tests/bjump/bjumpSetup.js";
import { describe, it, expect, beforeAll } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { loadLegacy, tEn, moduleGlobals } from "./helpers/legacy.js";
import { renderReason, isFoulCode } from "@src/core/reasons.js";

const NOW = 1_800_000_000_000;
const ATH = { id: 1, age: 16, gender: "M" };
const TEST = { key: "broad_jump", number: 5, attempts: 3, unit: "cm", mode: "AI" };
const TAPE = { cmPerPx: 0.25, method: "tape", frameW: 720, frameH: 1280, at: NOW - 1000 };
/** @type {ReturnType<typeof loadLegacy>} */
let L;
beforeAll(async () => { L = loadLegacy({ ...(await moduleGlobals()), t: tEn, BUILD_ID: "test-build", Date: { now: () => NOW }, state: { lang: "en", athletes: [], results: {}, calib: {} } }); });

/**
 * The athlete stands at x = 200 (toe 20 px ahead of the ankle), jumps 600 px to the right at about 2.5 s and lands with the heel `heelBack` px behind the ankle.
 * @param {{toeAhead?: number, heelBack?: number, hasToes?: boolean, hasHeels?: boolean, farToeAhead?: number, nearSeen?: boolean}} o
 * toeAhead: the camera-side toe; farToeAhead: the far toe (the lead of the two is the toe-to-heel start)
 */
const frames = ({ toeAhead = 20, heelBack = 15, hasToes = true, hasHeels = true, farToeAhead = toeAhead, nearSeen = hasToes } = {}) => Array.from({ length: 150 }, (_, i) => {
  const t = i / 30, u = Math.min(1, Math.max(0, (t - 2.5) / 0.4)), x = 200 + 600 * u;
  // The left foot is the camera-side one (depth -0.1, the right foot 0.1); its toe is the one that counts for the foul.
  return { postureOk: true, t: i * (1000 / 30), ankX: x, toeX: x + Math.max(toeAhead, farToeAhead), toeLX: x + toeAhead, toeRX: x + farToeAhead, toeLSeen: nearSeen, toeRSeen: hasToes, footZL: -0.1, footZR: 0.1, footVisL: 0.9, footVisR: 0.9, heelX: x - heelBack, hipX: x, footY: 1000 - (u > 0 && u < 1 ? 30 : 0), ankleSpreadX: 10, kneeDeg: u > 0 && u < 1 ? 120 : 170, legLengthPx: 300, hasToes, hasHeels };
});
const run = (/** @type {unknown[]} */ fr, /** @type {any} */ takeOffLine, /** @type {any} */ calib = TAPE) => L.computeAttemptResult(TEST, ATH, fr, 30, calib, { takeOffLine });
const codes = (/** @type {any} */ r) => r.reasons.map((/** @type {{code: string}} */ x) => x.code);
// Toe at 220 px at take-off, heel at 785 px at landing. The line 8 cm (32 px) ahead of the toe (the toe stands behind it) is at 252 px.
const LINE_AHEAD_OF_TOE = { status: "ok", xPx: 220 + 8 / 0.25 };

describe('KHOJ Test 5: "The measurement is taken from take-off line to the nearest point of contact on the landing (back of the heels)"', () => {
  it("with the toe 8 cm behind the line and the tape reference, the score is the line to the rear heel: (785 - 252) px x 0.25 = 133.3 cm, green", () => {
    const r = run(frames(), LINE_AHEAD_OF_TOE);
    expect([r.valid, r.value, r.confidence, codes(r)]).toEqual([true, 133.3, "GREEN", []]);
  });
  it("is not from the toe: the score would have been 141.3 cm from the toe", () => { expect(run(frames(), LINE_AHEAD_OF_TOE).value).not.toBe(141.3); });
  it("the toe in a different place gives the same score, since the line decides (line at 260 px: toe 10 cm behind it, or 5 cm behind it)", () => {
    const line = { status: "ok", xPx: 260 };
    const a = run(frames({ toeAhead: 20 }), line), b = run(frames({ toeAhead: 40 }), line);
    expect([a.valid, b.valid, a.value]).toEqual([true, true, 131.3]);
    expect(b.value).toBe(131.3);
  });
  it("the stored result says it was measured from the line, with the numbers", () => {
    const r = run(frames(), LINE_AHEAD_OF_TOE);
    expect(r.method.code).toBe("METHOD_BJUMP_LINE");
    expect(r.audit[0]).toMatchObject({ code: "AUDIT_BJUMP_LINE", valid: true, params: { jumpCm: 133.3, lineToHeelCm: 133.3, toeOverLineCm: -8 } });
  });
});

describe('KHOJ Test 5: "The athlete stands behind a line": a toe over the line at take-off is rejected', () => {
  it("the lead toe 10 cm over the line (line at 180 px, toe at 220 px): rejected as a foul that uses an attempt, with the distance", () => {
    const r = run(frames(), { status: "ok", xPx: 180 });
    expect([r.valid, r.value, r.confidence, r.rejectKind, codes(r)]).toEqual([false, null, "RED", "foul", ["BJ_TOE_OVER_LINE"]]);
    expect(r.reasons[0].params).toEqual({ cm: 10 });
  });
  it("the rejection is a foul in the catalogue, and says the distance in both languages", () => {
    expect(isFoulCode("BJ_TOE_OVER_LINE")).toBe(true);
    const item = { code: "BJ_TOE_OVER_LINE", params: { cm: 10 } };
    expect(renderReason(item, "en")).toContain("10");
    expect(renderReason(item, "hi")).toMatch(/[ऀ-ॿ]/);
  });
  it("the toe 2 cm over the line is within the pose error: scored from the line, amber with BJ_TOE_NEAR_LINE", () => {
    const r = run(frames(), { status: "ok", xPx: 212 });
    expect([r.valid, r.confidence, codes(r)]).toEqual([true, "AMBER", ["BJ_TOE_NEAR_LINE"]]);
  });
});

describe("the foul is judged on the camera-side toe only (the far foot's toe is displaced by perspective)", () => {
  it("the far toe 10 cm (40 px) ahead of the camera-side toe and over the line, the camera-side toe behind it: not rejected, amber with BJ_FAR_TOE_OVER_LINE", () => {
    const r = run(frames({ toeAhead: 20, farToeAhead: 60 }), { status: "ok", xPx: 240 });          // camera-side toe at 220, far toe at 260, line at 240
    expect([r.valid, r.confidence, codes(r)]).toEqual([true, "AMBER", ["BJ_FAR_TOE_OVER_LINE"]]);
    expect(r.reasons[0].params).toEqual({ cm: 5 });
  });
  it("the camera-side toe 10 cm over the line is still the foul, with a far toe that is behind it", () => {
    const r = run(frames({ toeAhead: 20, farToeAhead: 0 }), { status: "ok", xPx: 180 });
    expect([r.valid, r.rejectKind, codes(r)]).toEqual([false, "foul", ["BJ_TOE_OVER_LINE"]]);
  });
  it("the camera-side toe not read in the frames before take-off (only the far toe): never a foul, amber with BJ_TOE_NOT_SEEN", () => {
    const r = run(frames({ nearSeen: false }), { status: "ok", xPx: 180 });
    expect([r.valid, r.confidence, codes(r)]).toEqual([true, "AMBER", ["BJ_FAR_TOE_OVER_LINE", "BJ_TOE_NOT_SEEN"]]);
  });
  it("the reason is in the catalogue as amber, in both languages, with the distance", () => {
    expect(isFoulCode("BJ_FAR_TOE_OVER_LINE")).toBe(false);
    const item = { code: "BJ_FAR_TOE_OVER_LINE", params: { cm: 5 } };
    expect(renderReason(item, "en")).toContain("5");
    expect(renderReason(item, "hi")).toMatch(/[ऀ-ॿ]/);
  });
  it("the page records the camera-side toe per frame and hands it to the scorer", () => {
    const page = fs.readFileSync(path.resolve(import.meta.dirname, "../ios/iphone-pwa/index.html"), "utf8");
    expect(page).toMatch(/toeLSeen: vis\(lm, 31, 0\.35\)/);
    expect(page).toMatch(/footZL: Number\.isFinite\(lm\[31\]\?\.z\)/);
    expect(page).toMatch(/nearToeAtTakeOff\(preFrames\)/);
  });
  it("the set-up guide tells the assessor: camera square to the take-off line, line near the middle of the picture (both languages)", () => {
    expect(guideSteps("broad_jump", "en")[0]).toContain("square to the take-off line, the line near the middle of the picture"); expect(guideSteps("broad_jump", "hi")[0]).toMatch(/टेक-ऑफ़ रेखा के समकोण पर, रेखा तस्वीर के बीच के पास/);
  });
});

describe("can't verify, so amber with a reason", () => {
  it("the line not set: scored from the athlete's toe (141.3 cm), amber with TAKEOFF_LINE_NOT_SET", () => {
    for (const line of [{ status: "not_set", xPx: null }, undefined, null]) {
      const r = run(frames(), line);
      expect([r.valid, r.value, r.confidence, codes(r)]).toEqual([true, 141.3, "AMBER", ["TAKEOFF_LINE_NOT_SET"]]);
      expect(r.method.code).toBe("METHOD_BJUMP");
    }
  });
  it("the line set but the phone moved or the picture could not be compared: amber with TAKEOFF_LINE_UNVERIFIED, from the toe", () => {
    const r = run(frames(), { status: "unverified", xPx: null });
    expect([r.valid, r.value, r.confidence, codes(r)]).toEqual([true, 141.3, "AMBER", ["TAKEOFF_LINE_UNVERIFIED"]]);
  });
  it("no scale reference as well: both reasons, the scale one first", () => {
    expect(codes(run(frames(), { status: "unverified", xPx: null }, null))).toEqual(["NO_TAPE_REFERENCE_AGE", "TAKEOFF_LINE_UNVERIFIED"]);
  });
  it("the toes not seen before take-off: the foul check cannot be done, amber with BJ_TOE_NOT_SEEN, not rejected", () => {
    const r = run(frames({ hasToes: false }), { status: "ok", xPx: 180 });
    expect([r.valid, r.confidence, codes(r)]).toEqual([true, "AMBER", ["BJ_TOE_NOT_SEEN"]]);
  });
  it("the heels not seen at landing: the ankle stood in for the heel, amber with BJ_HEEL_NOT_SEEN", () => {
    const r = run(frames({ hasHeels: false }), LINE_AHEAD_OF_TOE);
    expect([r.valid, r.confidence, codes(r)]).toEqual([true, "AMBER", ["BJ_HEEL_NOT_SEEN"]]);
  });
  it("frames from an older build with no seen flags are not taken as seen", () => {
    const fr = frames().map(f => { const rest = /** @type {Record<string, unknown>} */ ({ ...f }); delete rest.hasToes; delete rest.hasHeels; return rest; });
    expect(codes(run(fr, LINE_AHEAD_OF_TOE))).toEqual(["BJ_TOE_NOT_SEEN", "BJ_HEEL_NOT_SEEN"]);
  });
  it("the other rejections still come first (no jump at all is not a line problem)", () => {
    const still = frames().map(f => ({ ...f, ankX: 200, toeX: 220, heelX: 185, hipX: 200 }));
    expect(codes(run(still, LINE_AHEAD_OF_TOE))).toEqual(["BJ_NO_HORIZONTAL"]);
  });
});

describe("the page: tapping the take-off line (the sprint line tapping, reused)", () => {
  const page = fs.readFileSync(path.resolve(import.meta.dirname, "../ios/iphone-pwa/index.html"), "utf8");
  it("the broad jump has no set-up button (23 Dec): the take-off line and the ground line are dragged in the picture; the sprint tap code is shared and guarded", () => {
    expect(page).toMatch(/const isBroad = test\.key === "broad_jump"/);
    expect(page).not.toContain('t("Set take-off line", "टेक-ऑफ़ रेखा तय करें")');
    expect(page).not.toContain('t("Set up the take-off line"');
    expect(page).toContain('id="glH" role="slider" aria-label="${t("Ground line", "ज़मीन की रेखा")}"');
    expect(page).toMatch(/const b = document\.getElementById\("btnSetStart"\); if \(b\) b\.onclick/);
    expect(page).toMatch(/if \(isSprint \|\| isBroad\) \{\s*\n\s*const armSet/);
    expect(page.match(/canvasEl\.addEventListener\("pointerdown"/g)?.length).toBe(1);       // one handler: the line tap is the sprint one, not a copy (the second was the height's wall mark, removed 23 Dec)
  });
  it("the first recorded frame resolves the line against the picture saved when it was tapped, and the scorer receives it", () => {
    expect(page).toMatch(/takeOffAtStart = resolveTakeOffLine\(/);
    expect(page).toMatch(/computeAttemptResult\(test, athlete, recordedFrames, fps, calibUsed, \{[^}]*takeOffLine:/);
  });
  it("a line that is not set shows a bilingual hint that the result will be amber", () => {
    const st = (/** @type {any} */ o) => /** @type {any} */ ({ rows: {}, dragging: false, moved: false, declNeeded: false, ready: true, ...o });
    expect(bjumpSetupWords(st({}), "en").need).toBe("Take-off line not set: the distance is read from the athlete's toe and the result is amber."); expect(bjumpSetupWords(st({}), "hi").need).toMatch(/नतीजा पीला होगा/);
    expect(bjumpSetupWords(st({ rows: { bjLines: true }, moved: true }), "en").need).toMatch(/The phone moved since the line was set/); expect(bjumpSetupWords(st({ rows: { bjLines: true } }), "en")).toMatchObject({ need: "", good: true, done: true });
  });
});
