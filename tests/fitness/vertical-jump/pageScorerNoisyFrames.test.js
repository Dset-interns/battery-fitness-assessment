// Standing Vertical Jump, rule 2a (owner, 11 Dec 2026): no rule may reject an attempt on a single noisy frame; a rule
// reads sustained evidence
// (a share, a low percentile, a minimum duration, a bridged dropout), and when it is unsure the result is AMBER with
// a reason, never a foul that
// uses an attempt. Through the page's scorer on synthetic frames with a known answer; no footage. Job B of the
// reject-rule fixes (docs/history/REJECT_RULES.md V1, V2, V3, V5).
import { describe, it, expect, beforeAll } from "vitest";
import { loadLegacy, tEn, moduleGlobals } from "../../helpers/legacy.js";
import { jumpFrames } from "../../helpers/gen.js";
import { renderReason } from "@src/scoring/reasons.js";
import { rejectionClass, attemptUsesSlot } from "@src/protocol/rejections.js";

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
const run = (/** @type {any[]} */ frames) => L.computeAttemptResult(TEST, ATH, frames, 30, CALIB);
const score = (o = {}) => run(jumpFrames(o));
const codes = (/** @type {any} */ r) => r.reasons.map((/** @type {{code: string}} */ x) => x.code);

describe('V3: KHOJ Test 4 says "jump for maximum vertical height with forceful extension of knees and arm swing" and "from the spot"; it says nothing about a knee dip', () => {
  it("a straight-up jump with no knee dip is valid, AMBER with VJ_NO_DIP_SEEN, and scores the same as the same jump with a dip", () => {
    const withDip = score(),
      noDip = score({ dipCm: 0 });
    expect([noDip.valid, noDip.confidence, codes(noDip)]).toEqual([true, "AMBER", ["VJ_NO_DIP_SEEN"]]);
    expect(noDip.value).toBe(withDip.value);
    expect([withDip.confidence, codes(withDip)]).toEqual(["GREEN", []]);
  });
  it("a 3 cm dip (under the 4 cm the page used to demand) is scored and AMBER, not refused", () => {
    const r = score({ dipCm: 3 });
    expect([r.valid, r.confidence, codes(r)]).toEqual([true, "AMBER", ["VJ_NO_DIP_SEEN"]]);
  });
  it("the reason is not a rejection and has English and Hindi text", () => {
    expect(rejectionClass("VJ_NO_DIP_SEEN").known).toBe(false);
    const en = renderReason({ code: "VJ_NO_DIP_SEEN" }, "en"),
      hi = renderReason({ code: "VJ_NO_DIP_SEEN" }, "hi");
    expect(en.length).toBeGreaterThan(10);
    expect(/[ऀ-ॿ]/.test(hi)).toBe(true);
  });
  it("a recording with no airborne frame at all is still a technical rejection that uses no attempt", () => {
    const r = score({ flightSec: 0.0, dipCm: 0 });
    expect([r.valid, codes(r)]).toEqual([false, ["VJ_NO_JUMP"]]);
    expect(rejectionClass("VJ_NO_JUMP").class).toBe("technical");
    expect(rejectionClass("VJ_NO_TAKEOFF").class).toBe("technical");
    expect(attemptUsesSlot(r)).toBe(false);
  });
});

describe('V5: "keeping the dominant arm raised and stretched completely above the head ... touch the marked scale ... with the tip of the middle finger"', () => {
  /**
   * Frames of a jump whose arm goes up at 1.5 s (armUpSec 2.35 before the 3.85 s take-off); `edit(frame, k)`
   * changes the frames of the hold.
   */
  const hold = (/** @type {(f: any, k: number) => any} */ edit, o = {}) =>
    jumpFrames({ armUpSec: 2.35, ...o }).map((f, k) => (f.t >= 1500 && f.t < 3850 ? edit(f, k) : f));
  const lost = (/** @type {any} */ f) => ({ ...f, armUp: false, tipY: null });
  it("a hold with 2 dropout frames in 30 is found: valid, green", () => {
    const r = run(jumpFrames({ armUpSec: 0.7 }).map((f, k) => ([96, 106].includes(k) ? lost(f) : f)));
    expect([r.valid, r.confidence, codes(r)]).toEqual([true, "GREEN", []]);
  });
  it("a hold with 5 scattered bad frames in 30 (17 percent) still passes at 0.8", () => {
    const bad = [94, 99, 104, 108, 112]; // frame numbers inside the 31-frame hold (84 to 114)
    const r = run(jumpFrames({ armUpSec: 0.7 }).map((f, k) => (bad.includes(k) ? lost(f) : f)));
    expect([r.valid, r.confidence, codes(r)]).toEqual([true, "GREEN", []]);
  });
  it("the arm up in 70 percent of the frames with a jittering fingertip: AMBER VJ_STANDING_REACH_UNSURE, scored, not a foul", () => {
    const r = run(hold((f, k) => (k % 10 < 3 ? lost(f) : { ...f, tipY: f.tipY + (((k * 7) % 5) - 2) * 5 })));
    expect([r.valid, r.confidence, codes(r)]).toEqual([true, "AMBER", ["VJ_STANDING_REACH_UNSURE"]]);
    expect(Math.abs(r.value - 30.7)).toBeLessThan(5);
    expect(attemptUsesSlot(r)).toBe(true);
  });
  it("the arm never up gives VJ_NO_STANDING_REACH, a technical rejection that uses no attempt", () => {
    const r = score({ armUpSec: 0 });
    expect([r.valid, codes(r), r.rejectKind]).toEqual([false, ["VJ_NO_STANDING_REACH"], "nothing"]);
    expect(rejectionClass("VJ_NO_STANDING_REACH").class).toBe("technical");
  });
  it("VJ_STANDING_REACH_UNSURE is an amber reason with English and Hindi, not a rejection", () => {
    expect(rejectionClass("VJ_STANDING_REACH_UNSURE").known).toBe(false);
    expect(renderReason({ code: "VJ_STANDING_REACH_UNSURE" }, "en").length).toBeGreaterThan(10);
    expect(/[ऀ-ॿ]/.test(renderReason({ code: "VJ_STANDING_REACH_UNSURE" }, "hi"))).toBe(true);
  });
});

