// Height page (src/tests/height/page.js), owner design D2 of 23 Dec 2026: the setup drawing, a panel that slides,
// steps that each open
// with their own arrow, the latest reading that opens the earlier ones, and Start fixed at the bottom.
import { describe, it, expect } from "vitest";
import { heightPageHtml, heightManualHtml } from "@src/tests/height/page.js";
import { esc as escHtml } from "@src/ui/parts/kit.js";
import { bindTestPage as bindHeightPage, PANEL_DROP, PANEL_TOP } from "@src/tests/shared/testPage.js";
import { heightSteps, HEIGHT_STEPS } from "@src/tests/height/guide.js";

const base = {
  lang: "en",
  who: "Sinan · Test 1 of 10",
  steps: heightSteps("en", 3),
  latest: null,
  earlier: [],
  canRecord: true,
  canManual: true,
};

describe("Height test page", () => {
  it("each step is its own open/close row (details) with an arrow; the tips are the last row, one tip per line", () => {
    const h = heightPageHtml(base);
    expect((h.match(/<li class="hp2-step/g) || []).length).toBe(5);
    expect((h.match(/<details><summary>/g) || []).length).toBe(5);
    expect(h).toContain("Put the phone on a stand");
    expect(h).toContain('class="hp2-step tips"');
    expect(h.match(/<ul class="hp2-tips">/g) || []).toHaveLength(1);
    expect(h).toContain("stands still for 3 seconds");
  });
  it("Start (btnOpenCamera) and Enter height are in the fixed bar, after the panel", () => {
    const h = heightPageHtml(base);
    expect(h.indexOf('class="k-bar hp2-bar"')).toBeGreaterThan(h.indexOf('id="hp2Panel"'));
    expect(h).toMatch(/id="btnOpenCamera"[^>]*>Start</);
    expect(h).toMatch(/data-act="manualfromcell"[^>]*>Measured by hand\? <b>Enter height<\/b>/);
  });
  it("the readings are a list, newest first: value, green or orange, when; a tap opens the result; more than three are folded; no reasons here", () => {
    const h = heightPageHtml({
      ...base,
      latest: { value: "148.0 cm", no: 4, entry: 4, band: "G", when: "x" },
      earlier: [
        { entry: 1, no: 1, band: "A", kind: "replaced", value: "122.0 cm", when: "a" },
        { entry: 2, no: 2, band: "A", kind: "not_saved", value: null, when: "b" },
        { entry: 3, no: 3, band: "A", kind: "set_aside", value: "130.0 cm", when: "c" },
      ],
    });
    expect(h.match(/data-act="attempt" data-n="\d"/g)).toEqual(
      [4, 3, 2, 1].map(n => `data-act="attempt" data-n="${n}"`),
    );
    const row = (/** @type {number} */ n) =>
      h.slice(h.indexOf(`data-n="${n}"`), h.indexOf("</button>", h.indexOf(`data-n="${n}"`)));
    for (const [n, c] of [
      [4, "sn-ok"],
      [3, "sn-est"],
      [2, "sn-no"],
    ])
      expect(h).toContain(`class="k-row ${c}" data-act="attempt" data-n="${n}"`);
    expect(row(4)).toMatch(/148\.0 cm.*sn-v">Measured/);
    expect(row(3)).toMatch(/Set aside · c.*sn-v">Estimate/);
    expect(row(2)).toMatch(/No result.*sn-v">Not saved/);
    expect(h.indexOf("Older (1)")).toBeGreaterThan(h.indexOf('data-n="2"'));
    expect(h.indexOf("Older (1)")).toBeLessThan(h.indexOf('data-n="1"'));
  });
  it("no eyebrows, info boxes, AI badge, numbering or jargon", () => {
    const h = heightPageHtml(base);
    for (const bad of ['class="eyebrow"', 'class="note', ">AI<", "Rung", "calibrat", '<ol class="guide-steps"'])
      expect(h).not.toContain(bad);
  });
  it("text is escaped; with no attempt left Start and Enter height are disabled", () => {
    expect(heightPageHtml({ ...base, who: "<b>" })).toContain("&lt;b&gt;");
    const h = heightPageHtml({ ...base, canRecord: false });
    expect(h).toMatch(/id="btnOpenCamera" disabled/);
    expect(h).toMatch(/data-act="manualfromcell" disabled/);
    expect(escHtml(`"'&`)).toBe("&quot;&#39;&amp;");
  });
  it("Hindi steps have the same rows, and the page is in Hindi", () => {
    expect(HEIGHT_STEPS.hi.length).toBe(HEIGHT_STEPS.en.length);
    const h = heightPageHtml({ ...base, lang: "hi", steps: heightSteps("hi", 3) });
    expect(h).toContain("शुरू करें");
    expect(h).toContain("3 सेकंड");
  });
});

describe("the sliding panel (a bottom sheet, src/ui/parts/bottomSheet.js)", () => {
  const mk = () => {
    const ls = /** @type {Record<string, Function>} */ ({});
    return {
      ls,
      style: /** @type {Record<string, any>} */ ({
        setProperty(/** @type {string} */ k, /** @type {string} */ v) {
          this[k] = v;
        },
      }),
      attrs: /** @type {Record<string, string>} */ ({}),
      scrollTop: 0,
      addEventListener: (/** @type {string} */ n, /** @type {Function} */ f) => {
        ls[n] = f;
      },
      setAttribute(/** @type {string} */ k, /** @type {string} */ v) {
        this.attrs[k] = v;
      },
      querySelector: () => body,
    };
  };
  const body = mk();
  it("a drag down anywhere on the panel drops it and the drawing grows into the space; a tap on the handle brings it back", () => {
    const els = { hp2Grab: mk(), hp2Panel: mk(), hp2Hero: mk() };
    const sh = bindHeightPage(
      /** @type {any} */ ({
        documentElement: { lang: "en" },
        getElementById: (/** @type {keyof typeof els} */ id) => els[id],
      }),
    );
    const t = (/** @type {number} */ y) => ({ touches: [{ clientY: y }], cancelable: true, preventDefault() {} });
    els.hp2Panel.ls.touchstart(t(300));
    els.hp2Panel.ls.touchmove(t(600));
    els.hp2Panel.ls.touchend();
    expect(els.hp2Panel.style.transform).toBe(`translateY(${PANEL_DROP}px)`);
    expect(els.hp2Hero.style.height).toBe(`${PANEL_TOP + PANEL_DROP}px`);
    expect(els.hp2Hero.style["--open"]).toBe("1"); // the vertical jump's drawing zooms in with it
    expect(els.hp2Grab.attrs["aria-label"]).toBe("Show the steps");
    els.hp2Panel.ls.touchstart(t(700));
    els.hp2Panel.ls.touchend();
    els.hp2Grab.ls.click(); // a finger tap: touch, lift, click
    expect(els.hp2Panel.style.transform).toBe("translateY(0px)");
    expect(els.hp2Hero.style["--open"]).toBe("0");
    expect(sh && sh.isOpen()).toBe(true);
  });
});

describe("Height manual entry", () => {
  it("one cm field (the page's data-f2=val), a one-line hint, Save and Cancel", () => {
    const h = heightManualHtml({ lang: "en", who: "Sinan", val: "150.5" });
    expect(h).toMatch(/data-f2="val" value="150.5"/);
    expect(h).toContain('data-act="savemanual"');
    expect(h).toContain('data-act="back"');
  });
});
