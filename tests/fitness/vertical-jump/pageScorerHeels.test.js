// The Standing Vertical Jump through the page's scorer and live evaluator: heels down at the standing reach (KHOJ
// Test 4: "touch the marked
// scale ... without raising heels") and the stretched arm ("dominant arm raised and stretched completely above the
// head"). Every check that
// cannot be done caps the result at amber with a reason. Synthetic frames and landmarks only; no footage.
import { describe, it, expect, beforeAll } from "vitest";
import { loadLegacy, tEn, moduleGlobals } from "../../helpers/legacy.js";
import { jumpFrames, pose } from "../../helpers/gen.js";
import { renderReason } from "@src/scoring/reasons.js";
import { rejectionClass, attemptUsesSlot } from "@src/protocol/rejections.js";

const NOW = 1_800_000_000_000;
const TEST = { key: "vertical_jump", number: 4, attempts: 3, unit: "cm", mode: "AI" };
const ATH = { id: 1, age: 16, gender: "M" };
const CALIB = { cmPerPx: 0.25, method: "tape", frameW: 720, frameH: 1280, at: NOW - 1000 };
/** @type {ReturnType<typeof loadLegacy>} */
let L;
/**
 * The same page code with the profile switch for the heel check turned off (no profile today does; this is the
 * gate). @type {ReturnType<typeof loadLegacy>}
 */
let LOff;
beforeAll(async () => {
  const g = await moduleGlobals();
  L = loadLegacy({
    ...g,
    t: tEn,
    Date: { now: () => NOW },
    state: { lang: "en", athletes: [], results: {}, calib: {} },
  });
  LOff = loadLegacy({
    ...g,
    jumpRules: () => ({ ...g.jumpRules(), verticalHeelsDownChecked: false }),
    t: tEn,
    Date: { now: () => NOW },
    state: { lang: "en", athletes: [], results: {}, calib: {} },
  });
});
/** Two jumps in one recording: the first with `first` options, the second (later in time) with `second`. */
const twoJumps = (/** @type {Record<string, unknown>} */ first, /** @type {Record<string, unknown>} */ second) => {
  const a = jumpFrames(first),
    b = jumpFrames(second),
    off = /** @type {number} */ (a[a.length - 1].t) + 1000 / 30;
  return [...a, ...b.map(f => ({ ...f, t: /** @type {number} */ (f.t) + off }))];
};
const score = (/** @type {Record<string, unknown>} */ o = {}, /** @type {any} */ calib = CALIB) =>
  L.computeAttemptResult(TEST, ATH, jumpFrames(o), 30, calib);
const codes = (/** @type {any} */ r) => r.reasons.map((/** @type {{code: string}} */ x) => x.code);

