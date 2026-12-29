// The camera tests that use the shared page and the shared set-up screen with their own rows
// (src/tests/cameraTests.js): every one of them is complete, in both languages.
import { appText } from "../helpers/source.js";
import { describe, it, expect } from "vitest";
import { CAMERA_TESTS } from "@src/tests/cameraTests.js";
import { attemptsPageHtml, pageSteps } from "@src/tests/shared/attemptsPage.js";
import { rowsSetupHtml, rowsSetupWords, bindRowsSetup } from "@src/tests/shared/rowsSetup.js";
import { hasNewCameraScreens } from "@src/tests/shared/setupSheet.js";
import { guideSteps } from "@src/tests/testGuides.js";

const page = appText();
const DEVANAGARI = /[ऀ-ॿ]/;
const attempts = (/** @type {any} */ o = {}) => ({
  lang: "en",
  permitted: 1,
  used: 0,
  canRecord: true,
  slots: [],
  rows: [],
  awaiting: null,
  ...o,
});

for (const [key, ct] of Object.entries(CAMERA_TESTS)) {
  describe(key, () => {
    it("has a title for every step of its guide, and the guide's own words under it, then the whole protocol text", () => {
      for (const lang of /** @type {const} */ (["en", "hi"])) {
        const s = pageSteps(ct.page, lang, "One rule. Another rule."),
          g = guideSteps(key, lang);
        expect(ct.page.key).toBe(key);
        expect(s.filter(x => !x.tips).map(x => x.detail)).toEqual(g);
        expect(ct.page.steps).toHaveLength(g.length);
        expect(s[s.length - 1]).toMatchObject({ tips: true, detail: "One rule.\nAnother rule." });
        for (const x of s) expect(DEVANAGARI.test(x.title)).toBe(lang === "hi");
      }
    });
    it("the page has the drawing, the steps, a box for each attempt, and one Start button; no way to type a result that this test never had", () => {
      const h = attemptsPageHtml(ct.page, { lang: "en", who: "<A>", rules: "", attempts: attempts() });
      expect(h).toContain("hp2-svg");
      expect(h).toContain("&lt;A&gt;");
      expect(h).toMatch(/id="btnOpenCamera"[^>]*>Start attempt 1</);
      expect(h).not.toContain("manualfromcell");
      expect(
        attemptsPageHtml(ct.page, {
          lang: "en",
          who: "",
          rules: "",
          attempts: attempts({ used: 1, canRecord: false }),
        }),
      ).toMatch(/id="attemptsFull">The attempt is used\./);
    });
    const setup = ct.setup;
    if (setup)
      it("the set-up screen has a button for each thing to set, the reset, and no A4 sheet row; the words follow what is set", () => {
        const h = rowsSetupHtml("en", setup, {}),
          words = rowsSetupWords(setup);
        expect(hasNewCameraScreens(key)).toBe(true);
        expect(h).toContain('id="btnSprintReset"');
        expect(h).not.toContain("hsA4Row");
        expect(h).toContain('id="hsDone"');
        const st = (/** @type {any} */ o) =>
          /** @type {any} */ ({
            a4: "finding",
            ground: "none",
            rows: {},
            tapping: null,
            linesOk: false,
            declNeeded: true,
            ready: false,
            ...o,
          });
        const rows = setup.rows,
          all = Object.fromEntries(rows.map(r => [r.id, true]));
        for (const r of rows) {
          expect(h).toMatch(new RegExp(`<button type="button" class="k-row" id="${r.id}"`));
          expect(words(st({ tapping: r.id }), "en").pill).toBe((r.tap || [])[0]);
          expect(DEVANAGARI.test(words(st({ tapping: r.id }), "hi").pill)).toBe(true);
        }
        const before = words(st({}), "en"),
          after = words(st({ rows: all, linesOk: true, declNeeded: false, ready: true }), "en");
        expect([before.good, before.done]).toEqual([false, false]);
        expect(before.need).toContain(setup.need[0]);
        expect(before.need).toContain("tick both statements");
        expect([after.good, after.done, after.need]).toEqual([true, true, ""]);
        for (const r of rows) {
          expect(before.rows?.[r.id]).toBe(r.todo[0]);
          expect(after.rows?.[r.id]).toBe(r.set[0]);
        }
      });
  });
}

describe("the page", () => {
  it("uses the shared page and set-up screen for these tests, with the same line buttons as before", () => {
    expect(page).toMatch(/return ct \? attemptsPageHtml\(ct\.page,/);
    expect(page).toMatch(
      /if \(rowsCfg\) document\.querySelector\("\.cam-wrap"\)\.insertAdjacentHTML\("beforeend", rowsSetupHtml\(state\.lang, rowsCfg,/,
    );
    expect(page).toMatch(/return bindRowsSetup\(document, rowsCfg, \{/);
    expect(page).toMatch(/onBack: \(\) => \{ if \(!sprintSet\) return common\.onBack\(\); sprintSet = null;/); // back while a line is waited for does not close the camera
  });
  it("a row shows its tick only when its place is set", () => {
    /** @type {Record<string, any>} */ const els = {},
      cl = () => {
        const on = new Set();
        return {
          toggle: (/** @type {string} */ c, /** @type {boolean} */ v) => {
            if (v) on.add(c);
            else on.delete(c);
          },
          contains: (/** @type {string} */ c) => on.has(c),
        };
      };
    const cfg = /** @type {import("@src/tests/shared/rowsSetup.js").RowsOf} */ (CAMERA_TESTS.sprint_30m.setup);
    for (const r of cfg.rows) {
      els[`${r.id}Txt`] = { textContent: "" };
      els[`${r.id}Ok`] = { classList: cl() };
    }
    bindRowsSetup(
      /** @type {any} */ ({ getElementById: (/** @type {string} */ id) => els[id] || null }),
      cfg,
      /** @type {any} */ ({
        lang: "en",
        state: () => ({
          a4: "finding",
          ground: "none",
          rows: { btnSetStart: true, btnSetFinish: false },
          tapping: null,
          linesOk: false,
          declNeeded: false,
          ready: false,
        }),
        declNodes: [],
      }),
    );
    expect([els.btnSetStartOk.classList.contains("on"), els.btnSetFinishOk.classList.contains("on")]).toEqual([
      true,
      false,
    ]);
    expect(els.btnSetFinishTxt.textContent).toBe(cfg.rows[1].todo[0]);
  });
});
