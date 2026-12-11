// Standing Vertical Jump, rule 2a (owner, 11 Dec 2026): no rule may reject an attempt on a single noisy frame; a rule reads sustained evidence
// (a share, a low percentile, a minimum duration, a bridged dropout), and when it is unsure the result is AMBER with a reason, never a foul that
// uses an attempt. Through the page's scorer on synthetic frames with a known answer; no footage. Job B of the reject-rule fixes (docs/audit/REJECT_RULES.md V1, V2, V3, V5).
import { describe, it, expect, beforeAll } from "vitest";
import { loadLegacy, tEn, moduleGlobals } from "./helpers/legacy.js";
import { jumpFrames } from "./helpers/gen.js";
import { renderReason } from "@src/core/reasons.js";
import { rejectionClass, attemptUsesSlot } from "@src/protocol/rejections.js";

const NOW = 1_800_000_000_000;
const TEST = { key: "vertical_jump", number: 4, attempts: 3, unit: "cm", mode: "AI" };
const ATH = { id: 1, age: 16, gender: "M" };
const CALIB = { cmPerPx: 0.25, method: "tape", frameW: 720, frameH: 1280, at: NOW - 1000 };
/** @type {ReturnType<typeof loadLegacy>} */
let L;
beforeAll(async () => { L = loadLegacy({ ...(await moduleGlobals()), t: tEn, Date: { now: () => NOW }, state: { lang: "en", athletes: [], results: {}, calib: {} } }); });
const run = (/** @type {any[]} */ frames) => L.computeAttemptResult(TEST, ATH, frames, 30, CALIB);
const score = (o = {}) => run(jumpFrames(o));
const codes = (/** @type {any} */ r) => r.reasons.map((/** @type {{code: string}} */ x) => x.code);

describe('V3: KHOJ Test 4 says "jump for maximum vertical height with forceful extension of knees and arm swing" and "from the spot"; it says nothing about a knee dip', () => {
  it("a straight-up jump with no knee dip is valid, AMBER with VJ_NO_DIP_SEEN, and scores the same as the same jump with a dip", () => {
    const withDip = score(), noDip = score({ dipCm: 0 });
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
    const en = renderReason({ code: "VJ_NO_DIP_SEEN" }, "en"), hi = renderReason({ code: "VJ_NO_DIP_SEEN" }, "hi");
    expect(en.length).toBeGreaterThan(10); expect(/[ऀ-ॿ]/.test(hi)).toBe(true);
  });
  it("a recording with no airborne frame at all is still a technical rejection that uses no attempt", () => {
    const r = score({ flightSec: 0.0, dipCm: 0 });
    expect([r.valid, codes(r)]).toEqual([false, ["VJ_NO_JUMP"]]);
    expect(rejectionClass("VJ_NO_JUMP").class).toBe("technical");
    expect(rejectionClass("VJ_NO_TAKEOFF").class).toBe("technical");
    expect(attemptUsesSlot(r)).toBe(false);
  });
});
