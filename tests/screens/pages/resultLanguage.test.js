// Switching the language re-renders a stored result in the new language: the page's adaptResult (the one data adapter
// behind the saved
// screen, the report card, the PDF and the rep list) makes every word from the stored codes at the moment it is called.
import { describe, it, expect, beforeAll } from "vitest";
import { loadLegacy, moduleGlobals } from "../../helpers/legacy.js";
import { migrateResult } from "@src/storage/migrate.js";

const DEVANAGARI = /[ऀ-ॿ]/;
/** @type {{lang: "en"|"hi", results: Record<string, any>}} */
const state = { lang: "en", results: {} };
/** @type {ReturnType<typeof loadLegacy>} */
let L;
beforeAll(async () => {
  L = loadLegacy({
    ...(await moduleGlobals()),
    state,
    t: (/** @type {string} */ en, /** @type {string} */ hi) => (state.lang === "hi" && hi ? hi : en),
    X: (/** @type {string} */ k) => `<${k}>`,
  });
});
const A = { id: 1 };
const TE = (/** @type {string} */ id, /** @type {string} */ key) => ({ id, key, m: "ai" });
/** @param {"en"|"hi"} lang @param {string} key @param {any} record @param {string} id */
const adapt = (lang, key, record, id) => {
  state.lang = lang;
  state.results = { [`1:${key}`]: record };
  return L.adaptResult(A, TE(id, key));
};

const amberJump = {
  valid: true,
  value: 30.7,
  unit: "cm",
  confidence: "AMBER",
  method: { code: "METHOD_VJUMP", params: { jumpCm: 30.7, ankleCm: 30.2, flightMs: 500 } },
  reasons: [
    { code: "NO_TAPE_REFERENCE_AGE", params: { cm: 165 } },
    { code: "SHORT_CLIP", params: { seconds: 8, minSec: 15 } },
  ],
  audit: [],
};
const situps = {
  valid: true,
  value: 20,
  unit: "reps",
  confidence: "GREEN",
  method: { code: "METHOD_SITUPS", params: { windowSec: 45, counted: 20, reps: 22, kneeDeg: 80 } },
  reasons: [],
  audit: [
    { code: "REP_VALID", params: { n: 1, flatDeg: 8, curlDeg: 60, kneeDeg: 80, limit: 90 }, valid: true },
    { code: "REP_FOUL", params: { n: 2, rule: "2a", fouls: ["FOUL_2A"] }, valid: false, rule: "2a" },
    { code: "REP_FOUL", params: { n: 3, rule: "2b", fouls: ["FOUL_2B_PARTIAL", "FOUL_2C"] }, valid: false, rule: "2b" },
    { code: "REP_IN_PROGRESS", params: { n: 23 }, valid: false },
  ],
};
const rejected = {
  valid: false,
  value: null,
  unit: "cm",
  confidence: "RED",
  rejectKind: "nothing",
  method: null,
  reasons: [{ code: "VJ_NO_JUMP" }],
  audit: [{ code: "VJ_NO_JUMP", valid: false }],
};

