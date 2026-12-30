// The page to type a result by hand (src/tests/shared/testPage.js typedPageHtml): with a drawing it is a test page of
// its own, without one it is only the field.
import { describe, it, expect } from "vitest";
import { typedPageHtml, attemptListHtml } from "@src/tests/shared/testPage.js";

const base = { title: "T", who: "W", field: "F", aria: "A", unit: "kg", placeholder: "0", val: "<4>" };

describe("the page to type a result", () => {
  for (const lang of ["en", "hi"])
    it(`with a drawing: the panel that slides and the steps, and the arrow at the top is the only way back (${lang})`, () => {
      const steps = [
        { title: "One", detail: "do it", tips: false },
        { title: "Tips", detail: "a\nb", tips: true },
      ];
      const h = typedPageHtml({ ...base, lang, hero: "<svg></svg>", steps, extra: "<i>x</i>" });
      expect(h).toContain('id="hp2Panel"');
      expect(h).toContain("<li>a</li><li>b</li>");
      expect(h).toContain("<i>x</i>");
      expect(h).toContain('value="&lt;4&gt;"');
      expect(h.match(/data-act="back"/g)).toHaveLength(1);
      expect(h).toContain(lang === "hi" ? "सहेजें" : "Save");
    });
  it("with a drawing and nothing more to say: no step, no extra", () => {
    expect(typedPageHtml({ ...base, lang: "en", hero: "<svg></svg>" })).toContain('<ol class="hp2-steps"></ol>');
  });
  for (const lang of ["en", "hi"])
    it(`without a drawing: the field, the hints and Cancel, no panel (${lang})`, () => {
      const h = typedPageHtml({ ...base, lang, hints: ["a <b>"], extra: "<i>x</i>" });
      expect(h).not.toContain("hp2Panel");
      expect(h).toContain("<li>a &lt;b&gt;</li>");
      expect(h).toContain(lang === "hi" ? "रद्द करें" : "Cancel");
      expect(h.match(/data-act="back"/g)).toHaveLength(2);
      expect(typedPageHtml({ ...base, lang })).toContain('<ul class="hpm-hints"></ul>');
    });
});

describe("the readings", () => {
  it("say in words what the border of the number shows, in both languages", () => {
    const row = { entry: 1, no: 1, when: "", kind: /** @type {const} */ ("counted") };
    /** @type {Array<["G"|"A", string|null, string, string, string]>} */
    const all = [
      ["G", "5", "sn-ok", "Measured", "मापा गया"],
      ["A", "5", "sn-est", "Estimate", "अनुमान"],
      ["A", null, "sn-no", "Not saved", "सहेजी नहीं गई"],
    ];
    for (const [band, value, cls, en, hi] of all) {
      expect(attemptListHtml("en", [{ ...row, band, value }])).toMatch(new RegExp(`k-row ${cls}".*sn-v">${en}<`));
      expect(attemptListHtml("hi", [{ ...row, band, value }])).toMatch(new RegExp(`k-row ${cls}".*sn-v">${hi}<`));
    }
  });
});
