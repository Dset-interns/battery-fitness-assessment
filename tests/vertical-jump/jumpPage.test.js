// The vertical jump's test page and camera set-up (src/tests/vertical-jump/page.js, jumpSetup.js): words that match
// the code, the attempts with Retake, and the set-up without a sheet.
import { describe, it, expect } from "vitest";
import { jumpPageHtml, jumpSteps } from "@src/tests/vertical-jump/page.js";
import { jumpSetupHtml, jumpLeans, jumpSetupWords } from "@src/tests/vertical-jump/setup.js";
import { GUIDE_HOLD_MS, GUIDE_JUMP_WINDOW_MS } from "@src/tests/vertical-jump/guide.js";

/** @param {Record<string, any>} [a] @param {string} [lang] */
const page = (a = {}, lang = "en") =>
  jumpPageHtml({
    lang,
    who: "<Asha>",
    attempts: { lang, permitted: 3, used: 0, canRecord: true, slots: [], rows: [], awaiting: null, ...a },
  });
/** @param {Record<string, any>} [x] @returns {any} */
const row = (x = {}) => ({ entry: 1, no: 1, value: "31.5 cm", band: "G", kind: "counted", when: "10:05", ...x });

describe("the page", () => {
  it("four steps and the tips; the hold and the time to jump are the code's own numbers, in both languages", () => {
    for (const lang of ["en", "hi"]) {
      const s = jumpSteps(lang);
      expect(s).toHaveLength(5);
      expect(s.filter(x => x.tips)).toHaveLength(1);
      expect(s[2].detail).toContain(String(GUIDE_HOLD_MS / 1000));
      expect(s[3].detail).toContain(String(GUIDE_JUMP_WINDOW_MS / 1000));
    }
    expect(jumpSteps("hi").every(x => /[\u0900-\u097F]/.test(x.title + x.detail))).toBe(true);
  });
  it("new: three empty boxes, Start attempt 1, no list, no way to type a result, names escaped", () => {
    const h = page();
    expect(h.match(/<small>Attempt \d/g)).toHaveLength(3);
    expect(h).toContain("Start attempt 1");
    expect(h).not.toContain("attemptsList");
    expect(h).not.toContain("manualfromcell");
    expect(h).toContain("&lt;Asha&gt;");
    expect(h).not.toMatch(/id="btnOpenCamera"[^>]* disabled/);
  });
  it("two used: the best one is marked, and each opens its own result page", () => {
    const h = page({
      used: 2,
      slots: [
        { value: "31.5 cm", best: true },
        { value: null, best: false },
      ],
      rows: [row(), row({ entry: 2, no: 2, value: null, kind: "not_saved", when: "<now>" })],
    });
    expect(h).toMatch(/class="best"><b>31\.5 cm<\/b><small>Best/);
    expect(h).toContain("Start attempt 3");
    expect(h).toContain("&lt;now&gt;");
    expect(h.match(/data-act="attempt" data-n="\d"/g)).toEqual([
      'data-act="attempt" data-n="2"',
      'data-act="attempt" data-n="1"',
    ]);
    expect(h).toMatch(/sn-v">Measured/);
    expect(h).toMatch(/sn-v">Not saved/);
  });
  it("all used: Start is off and the page says how to go on; set aside: it says so", () => {
    const full = page({ used: 3, canRecord: false });
    expect(full).toMatch(/id="btnOpenCamera"[^>]* disabled/);
    expect(full).toContain('id="attemptsFull"');
    expect(full).toContain("No attempt left");
    const wait = page({ used: 2, awaiting: 2, rows: [row({ kind: "set_aside" })] });
    expect(wait).toContain("Attempt 2 was set aside");
    expect(wait).toContain("Set aside · 10:05");
  });
});

describe("the camera set-up", () => {
  const w = (/** @type {Record<string, any>} */ s, lang = "en") =>
    jumpSetupWords(
      /** @type {any} */ ({ a4: "finding", ground: "none", declNeeded: false, ready: true, heightCm: 164, ...s }),
      lang,
    );
  it("asks for room and shows the height that gives the size; no sheet", () => {
    const h = jumpSetupHtml("en");
    expect(h).toContain("Room to jump");
    expect(h).not.toContain("A4");
    expect(w({}).rows).toMatchObject({ vjHeight: "164 cm" });
    expect(w({})).toMatchObject({ pill: "Ready", good: true, done: true, need: "" });
  });
  it("no measured height: it may go on, and it says that the result is amber at best", () => {
    const x = w({ heightCm: null });
    expect(x.done).toBe(true);
    expect(x.good).toBe(false);
    expect(x.need).toMatch(/amber at best.*Height test first/);
  });
  it("a leaning phone stops Done", () => {
    expect(jumpLeans(7)).toBe(true);
    expect(jumpLeans(-3)).toBe(false);
    expect(jumpLeans(null)).toBe(false);
    const x = w({ problem: "phone" });
    expect(x.done).toBe(false);
    expect(x.problem).toMatch(/leaning/);
  });
  it("the statements are asked for first, and Done follows the page's own rule", () => {
    const x = w({ declNeeded: true, ready: false });
    expect(x.done).toBe(false);
    expect(x.need).toMatch(/tick both/);
  });
  it("also in Hindi", () => {
    for (const o of [{}, { heightCm: null }, { problem: "phone" }]) {
      const x = w(o, "hi");
      expect(x.pill).toMatch(/[\u0900-\u097F]/);
      expect(/** @type {any} */ (x.rows).vjView).toMatch(/[\u0900-\u097F]/);
    }
  });
});