describe('KHOJ Test 4: "touch the marked scale on the wall with the tip of the middle finger without raising heels"', () => {
  it("heels flat at the standing reach: green, no heel reason", () => {
    const r = score();
    expect([r.valid, r.confidence, codes(r)]).toEqual([true, "GREEN", []]);
  });
  it("heels clearly raised at the standing reach (10 cm, over the 4 cm allowed): rejected, VJ_HEELS_RAISED with the height, nothing is scored", () => {
    const r = score({ heelRaiseCm: 10 });
    expect([r.valid, r.value, r.confidence, r.rejectKind, codes(r)]).toEqual([
      false,
      null,
      "RED",
      "nothing",
      ["VJ_HEELS_RAISED"],
    ]);
    expect(r.reasons[0].params).toEqual({ cm: 10, maxCm: 4 });
  });
  it("a heel raise within the allowance is not rejected (3.5 cm: green, no reason)", () => {
    const r = score({ heelRaiseCm: 3.5 });
    expect([r.valid, r.confidence, codes(r)]).toEqual([true, "GREEN", []]);
  });
  it("heels raised and the ankle lifted with them (a real tip-toe): rejected VJ_HEELS_RAISED, not 'no standing reach' (senior review M1, owner decision 9 Dec)", () => {
    const r = score({ heelRaiseCm: 10, ankleLiftsWithHeels: true });
    expect([r.valid, codes(r)]).toEqual([false, ["VJ_HEELS_RAISED"]]);
  });
  it("two jumps in one recording: the one with raised heels is skipped when the other has heels down, and the score is the one that counts", () => {
    const base = score().value,
      r = L.computeAttemptResult(TEST, ATH, twoJumps({ heelRaiseCm: 10, flightSec: 0.6 }, {}), 30, CALIB);
    expect([r.valid, r.confidence, codes(r), r.value]).toEqual([true, "GREEN", [], base]);
  });
  it("two jumps, both with raised heels: rejected with the larger raise of the two", () => {
    const r = L.computeAttemptResult(TEST, ATH, twoJumps({ heelRaiseCm: 7 }, { heelRaiseCm: 12 }), 30, CALIB);
    expect([r.valid, codes(r)]).toEqual([false, ["VJ_HEELS_RAISED"]]);
    expect(r.reasons[0].params).toEqual({ cm: 12, maxCm: 4 });
  });
  it("with the profile's heel check off, raised heels are neither rejected nor amber (the gate)", () => {
    const r = LOff.computeAttemptResult(TEST, ATH, jumpFrames({ heelRaiseCm: 10 }), 30, CALIB);
    expect([r.valid, r.confidence, codes(r)]).toEqual([true, "GREEN", []]);
  });
  it("the heel rejection is technical, so it uses no attempt (the owner decided so; a foul would use one)", () => {
    expect(rejectionClass("VJ_HEELS_RAISED")).toEqual({ class: "technical", known: true });
    expect(rejectionClass("VJ_RUNUP").class).toBe("athlete_foul");
    expect(attemptUsesSlot(score({ heelRaiseCm: 10 }))).toBe(false);
  });
  it("ankles up at the standing reach and the heels not seen: amber VJ_HEELS_NOT_SEEN, still not a foul", () => {
    const r = score({ heelRaiseCm: 10, ankleLiftsWithHeels: true, heelsSeen: false });
    expect([r.valid, r.confidence, codes(r)]).toEqual([true, "AMBER", ["VJ_HEELS_NOT_SEEN"]]);
  });
  it("ankles 8 cm up at the standing reach with a heel reading of 'down' is not trusted: amber, not green", () => {
    const r = score({ heelRaiseCm: 1, ankleLiftsWithHeels: 8 });
    expect([r.valid, r.confidence]).toEqual([true, "AMBER"]);
  });
  it("the heels rising in the jump itself is not a raised heel (a jump lifts them)", () => {
    expect(codes(score({ heelRaiseCm: 1 }))).toEqual([]);
  });
  it("can't verify: the heel landmarks not seen at the standing reach is amber with VJ_HEELS_NOT_SEEN, never a silent pass", () => {
    const r = score({ heelsSeen: false });
    expect([r.valid, r.confidence, codes(r)]).toEqual([true, "AMBER", ["VJ_HEELS_NOT_SEEN"]]);
  });
  it("frames from an older build that carry no heel reading are treated the same way", () => {
    const fr = jumpFrames({}).map(f => {
      const rest = /** @type {Record<string, unknown>} */ ({ ...f });
      delete rest.heelRaisePx;
      delete rest.elbowSeen;
      return rest;
    });
    expect(codes(L.computeAttemptResult(TEST, ATH, fr, 30, CALIB))).toEqual([
      "VJ_HEELS_NOT_SEEN",
      "VJ_ARM_NOT_VERIFIED",
    ]);
  });
  it("a rejection for raised heels comes even with no scale reference (the raise is measured against the athlete's height then)", () => {
    expect(codes(score({ heelRaiseCm: 10 }, null))).toEqual(["VJ_HEELS_RAISED"]);
  });
});

