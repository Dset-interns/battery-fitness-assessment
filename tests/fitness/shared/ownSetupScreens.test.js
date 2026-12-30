// The set-up screens of the broad jump and of sit and reach: every control of the older page is there, and a missing
// scale or line is said in plain words.
import { describe, it, expect } from "vitest";
import { bjumpSetupHtml } from "@src/tests/broad-jump/setup.js";
import { reachSetupHtml, reachSetupWords } from "@src/tests/sit-reach/setup.js";

describe("the controls", () => {
  it("broad jump: the room and the height; no line, sheet or scale choice any more (user, 28 Dec 2026)", () => {
    const h = bjumpSetupHtml("en");
    for (const id of ["bjView", "bjHeight", "hsDone"]) expect(h).toContain(`id="${id}"`);
    expect(h).not.toMatch(/bjLines|btnCalTap|bjScale|btnCalCheck|btnSprintReset/);
  });
  it("sit and reach: the view, the height and the position box; no tape, box or sheet any more (user, 27 Dec 2026)", () => {
    const h = reachSetupHtml("en");
    for (const id of ["srView", "srHeight", "chkSrSetup", "hsDone"]) expect(h, id).toContain(`id="${id}"`);
    expect(h).not.toMatch(/tape|the box|inpBoxZero|btnCalTap/i);
  });
});
describe("sit and reach: the height", () => {
  const st = (/** @type {any} */ o) =>
    /** @type {any} */ ({ rows: {}, heightCm: null, declNeeded: false, ready: true, ...o });
  it("says so when the height is not measured, and nothing when it is", () => {
    expect(reachSetupWords(st({}), "en")).toMatchObject({ good: false, done: true });
    expect(reachSetupWords(st({}), "en").need).toMatch(/not measured.*amber at best/);
    expect(reachSetupWords(st({ heightCm: 153 }), "en")).toMatchObject({ need: "", good: true, done: true });
    expect(reachSetupWords(st({ heightCm: 153 }), "en").rows?.srHeight).toBe("153 cm");
  });
});