describe("a stored result is shown in the language of the screen", () => {
  it("an amber jump says the scale was missing only when it was; with the A4 sheet found it says the sheet was used", () => {
    expect(adapt("en", "vertical_jump", amberJump, "vjump").reason).toBe("<estimate>");
    expect(
      adapt(
        "en",
        "vertical_jump",
        { ...amberJump, reasons: [{ code: "FRAME_RATE_LOW", params: { fps: 26, min: 30 } }] },
        "vjump",
      ).reason,
    ).toBe("<scaleAmber>");
  });
  it("amber reasons and the method: English, then Hindi, then English again, from the same record", () => {
    const en = adapt("en", "vertical_jump", amberJump, "vjump"),
      hi = adapt("hi", "vertical_jump", amberJump, "vjump"),
      en2 = adapt("en", "vertical_jump", amberJump, "vjump");
    expect(en.whys).toHaveLength(2);
    expect(en.whys[0]).toContain("scale comes from the height for the athlete's age, 165 cm");
    expect(en.whys[1]).toBe("Short clip: 8.00 s recorded, under the 15 s minimum, so the result is capped at amber");
    expect(en.method).toBe("AI Reach Jump · jump reach − standing reach 30.7 cm · Ankle lift 30.2 cm · Flight 500 ms");
    for (const w of hi.whys) expect(w).toMatch(DEVANAGARI);
    expect(hi.whys[0]).toContain("165");
    expect(hi.method).toMatch(DEVANAGARI);
    expect(hi.method).toContain("30.7");
    expect(en2).toEqual(en);
  });
  it("a rejection reads in either language, and is not a green result with reasons", () => {
    const en = adapt("en", "vertical_jump", rejected, "vjump"),
      hi = adapt("hi", "vertical_jump", rejected, "vjump");
    expect([en.status, hi.status, en.band]).toEqual(["rejected", "rejected", "R"]);
    expect(en.reason).toMatch(/^No vertical jump detected/);
    expect(hi.reason).toMatch(DEVANAGARI);
    expect(hi.reason).toMatch(/^कोई वर्टिकल जंप/);
    expect(hi.attempts[0].why).toBe(hi.reason);
  });
  it("several attempts that were all rejected (rule fouls, which use an attempt) say so, with the reason, in the language of the moment", () => {
    const foul = { ...rejected, reasons: [{ code: "VJ_RUNUP" }], audit: [{ code: "VJ_RUNUP", valid: false }] };
    const two = { ...foul, attemptsHistory: [foul, foul] };
    expect(adapt("en", "vertical_jump", two, "vjump").reason).toMatch(/^All 2 attempts rejected: SAI Rule Foul/);
    expect(adapt("hi", "vertical_jump", two, "vjump").reason).toMatch(/^सभी 2 प्रयास अस्वीकृत: SAI नियम उल्लंघन/);
  });
  it("'All n attempts rejected' does not count technical attempts, which used no attempt (senior review MINOR 2)", () => {
    const foul = { ...rejected, reasons: [{ code: "VJ_RUNUP" }], audit: [{ code: "VJ_RUNUP", valid: false }] };
    const tech = {
      ...rejected,
      reasons: [{ code: "VJ_PHONE_MOVED" }],
      audit: [{ code: "VJ_PHONE_MOVED", valid: false }],
    };
    const three = { ...foul, attemptsHistory: [foul, tech, foul, tech] };
    expect(adapt("en", "vertical_jump", three, "vjump").reason).toMatch(/^All 2 attempts rejected: /);
    expect(adapt("hi", "vertical_jump", three, "vjump").reason).toMatch(/^सभी 2 प्रयास अस्वीकृत: /);
    const one = { ...foul, attemptsHistory: [foul, tech, tech] };
    expect(adapt("en", "vertical_jump", one, "vjump").reason).not.toMatch(/^All /);
  });
  it("the sit-up foul list uses the rep numbers and rule ids of the audit, and its words follow the language", () => {
    const en = adapt("en", "sit_ups", situps, "situps"),
      hi = adapt("hi", "sit_ups", situps, "situps");
    expect(en.fouls).toEqual([
      { rep: 2, rule: "2a", t: "hands unclasped from neck/head" },
      { rep: 3, rule: "2b", t: "partial curl · elbows did not return flat to the floor" },
      { rep: 23, rule: "", t: "Rep #23: not counted, still in progress when the time ended" },
    ]);
    expect(hi.fouls.map((/** @type {{rep: number, rule: string}} */ f) => [f.rep, f.rule])).toEqual([
      [2, "2a"],
      [3, "2b"],
      [23, ""],
    ]);
    expect(hi.fouls[0].t).toBe("हाथ गर्दन/सिर से हटे");
    expect(hi.fouls[1].t).toContain("अधूरा कर्ल");
  });
  it("a record of an older version shows its own words where the method could not be read, and the catalogue's note beside it", () => {
    const old = migrateResult({
      valid: true,
      value: 1,
      unit: "cm",
      confidence: "AMBER",
      method: "from a very old build",
      audit: [],
    });
    const en = adapt("en", "vertical_jump", old, "vjump"),
      hi = adapt("hi", "vertical_jump", old, "vjump");
    expect(en.method).toBe("from a very old build");
    expect(hi.method).toBe("from a very old build"); // the old words, as they were; nothing translated by guess
    expect(en.whys[0]).toMatch(/^Saved by an earlier version/);
    expect(hi.whys[0]).toMatch(DEVANAGARI);
  });
  it("a green result carries no reasons on screen", () => {
    expect(adapt("en", "sit_ups", situps, "situps").whys).toEqual([]);
  });
  it("shortWhy keeps to 170 characters and names the old text of an older rejection", () => {
    state.lang = "en";
    expect(L.shortWhy({ reasons: [{ code: "SHUTTLE_TURNS", params: { lengths: 2 } }] }).length).toBeLessThanOrEqual(
      170,
    );
    const old = migrateResult({
      valid: false,
      value: null,
      unit: "cm",
      confidence: "RED",
      method: "Something new",
      audit: [{ label: "Rejected", detail: "Do this", valid: false }],
    });
    expect(L.shortWhy(old)).toBe("Something new");
  });
});