describe('KHOJ Test 4: "dominant arm raised and stretched completely above the head": an elbow that is not seen is not taken as straight', () => {
  it("elbow not visible during the standing reach: the score stands, amber, VJ_ARM_NOT_VERIFIED", () => {
    const r = score({ elbowSeen: false });
    expect([r.valid, r.confidence, codes(r)]).toEqual([true, "AMBER", ["VJ_ARM_NOT_VERIFIED"]]);
  });
});

describe("the new reasons read in English and Hindi", () => {
  it("each carries its numbers and has Devanagari text", () => {
    /** @type {Array<[string, Record<string, unknown>]>} */
    const items = [
      ["VJ_HEELS_RAISED", { cm: 7.2, maxCm: 4 }],
      ["VJ_HEELS_NOT_SEEN", {}],
      ["VJ_ARM_NOT_VERIFIED", {}],
    ];
    expect(renderReason({ code: "VJ_HEELS_RAISED", params: { cm: 7.2, maxCm: 4 } }, "en")).toContain(
      "Keep heels down for the standing reach",
    );
    expect(renderReason({ code: "VJ_HEELS_RAISED", params: { cm: 7.2, maxCm: 4 } }, "hi")).toContain(
      "स्टैंडिंग रीच के दौरान एड़ियाँ ज़मीन पर रखें",
    );
    for (const [code, params] of items) {
      expect(renderReason({ code, params }, "en"), code).not.toMatch(/\{|undefined|NaN/);
      expect(renderReason({ code, params }, "hi"), code).toMatch(/[ऀ-ॿ]/);
    }
    expect(renderReason({ code: "VJ_HEELS_RAISED", params: { cm: 7.2, maxCm: 4 } }, "en")).toContain("7.2");
  });
});

describe("the live evaluator reads the heels and the elbow of the raised arm (synthetic landmarks)", () => {
  // Side-on person, right arm raised; heel y is the variable. y grows downward, 720 x 1280.
  const person = (
    /** @type {{heelY?: number, heelVis?: boolean, elbowVis?: boolean}} */ {
      heelY = 0.9,
      heelVis = true,
      elbowVis = true,
    } = {},
  ) => {
    const lm = pose([
      [11, 0.5, 0.3],
      [12, 0.52, 0.3],
      [23, 0.5, 0.52],
      [24, 0.51, 0.52],
      [25, 0.5, 0.7],
      [26, 0.505, 0.7],
      [27, 0.5, 0.88],
      [28, 0.505, 0.88],
      [16, 0.52, 0.1],
      [20, 0.52, 0.07],
      [15, 0.45, 0.45],
      [19, 0.45, 0.5],
      [31, 0.56, 0.905],
      [32, 0.565, 0.905],
      [29, 0.48, heelY],
      [30, 0.485, heelY],
    ]);
    if (elbowVis) lm[14] = { x: 0.52, y: 0.2, visibility: 0.95 };
    if (!heelVis) {
      lm[29].visibility = 0.05;
      lm[30].visibility = 0.05;
    }
    return lm;
  };
  const ev = (/** @type {any} */ lm) => L.evaluateLiveFrame("vertical_jump", lm, null, 720, 1280, null, ATH, null);
  it("a flat foot: the heels are about 6 px above the toes", () => {
    const e = ev(person());
    expect([e.postureOk, e.heelRaisePx]).toEqual([true, expect.closeTo(0.005 * 1280, 3)]);
  });
  it("heels on the toes: about 58 px above them", () => {
    expect(ev(person({ heelY: 0.86 })).heelRaisePx).toBeCloseTo(0.045 * 1280, 3);
  });
  it("heel landmarks not visible: no reading (null), not zero", () => {
    expect(ev(person({ heelVis: false })).heelRaisePx).toBeNull();
  });
  it("the elbow visible is flagged seen; hidden it is flagged not seen and the arm is still read (the score needs it)", () => {
    expect([ev(person()).elbowSeen, ev(person()).armUp]).toEqual([true, true]);
    expect([ev(person({ elbowVis: false })).elbowSeen, ev(person({ elbowVis: false })).armUp]).toEqual([false, true]);
  });
});
