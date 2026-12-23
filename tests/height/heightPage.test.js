// Height pages (src/tests/height/heightPage.js): one short instruction page, "enter by hand" above the steps, a flat list of earlier readings.
import { describe, it, expect } from "vitest";
import { heightPageHtml, heightManualHtml, escHtml } from "@src/tests/height/heightPage.js";

const base = { lang: "en", header: "<header></header>", steps: ["One.", "Two."], latest: null, earlier: [], canRecord: true, canManual: true };

describe("Height test page", () => {
  it("the manual-entry button comes before the steps, and Start is the main button (id btnOpenCamera)", () => {
    const h = heightPageHtml(base);
    expect(h.indexOf('data-act="manualfromcell"')).toBeLessThan(h.indexOf('class="hp-steps"'));
    expect(h).toMatch(/id="btnOpenCamera"[^>]*>Start</);
  });
  it("no eyebrow labels, info boxes, AI badge, nested cards or jargon", () => {
    const h = heightPageHtml({ ...base, latest: { value: "148.0 cm", no: 41, band: "G", when: "15/12/2026, 09:52" }, earlier: [{ no: 40, kind: "replaced", value: "154.6 cm", why: "", when: "x" }] });
    for (const bad of ['class="eyebrow"', 'class="note', 'class="card', ">AI<", "Rung", "Rejected and set aside"]) expect(h).not.toContain(bad);
  });
  it("earlier readings say what happened to each: replaced, not saved (with why), set aside; newest first", () => {
    const h = heightPageHtml({ ...base, earlier: [{ no: 1, kind: "replaced", value: "122.0 cm", why: "", when: "a" }, { no: 2, kind: "not_saved", value: null, why: "Too close", when: "b" }, { no: 3, kind: "set_aside", value: "130.0 cm", why: "", when: "c" }] });
    expect(h).toContain("Earlier readings (3)");
    expect(h).toContain("Replaced by a later reading");
    expect(h).toContain("Not saved: Too close");
    expect(h).toContain("Set aside");
    expect(h.indexOf(">3<")).toBeLessThan(h.indexOf(">1<"));
  });
  it("text from the page is escaped", () => {
    expect(heightPageHtml({ ...base, steps: ["<b>x</b>"] })).toContain("&lt;b&gt;x&lt;/b&gt;");
    expect(escHtml(`"'&`)).toBe("&quot;&#39;&amp;");
  });
  it("no attempt allowed: Start and manual entry are disabled", () => {
    const h = heightPageHtml({ ...base, canRecord: false });
    expect(h).toMatch(/data-act="manualfromcell" disabled/); expect(h).toMatch(/id="btnOpenCamera" disabled/);
  });
  it("Hindi", () => { expect(heightPageHtml({ ...base, lang: "hi" })).toContain("शुरू करें"); });
});

describe("Height manual entry", () => {
  it("one cm field (the page's data-f2=val), a one-line hint, Save and Cancel", () => {
    const h = heightManualHtml({ lang: "en", header: "", val: "150.5" });
    expect(h).toMatch(/data-f2="val" value="150.5"/);
    expect(h).toContain('data-act="savemanual"'); expect(h).toContain('data-act="back"');
    expect(h).not.toContain("Rung"); expect(h).not.toContain('class="note');
  });
});
