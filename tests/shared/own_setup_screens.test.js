// The set-up screens of the broad jump and of sit and reach: every control of the older page is there, and a missing scale or line is said in plain words.
import { describe, it, expect } from "vitest";
import { bjumpSetupHtml } from "@src/tests/bjump/bjumpSetup.js";
import { reachSetupHtml, reachSetupWords } from "@src/tests/reach/reachSetup.js";

describe("the controls", () => {
  it("broad jump: the lines, the scale choice, the A4 sheet, the check and the reset", () => { const h = bjumpSetupHtml("en", "a4"); for (const id of ["bjLines", "btnCalTap", "bjScaleSum", "bjScaleSeg", "bjScaleLong", "btnCalCheck", "btnSprintReset", "hsDone"]) expect(h).toContain(`id="${id}"`); expect(h).toMatch(/data-bjs="a4" aria-pressed="true"/); });
  it("sit and reach: the scale, the tape mark, the V position box and the check", () => { const h = reachSetupHtml("en", { heelLineCm: 23, boxZeroCm: 22.5 }); for (const id of ["btnCalTap", "inpBoxZero", "chkSrSetup", "btnCalCheck", "hsDone"]) expect(h).toContain(`id="${id}"`); expect(h).toContain('value="22.5"'); expect(h).toMatch(/V position.*30 cm apart.*shoes off/); });
});
describe("sit and reach: the scale", () => {
  const st = (/** @type {any} */ o) => /** @type {any} */ ({ rows: {}, old: false, heightCm: null, declNeeded: false, ready: true, ...o });
  it("says what is used instead when it is missing or old, and nothing when it is set", () => {
    expect(reachSetupWords(st({}), "en").need).toMatch(/estimate from the athlete's body.*amber at best/); expect(reachSetupWords(st({ heightCm: 150 }), "en").need).toMatch(/saved height \(150 cm\)/); expect(reachSetupWords(st({ old: true }), "hi").need).toMatch(/दोबारा तय करें/);
    expect(reachSetupWords(st({ rows: { btnCalTap: true } }), "en")).toMatchObject({ need: "", good: true, done: true });
  });
});
