// The vertical jump's test page and camera set-up (src/tests/vjump/jumpPage.js, jumpSetup.js): words that match the code, the attempts with Retake, and Done without a sheet.
import { describe, it, expect } from "vitest";
import { jumpPageHtml, jumpSteps } from "@src/tests/vjump/jumpPage.js";
import { jumpSetupHtml, jumpSetupWords } from "@src/tests/vjump/jumpSetup.js";
import { GUIDE_HOLD_MS, GUIDE_JUMP_WINDOW_MS } from "@src/core/jumpGuide.js";

/** @param {Record<string, any>} [a] @param {string} [lang] */
const page = (a = {}, lang = "en") => jumpPageHtml({ lang, who: "<Asha>", attempts: { lang, permitted: 3, used: 0, canRecord: true, slots: [], rows: [], awaiting: null, ...a } });
/** @param {Record<string, any>} [x] @returns {any} */
const row = (x = {}) => ({ no: 1, value: "31.5 cm", band: "G", kind: "counted", why: "", when: "10:05", retake: 1, ...x });

describe("the page", () => {
  it("four steps and the tips; the hold and the time to jump are the code's own numbers, in both languages", () => {
    for (const lang of ["en", "hi"]) {
      const s = jumpSteps(lang); expect(s).toHaveLength(5); expect(s.filter(x => x.tips)).toHaveLength(1);
      expect(s[2].detail).toContain(String(GUIDE_HOLD_MS / 1000)); expect(s[3].detail).toContain(String(GUIDE_JUMP_WINDOW_MS / 1000));
    }
    expect(jumpSteps("hi").every(x => /[\u0900-\u097F]/.test(x.title + x.detail))).toBe(true);
  });
  it("new: three empty boxes, Start attempt 1, no list, no way to type a result, names escaped", () => {
    const h = page(); expect(h.match(/<small>Attempt \d/g)).toHaveLength(3); expect(h).toContain("Start attempt 1"); expect(h).not.toContain("attemptsOther");
    expect(h).not.toContain("manualfromcell"); expect(h).toContain("&lt;Asha&gt;"); expect(h).not.toMatch(/id="btnOpenCamera"[^>]* disabled/);
  });
  it("two used: the best one is marked, a rejected one says why, and each can be retaken", () => {
    const h = page({ used: 2, slots: [{ value: "31.5 cm", best: true }, { value: null, best: false }], rows: [row(), row({ no: 2, value: null, kind: "not_saved", why: "Heels <up>", retake: 2 })] });
    expect(h).toMatch(/class="best"><b>31\.5 cm<\/b><small>Best/); expect(h).toContain("Start attempt 3"); expect(h).toContain("Heels &lt;up&gt;");
    expect(h.match(/data-act="retake" data-n="\d"/g)).toEqual(['data-act="retake" data-n="1"', 'data-act="retake" data-n="2"']); expect(h).toContain("Attempt 1 · Measured"); expect(h).toContain("Attempt 2 · Not saved: Heels");
  });
  it("all used: Start is off and the page says how to go on; set aside: it says so; a set-aside one has no Retake", () => {
    const full = page({ used: 3, canRecord: false }); expect(full).toMatch(/id="btnOpenCamera"[^>]* disabled/); expect(full).toContain('id="attemptsFull"'); expect(full).toContain("No attempt left");
    const wait = page({ used: 2, awaiting: 2, rows: [row({ kind: "set_aside", retake: null })] }); expect(wait).toContain("Attempt 2 was set aside"); expect(wait).not.toContain('data-act="retake"');
  });
});

describe("the camera set-up", () => {
  const w = (/** @type {Record<string, any>} */ s, lang = "en") => jumpSetupWords(/** @type {any} */ ({ a4: "finding", ground: "none", declNeeded: false, ready: true, ...s }), lang);
  it("the second row is a reminder, not a button", () => { const h = jumpSetupHtml("en"); expect(h).toContain("Room to jump"); expect(h).toMatch(/<div class="k-row" id="hsGrRow"/); });
  it("without a sheet Done may go on, and after the first press it says what that means", () => {
    expect(w({}).done).toBe(true); expect(w({}).need).toBe(""); expect(w({ asked: true }).need).toMatch(/Tap Done again.*estimate/); expect(w({ asked: true, a4: "found" }).need).toBe("");
  });
  it("the statements are asked for first, and Done follows the page's own rule", () => { const x = w({ declNeeded: true, ready: false }); expect(x.done).toBe(false); expect(x.need).toMatch(/tick both/); });
  it("says found, finding and not in view, also in Hindi", () => {
    expect([w({ a4: "found" }).pill, w({}).pill, w({ a4: "lost" }).pill]).toEqual(["A4 sheet found", "Finding the A4 sheet", "A4 sheet not in view"]);
    for (const a4 of ["found", "finding", "lost"]) for (const v of [w({ a4 }, "hi").pill, w({ a4 }, "hi").a4, w({ a4 }, "hi").ground]) expect(v).toMatch(/[\u0900-\u097F]/);
  });
});
