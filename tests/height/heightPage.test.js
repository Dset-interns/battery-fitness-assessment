// Height page (src/tests/height/heightPage.js), owner design D2 of 23 Dec 2026: the setup drawing, a panel that slides, steps that each open
// with their own arrow, the latest reading that opens the earlier ones, and Start fixed at the bottom.
import { describe, it, expect } from "vitest";
import { heightPageHtml, heightManualHtml, escHtml, bindHeightPage, PANEL_DROP, PANEL_TOP } from "@src/tests/height/heightPage.js";
import { heightSteps, HEIGHT_STEPS } from "@src/tests/height/heightText.js";

const base = { lang: "en", who: "Sinan · Test 1 of 10", steps: heightSteps("en", 3), latest: null, earlier: [], canRecord: true, canManual: true };

describe("Height test page", () => {
  it("each step is its own open/close row (details) with an arrow; the tips are the last row, one tip per line", () => {
    const h = heightPageHtml(base);
    expect((h.match(/<li class="hp2-step/g) || []).length).toBe(5);
    expect((h.match(/<details><summary>/g) || []).length).toBe(5);
    expect(h).toContain("Put the phone on a stand");
    expect(h).toContain('class="hp2-step tips"');
    expect((h.match(/<ul class="hp2-tips">/g) || [])).toHaveLength(1);
    expect(h).toContain("stands still for 3 seconds");
  });
  it("Start (btnOpenCamera) and Enter height are in the fixed bar, after the panel", () => {
    const h = heightPageHtml(base);
    expect(h.indexOf('class="hp2-bar"')).toBeGreaterThan(h.indexOf('id="hp2Panel"'));
    expect(h).toMatch(/id="btnOpenCamera"[^>]*>Start</);
    expect(h).toMatch(/data-act="manualfromcell"[^>]*>Measured by hand\? <b>Enter height<\/b>/);
  });
  it("the latest reading opens the earlier ones, newest first, each saying what happened", () => {
    const h = heightPageHtml({ ...base, latest: { value: "148.0 cm", no: 4, band: "A", when: "x" }, earlier: [
      { no: 1, kind: "replaced", value: "122.0 cm", why: "", when: "a" }, { no: 2, kind: "not_saved", value: null, why: "Too close", when: "b" }, { no: 3, kind: "set_aside", value: "130.0 cm", why: "", when: "c" }] });
    expect(h).toMatch(/<details class="hp2-card"><summary>/);
    expect(h).toContain("Estimate");
    expect(h).toContain("Attempt 2 · Not saved: Too close");
    expect(h.indexOf("Attempt 3")).toBeLessThan(h.indexOf("Attempt 1"));
  });
  it("no eyebrows, info boxes, AI badge, numbering or jargon", () => {
    const h = heightPageHtml(base);
    for (const bad of ['class="eyebrow"', 'class="note', ">AI<", "Rung", "calibrat", "<ol class=\"guide-steps\""]) expect(h).not.toContain(bad);
  });
  it("text is escaped; with no attempt left Start and Enter height are disabled", () => {
    expect(heightPageHtml({ ...base, who: "<b>" })).toContain("&lt;b&gt;");
    const h = heightPageHtml({ ...base, canRecord: false });
    expect(h).toMatch(/id="btnOpenCamera" disabled/); expect(h).toMatch(/data-act="manualfromcell" disabled/);
    expect(escHtml(`"'&`)).toBe("&quot;&#39;&amp;");
  });
  it("Hindi steps have the same rows, and the page is in Hindi", () => {
    expect(HEIGHT_STEPS.hi.length).toBe(HEIGHT_STEPS.en.length);
    const h = heightPageHtml({ ...base, lang: "hi", steps: heightSteps("hi", 3) });
    expect(h).toContain("शुरू करें"); expect(h).toContain("3 सेकंड");
  });
});

describe("the sliding panel", () => {
  /** a tiny stand-in for the three elements the binder uses */
  const fakeDoc = () => {
    const mk = () => { const ls = /** @type {Record<string, Function>} */ ({}); return { style: /** @type {Record<string, string>} */ ({}), attrs: /** @type {Record<string, string>} */ ({}), ls, addEventListener: (/** @type {string} */ n, /** @type {Function} */ f) => { ls[n] = f; }, setAttribute(/** @type {string} */ k, /** @type {string} */ v) { this.attrs[k] = v; }, setPointerCapture() {} }; };
    const els = { hp2Grab: mk(), hp2Panel: mk(), hp2Hero: mk() };
    return { els, doc: /** @type {any} */ ({ documentElement: { lang: "en" }, getElementById: (/** @type {keyof typeof els} */ id) => els[id] }) };
  };
  it("a tap on the handle drops the panel to show the drawing; a second tap brings it back", () => {
    const { els, doc } = fakeDoc(); bindHeightPage(doc);
    const g = els.hp2Grab.ls;
    g.pointerdown({ pointerId: 1, clientY: 300 }); g.pointerup();
    expect(els.hp2Panel.style.transform).toBe(`translateY(${PANEL_DROP}px)`);
    expect(els.hp2Grab.attrs["aria-label"]).toBe("Show the steps");
    expect(els.hp2Hero.style.height).toBe(`${PANEL_TOP + PANEL_DROP}px`);      // the drawing grows into the space
    g.pointerdown({ pointerId: 1, clientY: 600 }); g.pointerup();
    expect(els.hp2Panel.style.transform).toBe("translateY(0px)");
  });
  it("a short drag snaps back, a long one drops; it never goes past the ends", () => {
    const { els, doc } = fakeDoc(); bindHeightPage(doc);
    const g = els.hp2Grab.ls;
    g.pointerdown({ pointerId: 1, clientY: 300 }); g.pointermove({ clientY: 380 }); g.pointerup();
    expect(els.hp2Panel.style.transform).toBe("translateY(0px)");
    g.pointerdown({ pointerId: 1, clientY: 300 }); g.pointermove({ clientY: 1300 });
    expect(els.hp2Panel.style.transform).toBe(`translateY(${PANEL_DROP}px)`);
    g.pointerup();
    expect(els.hp2Panel.style.transform).toBe(`translateY(${PANEL_DROP}px)`);
  });
});

describe("Height manual entry", () => {
  it("one cm field (the page's data-f2=val), a one-line hint, Save and Cancel", () => {
    const h = heightManualHtml({ lang: "en", header: "", val: "150.5" });
    expect(h).toMatch(/data-f2="val" value="150.5"/);
    expect(h).toContain('data-act="savemanual"'); expect(h).toContain('data-act="back"');
  });
});
