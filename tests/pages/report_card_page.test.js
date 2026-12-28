// The report card as a PDF file (ruling C44 and the owner order of 9 Dec 2026): what the report markup holds (the four shuttle legs and the BMI scale for
// every age, in both languages), and how the page wires the PDF (a file saved on the device, the fallback to the print screen, no name in the file).
// The functions are taken out of the real page (tests/helpers/legacy.js); the PDF drawing itself is tested in the browser (e2e/tests/report-pdf.spec.mjs).
import { describe, it, expect, beforeAll } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { loadLegacy, moduleGlobals } from "../helpers/legacy.js";
import { bmiScale, BMI_AXIS } from "@src/core/bmiScale.js";
import { legRows } from "@src/export/legs.js";

const page = fs.readFileSync(path.resolve(import.meta.dirname, "../../ios/iphone-pwa/index.html"), "utf8");
const sw = fs.readFileSync(path.resolve(import.meta.dirname, "../../ios/iphone-pwa/sw.js"), "utf8");

/** @param {"en"|"hi"} lang */
const load = async lang => loadLegacy({ ...(await moduleGlobals()), bmiScale, BMI_AXIS, legRows, t: (/** @type {string} */ en, /** @type {string} */ hi) => (lang === "hi" ? hi : en), bandOf: () => "G", __replace: ["bandOf"] });
/** An athlete with a recorded height and weight (BMI 22.8) and a shuttle result with four legs. @param {number} age */
const athlete = age => ({ id: 3, age, g: "M", r: { height: { status: "rec", best: 170 }, weight: { status: "rec", best: 66 }, shuttle: { status: "rec", best: 10.83, legs: [2.7, 2.71, 2.69, 2.73] } } });

const WORDS = {
  en: { bands: ["Underweight", "Normal", "Overweight", "Obese"], indicative: "ndicative", under18: "age- and sex-specific reference is not applied" },
  hi: { bands: ["कम वज़न", "सामान्य", "अधिक वज़न", "मोटापा"], indicative: "संकेतात्मक", under18: "आयु और लिंग आधारित संदर्भ लागू नहीं" },
};

for (const lang of /** @type {const} */ (["en", "hi"])) {
  describe(`the BMI scale in the report markup (${lang})`, () => {
    /** @type {Awaited<ReturnType<typeof load>>} */
    let L;
    beforeAll(async () => { L = await load(lang); });
    const W = WORDS[lang];
    for (const age of [5, 17, 18, 25]) {
      it(`age ${age}: the score, all four bands, the edges 18.5, 25 and 30, a marker and the word 'indicative'`, () => {
        const h = L.bmiH(athlete(age));
        expect(h).toContain("22.8");
        for (const b of W.bands) expect(h).toContain(b);
        for (const e of ["18.5", "25", "30"]) expect(h).toContain(`>${e}</text>`);
        expect(h).toMatch(/<svg viewBox="0 0 300 40"/);
        expect(h).toMatch(/<path d="M[\d.]+ 26 l-4 -7 h8 z"/);          // the marker
        expect(h.toLowerCase()).toContain(W.indicative.toLowerCase());
        expect((h.match(/<rect /g) ?? []).length).toBe(4);
      });
      it(`age ${age}: the note about the age-and-sex reference is there under 18 and only then`, () => {
        const h = L.bmiH(athlete(age));
        if (age < 18) expect(h).toContain(W.under18); else expect(h).not.toContain(W.under18);
      });
    }
    it("the band of the score is named the same way for every age (universal scale)", () => {
      const named = [5, 17, 18, 25].map(age => W.bands.find(b => L.bmiH(athlete(age)).includes(`<span class="bd">${b}`)));
      expect(named.every(x => x === W.bands[1])).toBe(true);        // 66 kg at 170 cm is 22.8: Normal
    });
    it("shows nothing without a height and a weight, and says so when they are out of range", () => {
      expect(L.bmiH({ ...athlete(20), r: { height: { status: "notrec" }, weight: { status: "rec", best: 60 } } })).toBe("");
      expect(L.bmiH({ ...athlete(20), r: { height: { status: "rec", best: 20 }, weight: { status: "rec", best: 60 } } })).not.toContain("<svg");
    });
  });
}

for (const lang of /** @type {const} */ (["en", "hi"])) {
  describe(`the shuttle legs in the report markup (${lang})`, () => {
    /** @type {Awaited<ReturnType<typeof load>>} */
    let L;
    beforeAll(async () => { L = await load(lang); });
    const want = lang === "hi" ? { title: "4 × 10 मी शटल: चारों चरण", leg: "चरण", far: "दूर की रेखा तक", back: "वापस शुरुआती रेखा तक", total: "कुल" } : { title: "4 × 10 m shuttle: the four legs", leg: "Leg", far: "to the far line", back: "back to the start line", total: "Total" };
    it("lists the four legs with their direction and the total", () => {
      const h = L.shuttleLegsBox(athlete(16));
      expect(h).toContain(want.title);
      expect((h.match(/<li>/g) ?? []).length).toBe(5);
      for (const [n, s] of [[1, "2.70"], [2, "2.71"], [3, "2.69"], [4, "2.73"]]) expect(h).toContain(`${want.leg} ${n}</span>${s} s`);
      expect(h).toContain(want.far); expect(h).toContain(want.back);
      expect(h).toContain(`${want.total} 10.83 s`);
    });
    it("is empty for a shuttle without four known legs, so another test's report has no such box", () => {
      expect(L.shuttleLegsBox({ r: { shuttle: { status: "rec", best: 10.8 } } })).toBe("");
      expect(L.shuttleLegsBox({ r: { shuttle: { status: "notrec" } } })).toBe("");
    });
  });
}

