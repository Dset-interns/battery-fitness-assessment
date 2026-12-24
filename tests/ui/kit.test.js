// The shared look (src/ui/kit.js): one back button, one main button, one sheet handle, one row, one pill, used by every new screen.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { kBack, kBtn, kGrab, kRow, kPill, ICON, esc } from "@src/ui/kit.js";

describe("kit pieces", () => {
  it("back: a round button with the arrow, its label, and the page's own attributes", () => {
    const h = kBack("Back", { "data-act": "back" });
    expect(h).toMatch(/^<button type="button" class="k-round" aria-label="Back" data-act="back">/); expect(h).toContain(ICON.back);
    expect(kBack("Settings", { id: "g" }, { icon: ICON.gear, right: true })).toMatch(/class="k-round k-right"/);
  });
  it("buttons: main, plain and link; disabled is a bare attribute and false leaves it out", () => {
    expect(kBtn("Start", "main", { id: "s", disabled: true })).toBe('<button type="button" class="k-btn k-main" id="s" disabled>Start</button>');
    expect(kBtn("Start", "main", { id: "s", disabled: false })).toBe('<button type="button" class="k-btn k-main" id="s">Start</button>');
  });
  it("attribute values are escaped", () => { expect(kBtn("x", "plain", { "data-a": '"><b>' })).toContain('data-a="&quot;&gt;&lt;b&gt;"'); expect(esc("<")).toBe("&lt;"); });
  it("row with a tick, grab and pill", () => {
    expect(kRow({ icon: ICON.sheet, title: "A4 sheet", sub: "", subId: "s1", end: "tick", tickId: "t1" })).toMatch(/class="k-row".*id="s1".*class="k-tick" id="t1"/s);
    expect(kGrab("Move", { id: "g" })).toMatch(/class="k-grab" aria-label="Move" id="g"/);
    expect(kPill("Estimate", "a")).toBe('<span class="k-pill k-a">Estimate</span>');
  });
});

describe("the Height screens and the result sheet use the kit, not their own copies", () => {
  const src = (/** @type {string} */ f) => fs.readFileSync(path.resolve(import.meta.dirname, "../../ios/iphone-pwa", f), "utf8");
  it("no screen draws its own round back button or main button any more", () => {
    for (const f of ["src/tests/shared/testPage.js", "src/tests/shared/setupSheet.js"]) { expect(src(f)).toMatch(/kBack\(/); expect(src(f)).toMatch(/kBtn\(/); }      // the pages every test shares, Height's included
    for (const f of ["src/tests/shared/testPage.js", "src/tests/shared/setupSheet.js", "src/tests/height/heightPage.js", "src/tests/height/heightSetup.js"]) { expect(src(f)).not.toMatch(/\.hp2-back\{|\.hs-back\{|\.hp2-start\{|\.hs-done\{/); }
  });
  it("the result sheet is the kit's sheet with a handle that drags", () => {
    const page = src("index.html"), sheet = page.slice(page.indexOf("SCR.saved = () => {"), page.indexOf("SCR.reports ="));
    expect(sheet).toMatch(/class="k-sheet ks-sheet" id="savedSheet"/); expect(sheet).toMatch(/kGrab\(/); expect(sheet).toMatch(/attachSheet\(\{ sheet: sh/);
    expect(sheet).not.toMatch(/class="note am"|class="eyebrow"/);
  });
});