describe('V2: KHOJ Test 4, "He/she should jump from the spot without shuffling of feet and approach steps" (walking toward the camera changes the body size)', () => {
  const sized = (/** @type {(t: number) => number} */ f) =>
    jumpFrames({}).map(fr => ({ ...fr, shToFootPx: 550 * f(fr.t) }));
  it("one frame with a body size 45 percent larger (a bad pose frame) after landing is no foul: green", () => {
    const spike = sized(t => (Math.abs(t - 6000) < 17 ? 1.45 : 1));
    const r = run(spike);
    expect([r.valid, r.confidence, codes(r)]).toEqual([true, "GREEN", []]);
  });
  it("a sustained 25 percent change after landing is VJ_MOVED_TOWARD_CAMERA, a technical rejection that uses no attempt", () => {
    const r = run(sized(t => (t > 4400 ? 1.25 : 1)));
    expect([r.valid, codes(r), r.rejectKind]).toEqual([false, ["VJ_MOVED_TOWARD_CAMERA"], "nothing"]);
    expect(attemptUsesSlot(r)).toBe(false);
  });
  it("a sustained 15 percent change is scored and AMBER with VJ_SIZE_CHANGED_UNSURE and the percent", () => {
    const r = run(sized(t => (t > 4400 ? 1.15 : 1)));
    expect([r.valid, r.confidence, codes(r)]).toEqual([true, "AMBER", ["VJ_SIZE_CHANGED_UNSURE"]]);
    expect(r.reasons[0].params.pct).toBeGreaterThan(14.9);
    expect(r.reasons[0].params.pct).toBeLessThan(15.2);
    expect(renderReason(r.reasons[0], "en")).toMatch(/15/);
    expect(/[ऀ-ॿ]/.test(renderReason(r.reasons[0], "hi"))).toBe(true);
    expect(rejectionClass("VJ_SIZE_CHANGED_UNSURE").known).toBe(false);
  });
});

describe("V1: the phone moved (technical), read as a change of the median tilt before take-off to after landing", () => {
  const tilted = (/** @type {(t: number) => {pitch: number, roll: number}} */ f) =>
    jumpFrames({}).map(fr => ({ ...fr, ori: f(fr.t) }));
  it("a step of the tilt of 9 degrees at take-off that stays is VJ_PHONE_MOVED, technical, no attempt used", () => {
    const r = run(tilted(t => ({ pitch: t > 3800 ? 9 : 0, roll: 0 })));
    expect([r.valid, codes(r)]).toEqual([false, ["VJ_PHONE_MOVED"]]);
    expect(attemptUsesSlot(r)).toBe(false);
  });
  it("a jolt of 9 degrees during the flight and the landing that settles back to the same tilt is not a phone move: scored, green", () => {
    const r = run(tilted(t => ({ pitch: t > 3800 && t < 4600 ? 9 : 0, roll: t > 3800 && t < 4600 ? -7 : 0 })));
    expect([r.valid, r.confidence, codes(r)]).toEqual([true, "GREEN", []]);
  });
  it("a shift of 3 degrees (under the 4 degree limit) is fine", () => {
    const r = run(tilted(t => ({ pitch: t > 3800 ? 3 : 0, roll: 0 })));
    expect([r.valid, codes(r)]).toEqual([true, []]);
  });
});