describe("the report body that the PDF is drawn from holds both (page wiring)", () => {
  it("recordBody, which the screen and the PDF page both use, includes the BMI box and the legs box", () => {
    const body = page.slice(page.indexOf("function recordBody("), page.indexOf("SCR.report = "));
    expect(body).toMatch(/\$\{bmiH\(a\)\}/);
    expect(body).toMatch(/\$\{shuttleLegsBox\(a\)\}/);
  });
  it("the PDF page (pdfAthlete) is made from recordBody", () => {
    const f = page.slice(page.indexOf("function pdfAthlete("), page.indexOf("function pdfRoster("));
    expect(f).toContain("recordBody(a, false)");
  });
  it("the scale comes from the pure module and is not limited to adults any more", () => {
    expect(page).toMatch(/import \{ bmiScale, BMI_AXIS \} from "\.\/src\/core\/bmiScale\.js";/);
    const f = page.slice(page.indexOf("function bmiH("), page.indexOf("const parH"));
    expect(f).not.toMatch(/adult \? `<svg/);
    expect(f).toMatch(/bmiScale\(/);
  });
});

describe("saving the report as a PDF file (page wiring)", () => {
  it("imports the PDF writer and the page-drawing helpers, and ships them in the service worker", () => {
    expect(page).toMatch(/import \{ buildPdf, PdfError \} from "\.\/src\/export\/pdf\.js";/);
    expect(page).toMatch(/import \{[^}]*pageSvg[^}]*\} from "\.\/src\/export\/pageSvg\.js";/);
    for (const m of ["src/export/pdf.js", "src/export/pageSvg.js", "src/core/bmiScale.js"]) expect(sw).toContain(`"${m}"`);
  });
  it("the Download button (act print) makes the PDF file; only a failure opens the print screen", () => {
    const act = page.slice(page.indexOf("      print: el => {"), page.indexOf('    document.addEventListener("click"'));
    expect(act).toMatch(/exportPdf\(/);
    expect(act).not.toMatch(/setTimeout\(printPage/);
  });
  it("on any failure: a bilingual message, a structured log entry with a reason code and no personal data, and then the print screen", () => {
    const f = page.slice(page.indexOf("async function exportPdf("), page.indexOf("function shareModal("));
    expect(f).toMatch(/logEvent\("error", "PDF_REPORT_FAILED", \{ stage, reason: [^}]*\}\)/);
    expect(f).not.toMatch(/PDF_REPORT_FAILED[^;]*\.name|PDF_REPORT_FAILED[^;]*assessor/);
    expect(f).toMatch(/Could not make the PDF/); expect(f).toMatch(/PDF नहीं बन सकी/);
    expect(f).toMatch(/printPage/);
  });
  it("the file is named report_<participantCode>_<date>.pdf, with no athlete name", () => {
    const f = page.slice(page.indexOf("async function exportPdf("), page.indexOf("function shareModal("));
    expect(f).toMatch(/`report_\$\{participantCode\(a\.id\)\}_\$\{sessDate\(\)\}\.pdf`/);
    expect(f).not.toMatch(/safeName\(a\.name\)|a\.name\}/);
  });
  it("the result of a save is logged as info with the page count, size and milliseconds (what the field team reads on the phones)", () => {
    expect(page).toMatch(/logEvent\("info", "PDF_REPORT_SAVED", \{ pages[^}]*bytes[^}]*ms[^}]*\}\)/);
  });
  it("the share dialog no longer tells the assessor to choose Save as PDF first; one button makes the file (owner, 27 Dec 2026: no explaining lines)", () => {
    const m = page.slice(page.indexOf("function shareModal("), page.indexOf("// ---- Theme, render"));
    expect(m).toMatch(/data-act="print"/); expect(m).not.toMatch(/choose Save as PDF/);
    expect(m).not.toMatch(/The print screen opens next/);
  });
});

describe("the Download PDF wiring tells the assessor the truth (senior review M1, m1, m2, m3)", () => {
  const page = fs.readFileSync(path.resolve(import.meta.dirname, "../../ios/iphone-pwa/index.html"), "utf8");
  it("a blank page image is refused with its own code, so the print fallback opens (nothing blank is saved)", () => {
    expect(page).toMatch(/inkFraction\(/);
    expect(page).toContain('"PDF_PAGE_BLANK"');
  });
  it("each page draw has a time limit", () => { expect(page).toMatch(/withTimeout\(rasterPage\(h, css\), PDF_STAGE_TIMEOUT_MS, "PDF_STAGE_TIMEOUT"\)/); });
  it("a page shrunk to fit is logged and the assessor is told (a smaller page is not silent)", () => {
    expect(page).toContain("PDF_PAGE_SHRUNK");
    expect(page).toMatch(/page reduced to fit/);
  });
  it("when there is no page to print (the markup stage failed) the message does not promise a print screen", () => {
    expect(page).toMatch(/if \(pages\.length\)[^;]*print-root/);
    expect(page).toContain("Could not make the PDF.\"");
  });
  it("the athlete-facing BMI note does not quote the ruling number", () => { expect(page).not.toContain("Universal BMI scale (ruling C44)"); });
});
