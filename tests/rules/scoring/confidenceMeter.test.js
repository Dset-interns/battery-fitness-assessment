// The confidence meter (src/scoring/confidenceMeter.js) and its words on the screen (src/ui/parts/meterView.js).
// Numbers only.
import { describe, it, expect } from "vitest";
import {
  applyMeter,
  readMeter,
  proofShare,
  POINTS,
  NEEDS,
  ROWS,
  METER_GREEN_MIN,
  METER_AMBER_MIN,
  PROOF_AT_LIMIT,
} from "@src/scoring/confidenceMeter.js";
import { COST, NOT_COSTED } from "@src/scoring/confidenceCosts.js";
import { CATALOGUE } from "@src/scoring/reasons.js";
import { rejectionClass } from "@src/protocol/rejections.js";
import { meterHtml } from "@src/ui/parts/meterView.js";

/** Every proof a test needs, used this much. @param {string} key @param {number} [used] */
const proofs = (key, used = 0) => NEEDS[key].map(row => ({ row, used }));
/** @param {string} key @param {Record<string, any>} [o] */
const green = (key, o = {}) =>
  /** @type {any} */ ({
    valid: true,
    value: 40,
    unit: "cm",
    confidence: "GREEN",
    reasons: [],
    proof: proofs(key),
    audit: [],
    ...o,
  });

describe("the tables", () => {
  it("the points of every test add up to 100, over the same six rows", () => {
    for (const [k, p] of Object.entries(POINTS)) {
      expect(Object.keys(p), k).toEqual([...ROWS]);
      expect(
        Object.values(p).reduce((a, b) => a + b, 0),
        k,
      ).toBe(100);
    }
    expect(Object.keys(NEEDS).sort()).toEqual(Object.keys(POINTS).sort());
  });
  it("every amber reason of the catalogue has a cost or is named as free: a new reason cannot be forgotten", () => {
    const missing = Object.entries(CATALOGUE)
      .filter(([, e]) => e.kind === "reason")
      .map(([c]) => c)
      .filter(c => !COST[c] && !NOT_COSTED.includes(c));
    expect(missing).toEqual([]);
    for (const c of [...Object.keys(COST), ...NOT_COSTED]) expect(CATALOGUE[c], c).toBeTruthy();
  });
});

