// The Standing Vertical Jump through the page's scorer, on synthetic jumps with a known answer (KHOJ Test 4, ruling
// C21).
// A jump with flight time T rises g T^2 / 8: 0.5 s is 30.7 cm. No camera, no footage.
import { describe, it, expect, beforeAll } from "vitest";
import { loadLegacy, tEn, moduleGlobals } from "../../helpers/legacy.js";
import { jumpFrames } from "../../helpers/gen.js";

const NOW = 1_800_000_000_000;
const TEST = { key: "vertical_jump", number: 4, attempts: 3, unit: "cm", mode: "AI" };
const ATH = { id: 1, age: 16, gender: "M" };
const CALIB = { cmPerPx: 0.25, method: "tape", frameW: 720, frameH: 1280, at: NOW - 1000 };
/** @type {ReturnType<typeof loadLegacy>} */
let L;
beforeAll(async () => {
  L = loadLegacy({
    ...(await moduleGlobals()),
    t: tEn,
    Date: { now: () => NOW },
    state: { lang: "en", athletes: [], results: {}, calib: {} },
  });
});
const score = (o = {}, calib = CALIB) => L.computeAttemptResult(TEST, ATH, jumpFrames(o), 30, calib);

describe("score = jump reach minus standing reach", () => {
  it("a 0.5 s flight scores about 30.7 cm, within 2 cm, rated green with a reference and a side-on stance", () => {
    const r = score();
    expect(r.valid).toBe(true);
    expect(Math.abs(r.value - 30.7)).toBeLessThan(2);
    expect(r.confidence).toBe("GREEN");
  });
  it("a longer flight scores more: 0.6 s is about 44 cm", () => {
    expect(Math.abs(score({ flightSec: 0.6 }).value - 44.2)).toBeLessThan(2.5);
  });
  it("an arm that stretches 5 cm more than the body's own rise adds about 5 cm to the score", () => {
    const base = score().value,
      more = score({ reachExtraCm: 5 }).value;
    expect(more - base).toBeGreaterThan(3.5);
    expect(more - base).toBeLessThan(6.5);
  });
  it("the scale matters: the same pixels at 0.30 cm per pixel score 20 percent more", () => {
    const a = L.computeAttemptResult(TEST, ATH, jumpFrames({ cmPerPx: 0.25 }), 30, CALIB).value;
    const b = L.computeAttemptResult(TEST, ATH, jumpFrames({ cmPerPx: 0.25 }), 30, { ...CALIB, cmPerPx: 0.3 }).value;
    expect(b / a).toBeCloseTo(1.2, 1);
  });
});

describe("the standing reach is held for 1 s, as the screen says", () => {
  it("an arm raised for 2 s before the dip is a standing reach", () => {
    expect(score({ armUpSec: 2 }).valid).toBe(true);
  });
  it("an arm raised for only 0.3 s before the dip (0.65 s in all) is not: standing reach not recorded", () => {
    const r = score({ armUpSec: 0.3 });
    expect([r.valid, r.reasons.map((/** @type {{code: string}} */ x) => x.code), r.rejectKind]).toEqual([
      false,
      ["VJ_NO_STANDING_REACH"],
      "nothing",
    ]);
  });
  it("an arm never raised is the same failure", () => {
    expect(score({ armUpSec: 0 }).valid).toBe(false);
  });
});

describe("side-on to the wall", () => {
  it("a person facing the camera (shoulder ratio 0.9) keeps the score but is rated amber, and the result says why", () => {
    const r = score({ shoulderRatio: 0.9 });
    expect([r.valid, r.confidence]).toEqual([true, "AMBER"]);
    expect(r.reasons.map((/** @type {{code: string}} */ x) => x.code)).toContain("NOT_SIDE_ON");
  });
  it("a frame set with no shoulder reading claims nothing about the stance", () => {
    const fr = jumpFrames({}).map(f => {
      const rest = /** @type {Partial<typeof f>} */ ({ ...f });
      delete rest.shoulderRatio;
      return rest;
    });
    expect(L.computeAttemptResult(TEST, ATH, fr, 30, CALIB).confidence).toBe("GREEN");
  });
});

describe("the scale reference decides green", () => {
  it("with no reference the scale comes from the athlete's height and the result is amber", () => {
    const r = L.computeAttemptResult(TEST, ATH, jumpFrames({}), 30, null);
    expect(r.confidence).toBe("AMBER");
    expect(r.reasons.map((/** @type {{code: string}} */ x) => x.code)).toEqual(["NO_TAPE_REFERENCE_AGE"]); // KI-006: the jump without a tape says why
    expect(r.reasons[0].params.cm).toBeGreaterThan(100);
  });
});

describe("things that are not a vertical jump", () => {
  it("no knee bend before take-off: the jump is scored and amber with VJ_NO_DIP_SEEN (the handbook asks for no countermovement)", () => {
    const r = score({ dipCm: 0 });
    expect([r.valid, r.reasons[0].code]).toEqual([true, "VJ_NO_DIP_SEEN"]);
  });
  it("drifting 40 cm sideways is a foul (jump from the spot)", () => {
    expect(score({ driftCm: 40 }).reasons[0].code).toBe("VJ_RUNUP");
  });
  it("standing still scores nothing", () => {
    const r = score({ flightSec: 0.0, dipCm: 0 });
    expect(r.valid).toBe(false);
  });
});
