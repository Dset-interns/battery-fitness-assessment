// The page shows the ball weight, the sit-up window and the attempt count from the rules in force, not from a copy of its own.
import { describe, it, expect, beforeAll } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { loadLegacy, tEn, moduleGlobals } from "../helpers/legacy.js";

const page = fs.readFileSync(path.resolve(import.meta.dirname, "../../ios/iphone-pwa/index.html"), "utf8");
/** @type {ReturnType<typeof loadLegacy>} */
let L;
beforeAll(async () => { L = loadLegacy({ ...(await moduleGlobals()), t: tEn, state: { lang: "en", athletes: [], results: {}, calib: {} } }); });
/** @param {string} gender @param {number} [age] */
const ath = (gender, age = 16) => ({ raw: { gender, age } });

describe("ball weight on the screen (KHOJ Test 6)", () => {
  it("2 kg for a male, 1 kg for a female", () => {
    expect(L.tsub(ath("M"), { id: "mball" })).toBe("2 kg ball");
    expect(L.tsub(ath("F"), { id: "mball" })).toBe("1 kg ball");
    expect(L.ballWeightHtml(ath("M"))).toContain("2 kg");
    expect(L.ballWeightHtml(ath("F"))).toContain("1 kg");
  });
  it("the handbook gives no weight for any other gender: the screen says so and never picks one", () => {
    expect(L.tsub(ath("O"), { id: "mball" })).toBe("");
    expect(L.ballWeightHtml(ath("O"))).toContain("gender needed");
  });
  it("a boy under 12 still gets 2 kg under KHOJ (age changes nothing there)", () => { expect(L.tsub(ath("M", 10), { id: "mball" })).toBe("2 kg ball"); });
});

describe("sit-up window on the screen", () => {
  it("45 s for everyone under KHOJ", () => { expect([L.tsub(ath("M", 10), { id: "situps" }), L.tsub(ath("F", 20), { id: "situps" })]).toEqual(["45 s window", "45 s window"]); });
});

describe("attempts on the screen", () => {
  it("the page keeps no attempt count of its own on the test prep screen", () => {
    expect(page).not.toMatch(/bt\.attempts/);
    expect(page).toMatch(/permittedAttempts\(rules\(a\.raw\), te\.key\)/);
  });
});

describe("the score is picked by the tested rule", () => {
  it("the page takes the score from cellResult (best of the permitted attempts, src/measure/attempts.js) and keeps no copy of the rule", () => {
    expect(page).toMatch(/cellResult\(test\.key, ap\.history, permittedN\)/);
    expect(page).not.toMatch(/validAttempts|bestAttempt\(/);
  });
});
