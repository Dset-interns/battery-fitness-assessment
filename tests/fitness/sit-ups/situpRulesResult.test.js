// The sit-up rules in the result: reasons as data, in both languages, and the numbers they show (src/tests/sit-ups/judge.js).
import { describe, it, expect } from "vitest";
import { newSitUpCount, stepSitUpCount } from "@src/tests/sit-ups/counter.js";
import { sitUpResult, scoreSitUpFrames } from "@src/tests/sit-ups/countResult.js";
import { evalSitUps } from "@src/tests/sit-ups/measure.js";
import { renderReason, renderAudit, CATALOGUE } from "@src/scoring/reasons.js";
import { situpFrames, pose, CURLED_UP } from "../../helpers/gen.js";

/** @typedef {import("@src/tests/sit-ups/counter.js").SitUpFrame} SitUpFrame */
/** @param {Parameters<typeof situpFrames>[0]} [o] @returns {SitUpFrame[]} */
const gen = (o = {}) => /** @type {SitUpFrame[]} */ (situpFrames(o));
const SCALE = { cmPerPx: 0.2 }; // a tape or a measured height gives the scale: 150 px is 30.0 cm
/**
 * @param {SitUpFrame[]} frames
 * @param {{windowSec?: number, goMs?: number|null, scale?: {cmPerPx?: number|null, refHeightCm?:
 *   number|null}|null}} [o]
 */
const run = (frames, { windowSec = 45, goMs = null, scale = SCALE } = {}) => {
  let S = newSitUpCount({ windowSec, goMs });
  for (const f of frames) S = stepSitUpCount(S, f).state;
  return { S, result: sitUpResult(S, { scale }) };
};
/** @param {{reasons: Array<{code: string}>}} r @returns {string[]} */
const codes = r => r.reasons.map(x => x.code);

describe("the new reasons and fouls are in the catalogue in English and Hindi, and render with their numbers", () => {
  const NEW = [
    "SITUP_2A_UNVERIFIED",
    "SITUP_2B_UNVERIFIED",
    "SITUP_2C_UNVERIFIED",
    "SITUP_HEEL_GAP",
    "SITUP_HEEL_GAP_UNVERIFIED",
    "SITUP_FRAMES_MISSING",
    "SITUP_WHY_HEEL_HIDDEN",
    "SITUP_WHY_NO_SCALE",
    "SITUP_WHY_NO_BUTTOCK",
    "FOUL_2B_FORWARD",
    "REP_VALID_UNVERIFIED",
    "INCOMPLETE_REP",
    "REP_INCOMPLETE",
    "SITUP_INCOMPLETE_UNVERIFIED",
    "SITUP_ALL_INCOMPLETE",
  ];
  it("has an English and a Hindi text for each", () => {
    for (const c of NEW) {
      expect(CATALOGUE[c], c).toBeTruthy();
      expect(CATALOGUE[c].en.length, c).toBeGreaterThan(5);
      expect(CATALOGUE[c].hi.length, c).toBeGreaterThan(5);
    }
  });
  it("renders the audit line of a counted rep whose rule could not be checked, naming the rules", () => {
    const line = {
      code: "REP_VALID_UNVERIFIED",
      params: { n: 3, flatDeg: 8, curlDeg: 62, kneeDeg: 80, rules: ["SITUP_CHECK_2A", "SITUP_CHECK_2C"] },
    };
    expect(renderAudit(line, "en")).toMatch(/rule 2a[^;]*; rule 2c/);
    expect(renderAudit(line, "hi")).toMatch(/नियम 2a[^;]*; नियम 2c/);
  });
});