describe("green has to be earned", () => {
  it("everything checked and nothing against it: green, 100 points, the proofs are not stored", () => {
    for (const k of Object.keys(POINTS)) {
      const r = applyMeter(green(k), k);
      expect([k, r.confidence, r.meter.score]).toEqual([k, "GREEN", 100]);
      expect(r).not.toHaveProperty("proof");
    }
  });
  it("a check that was not done is never a pass: amber, no points for that row, and the reason names it", () => {
    for (const k of Object.keys(POINTS))
      for (const row of NEEDS[k]) {
        const r = applyMeter(green(k, { proof: proofs(k).filter(p => p.row !== row) }), k);
        expect([k, row, r.confidence]).toEqual([k, row, "AMBER"]);
        expect(r.reasons.map((/** @type {any} */ x) => x.code)).toContain("CHECK_NOT_DONE");
        expect(r.meter.rows.find((/** @type {any} */ x) => x.id === row).got).toBe(0);
      }
  });
  it("many readings close to their limits are amber with the points as the reason, though each one alone passed", () => {
    const r = applyMeter(
      green("sprint_30m", {
        proof: [
          { row: "seen", used: 1 },
          { row: "second", used: 1 },
        ],
      }),
      "sprint_30m",
    );
    expect(r.meter.score).toBeLessThan(METER_GREEN_MIN);
    expect(r.confidence).toBe("AMBER");
    expect(r.reasons.map((/** @type {any} */ x) => x.code)).toEqual(["CONFIDENCE_SCORE"]);
  });
  it("a jump close to its limits says what happened and what to do next time, the biggest loss first, then the points (Sinan's jump of 28 Dec 2026: 23.2 cm, 80 points)", () => {
    const feet = { code: "VJ_NEAR_FEET_MORE", params: { handCm: 23.2, feetCm: 34.4 } },
      spot = { code: "VJ_NEAR_SPOT", params: { cm: 1.7, maxCm: 2 } };
    const proof = [
        { row: "rules", used: 1.7 / 2, why: spot },
        { row: "second", used: 0.93, why: feet },
        { row: "second", used: 0, why: { code: "VJ_NEAR_ARM" } },
      ],
      r = applyMeter(green("vertical_jump", { proof }), "vertical_jump");
    expect(r.meter.score).toBe(80);
    expect(r.confidence).toBe("AMBER");
    expect(r.reasons.map((/** @type {any} */ x) => x.code)).toEqual([
      "VJ_NEAR_FEET_MORE",
      "VJ_NEAR_SPOT",
      "CONFIDENCE_SCORE",
    ]);
    for (const lang of ["en", "hi"]) {
      const h = meterHtml({
        lang,
        testKey: "vertical_jump",
        meter: r.meter,
        confidence: r.confidence,
        reasons: r.reasons,
        saidAbove: true,
      });
      expect(h).toMatch(lang === "en" ? /feet rose 34 cm but the hand only 23 cm.*Next time/ : /अगली बार/);
      expect(h).not.toMatch(/Close to the limit|सीमा के पास|km-whys/);
    }
    expect(
      applyMeter(
        green("vertical_jump", {
          proof: [
            { row: "rules", used: 0.7, why: spot },
            { row: "second", used: 0, why: feet },
          ],
        }),
        "vertical_jump",
      ),
    ).toMatchObject({ confidence: "GREEN", reasons: [] }); // green stays green, without a complaint
  });
  it("it never lifts an amber result to green, whatever the points", () => {
    expect(
      applyMeter(green("sprint_30m", { confidence: "AMBER", reasons: [{ code: "SHORT_CLIP" }] }), "sprint_30m")
        .confidence,
    ).toBe("AMBER");
  });
  it("under the lower limit nothing is saved; it is a technical reject, so no attempt is used, and the points stay to be read", () => {
    const reasons = [
      "NO_TAPE_REFERENCE_AGE",
      "VJ_STANDING_REACH_UNSURE",
      "VJ_MOVED_UNSURE",
      "CROSS_CHECK_DISAGREE",
    ].map(code => ({ code }));
    const r = applyMeter(green("vertical_jump", { confidence: "AMBER", reasons }), "vertical_jump");
    expect(r.meter.score).toBeLessThan(METER_AMBER_MIN);
    expect([r.valid, r.value, r.confidence, r.reasons[0].code, r.meter.value]).toEqual([
      false,
      null,
      "RED",
      "CONFIDENCE_LOW",
      40,
    ]);
    expect(rejectionClass("CONFIDENCE_LOW").class).toBe("technical");
  });
  it("a refused attempt, no result, and a test without a meter come back as they were", () => {
    const no = /** @type {any} */ ({ valid: false, value: null, reasons: [{ code: "VJ_NO_JUMP" }] }),
      kg = green("height");
    expect(applyMeter(no, "vertical_jump")).toBe(no);
    expect(applyMeter(null, "height")).toBeNull();
    expect(applyMeter(kg, "weight")).toBe(kg);
  });
  it("a proof costs nothing up to half its limit, half the row at the limit, everything when it is not a number", () => {
    expect([proofShare(0), proofShare(0.5), proofShare(-0.5), proofShare(1), proofShare(5), proofShare(NaN)]).toEqual([
      1,
      1,
      1,
      PROOF_AT_LIMIT,
      PROOF_AT_LIMIT,
      0,
    ]);
    expect(
      /** @type {any} */ (
        readMeter("height", {
          proof: [
            { row: "phone", used: 0 },
            { row: "second", used: 0 },
            { row: "second", used: 1 },
          ],
        })
      ).rows.find((/** @type {any} */ x) => x.id === "second").got,
    ).toBe(10);
  });
  it("an unknown reason takes all points of the rules row: fail closed", () => {
    expect(
      /** @type {any} */ (readMeter("height", { proof: proofs("height"), reasons: [{ code: "SOMETHING_NEW" }] })).score,
    ).toBe(90);
  });
});

describe("the words on the screen", () => {
  const show = (/** @type {any} */ r, lang = "en") =>
    meterHtml({ lang, testKey: "vertical_jump", meter: r.meter, confidence: r.confidence, reasons: r.reasons });
  it("green, amber and not saved each say why, in both languages, and that points are not accuracy", () => {
    const g = applyMeter(green("vertical_jump"), "vertical_jump"),
      a = applyMeter(
        green("vertical_jump", { confidence: "AMBER", reasons: [{ code: "VJ_ARM_LENGTH", params: { cm: 8 } }] }),
        "vertical_jump",
      );
    expect(show(g)).toContain("100 of 100 points");
    expect(show(g)).toContain("km-g");
    expect(show(g)).toContain("They do not say how many centimetres");
    expect(show(a)).toContain("Amber:");
    expect(show(a)).toContain("8 cm longer or shorter");
    expect(show(a, "hi")).toContain("एम्बर");
    expect(show(a, "hi")).not.toMatch(/Amber|Ruler|Second/);
  });
  it("a row that could not be checked says so", () => {
    expect(show(applyMeter(green("vertical_jump", { proof: [{ row: "rules", used: 0 }] }), "vertical_jump"))).toContain(
      "Could not be checked",
    );
  });
  it("nothing is shown for a result without a meter", () => {
    expect(meterHtml({ lang: "en", testKey: "weight", meter: undefined, confidence: "GREEN" })).toBe("");
  });
});
