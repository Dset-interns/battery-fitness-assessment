// The screens every test shares (src/tests/shared): the words, the drawing and the second set-up row come from the
// test, the rest is the same for all.
import { describe, it, expect } from "vitest";
import { testPageHtml, typedPageHtml } from "@src/tests/shared/testPage.js";
import { setupSheetHtml, bindSetupSheet, hasNewCameraScreens } from "@src/tests/shared/setupSheet.js";

const base = {
  lang: "en",
  title: "Any <test>",
  who: "A & B",
  hero: '<svg id="x"></svg>',
  steps: [
    { title: "One", detail: "Do it", tips: false },
    { title: "Tips", detail: "a\nb", tips: true },
  ],
  latest: null,
  earlier: [],
  canRecord: true,
  manual: null,
};

describe("the test page", () => {
  it("takes the title, the drawing and the steps from the test, and escapes the words", () => {
    const h = testPageHtml(base);
    expect(h).toContain("Any &lt;test&gt;");
    expect(h).toContain("A &amp; B");
    expect(h).toContain('<svg id="x"></svg>');
    expect(h.match(/<li class="hp2-step/g) || []).toHaveLength(2);
    expect(h).not.toMatch(/>Height<|Enter height|stadiometer/);
  });
  it("shows the link to type a result only for a test that has one", () => {
    expect(testPageHtml(base)).not.toContain("manualfromcell");
    expect(testPageHtml({ ...base, manual: "Enter it" })).toMatch(
      /data-act="manualfromcell"[^>]*>Measured by hand\? <b>Enter it<\/b>/,
    );
  });
});

describe("the page to type a result", () => {
  it("takes the field, the unit and the hints from the test", () => {
    const h = typedPageHtml({
      lang: "en",
      title: "T",
      who: "W",
      field: "F",
      aria: "F in m",
      unit: "m",
      placeholder: "0",
      val: "3",
      hints: ["h1", "h2 <"],
    });
    expect(h).toMatch(/data-f2="val" value="3" inputmode="decimal" aria-label="F in m" placeholder="0"/);
    expect(h).toContain('<span class="hpm-u">m</span>');
    expect(h.match(/<li>/g) || []).toHaveLength(2);
    expect(h).toContain("h2 &lt;");
  });
});

describe("the camera set-up", () => {
  it("has the A4 row and the test's own row", () => {
    const h = setupSheetHtml("en", { icon: "<i></i>", title: "Own row" });
    expect(h).toContain('id="hsA4Row"');
    expect(h).toMatch(/id="hsGrRow".*Own row/);
    expect(h).not.toContain("Ground line");
  });
  it("shows the words the test gives, and Done follows them", () => {
    /** @type {Record<string, any>} */ const els = {};
    for (const id of ["hsDone", "hsA4Txt", "hsGrTxt", "hsNote"])
      els[id] = { textContent: "", innerHTML: "", hidden: false, disabled: false };
    const words = () => ({
      pill: "p",
      a4: "sheet words",
      ground: "row words",
      problem: "",
      need: "needed\nand <this>",
      done: false,
    });
    bindSetupSheet(/** @type {any} */ ({ getElementById: (/** @type {string} */ id) => els[id] || null }), {
      lang: "en",
      words,
      state: () => ({ a4: "finding", ground: "none", declNeeded: false, ready: false }),
      onBack() {},
      onFind() {},
      onAdjust() {},
      onDone() {},
      declNodes: [],
    });
    expect([els.hsA4Txt.textContent, els.hsGrTxt.textContent, els.hsDone.disabled]).toEqual([
      "sheet words",
      "row words",
      true,
    ]);
    expect(els.hsNote.innerHTML.match(/class="hs-w"/g), "one row per line").toHaveLength(2);
    expect(els.hsNote.innerHTML).toContain("<span>needed</span>");
    expect(els.hsNote.innerHTML).toContain("and &lt;this&gt;");
    expect(els.hsNote.hidden).toBe(false);
  });
  it("Height has the new camera screens", () => {
    expect(hasNewCameraScreens("height")).toBe(true);
    expect(hasNewCameraScreens("weight"), "typed in, no camera").toBe(false);
  });
});