describe("senior review round 1: the report text of an unchecked rule never shows a raw token", () => {
  it("an incomplete-rep check that could not be done is named in words in both languages (not the token 'knees')", () => {
    const fr = gen({ seconds: 50 });
    for (const f of fr) f.elbowKnee = null;
    const { result } = run(fr);
    const line = result.audit.find(a => a.code === "REP_VALID_UNVERIFIED");
    expect(line?.params?.rules).toEqual(["SITUP_CHECK_INCOMPLETE"]);
    const en = renderAudit(/** @type {any} */ (line), "en"),
      hi = renderAudit(/** @type {any} */ (line), "hi");
    expect(en).toMatch(/elbows reached the knees/);
    expect(en).not.toMatch(/\bknees could not|, knees/);
    expect(hi).not.toMatch(/[A-Za-z]{3,}/);
    expect(hi).toMatch(/घुटन/);
  });
});

describe("senior review round 1: the heel-gap reason names the buttocks and keeps the decimal", () => {
  it("renders 30.4 cm as 30.4, with the buttocks (नितंब) and not the hip (कूल्हे), in English and Hindi", () => {
    const r = { code: "SITUP_HEEL_GAP", params: { gapCm: 30.4, limit: 30 } };
    const en = renderReason(r, "en"),
      hi = renderReason(r, "hi");
    expect(en).toContain("30.4");
    expect(en).toMatch(/buttocks/);
    expect(en).not.toMatch(/\bhip\b/i);
    expect(hi).toContain("30.4");
    expect(hi).toContain("नितंब");
    expect(hi).not.toContain("कूल्हे");
  });
});

describe("every new reason renders in both languages with all its numbers (no missing value, no raw placeholder)", () => {
  it("covers each reason a set can carry", () => {
    const fr = gen({ seconds: 50, wrist: null, heelSeen: false, floorY: null });
    fr.forEach((f, i) => {
      if (i % 2) f.postureOk = false;
    });
    const { result } = run(fr);
    const got = new Set(codes(result));
    for (const c of [
      "SITUP_2A_UNVERIFIED",
      "SITUP_2B_UNVERIFIED",
      "SITUP_2C_UNVERIFIED",
      "SITUP_HEEL_GAP_UNVERIFIED",
      "SITUP_FRAMES_MISSING",
    ])
      expect(got.has(c), c).toBe(true);
    const heel = run(gen({ seconds: 50, heelButtockPx: 170 })).result.reasons;
    for (const r of [...result.reasons, ...heel])
      for (const lang of /** @type {const} */ (["en", "hi"])) {
        const text = renderReason(r, lang);
        expect(text, r.code + " " + lang).not.toMatch(/\{|–|undefined|NaN/);
      }
  });
});

describe("the result is structured data: reasons are codes and numbers, never text", () => {
  it("keeps the unverified reasons as { code, params }", () => {
    const { result } = run(gen({ seconds: 50, wrist: null, heelSeen: false }));
    for (const r of result.reasons) {
      expect(typeof r.code).toBe("string");
      expect(JSON.stringify(r)).not.toMatch(/[a-z]{4,} [a-z]{4,}/);
    }
  });
  it("scoreSitUpFrames takes the scale and the thresholds, and is the same machine", () => {
    const fr = gen({ seconds: 50 });
    expect(scoreSitUpFrames(fr, 45, null, { scale: SCALE })).toEqual(run(fr).result);
  });
});

describe("curled-up posture keeps working through evalSitUps with the new fields", () => {
  it("the curled-up pose gives an elbow forward of the shoulder, along the direction of the knees", () => {
    const r = evalSitUps(pose(CURLED_UP), null, 720, 1280);
    if (!r.postureOk) throw new Error("the frame should be usable");
    expect(r.elbowFwd).toBeGreaterThan(0);
    const mirrored = evalSitUps(
      pose(CURLED_UP.map(([i, x, y]) => /** @type {[number, number, number]} */ ([i, 1 - x, y]))),
      null,
      720,
      1280,
    );
    if (!mirrored.postureOk) throw new Error("the frame should be usable");
    expect(mirrored.elbowFwd).toBeCloseTo(/** @type {number} */ (r.elbowFwd), 6);
  });
});
