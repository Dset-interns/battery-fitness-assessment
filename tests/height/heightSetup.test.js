// Height camera set-up (src/tests/height/setup.js), owner design E of 23 Dec 2026: the app finds the A4 sheet; Done
// only when it is found and the
// declarations are given. No "calibrate" anywhere.
import { describe, it, expect } from "vitest";
import { heightSetupHtml, setupWords, bindHeightSetup } from "@src/tests/height/setup.js";

describe("words", () => {
  const base = /** @type {import("@src/tests/shared/setupSheet.js").SetupState} */ ({
    a4: "finding",
    ground: "none",
    declNeeded: false,
    ready: false,
  });
  it("finding, found and moved say so plainly, and Done follows ready", () => {
    expect(setupWords(base, "en").pill).toBe("Finding the A4 sheet");
    expect(setupWords({ ...base, a4: "found", ready: true }, "en")).toMatchObject({
      pill: "A4 sheet found",
      done: true,
    });
    expect(setupWords({ ...base, a4: "moved" }, "en").pill).toMatch(/phone moved/i);
    expect(setupWords({ ...base, a4: "lost" }, "en")).toMatchObject({ pill: "A4 sheet not in view", done: false });
    expect(setupWords({ ...base, a4: "found", problem: "phone" }, "en")).toMatchObject({
      pill: "Stand the phone up straight",
      done: false,
    });
    expect(setupWords({ ...base, a4: "found", problem: "sheet" }, "en").problem).toMatch(
      /flat and upright on the wall/,
    );
    expect(setupWords(base, "hi").pill).toBe("A4 शीट खोज रहे हैं");
  });
  it("the ground line: found, set by hand, or found at the heels later", () => {
    expect(setupWords({ ...base, ground: "auto" }, "en").ground).toMatch(/^Found/);
    expect(setupWords({ ...base, ground: "manual" }, "en").ground).toMatch(/^Set by hand/);
    expect(setupWords(base, "en").ground).toMatch(/finds it when the student stands/);
  });
  it("the ground line is never needed to start, and what is still needed is said", () => {
    expect(setupWords({ ...base, a4: "found", ready: true }, "en")).toMatchObject({ done: true, need: "" });
    expect(setupWords(base, "en").ground).toMatch(/^Not needed to start/);
    expect(setupWords(base, "en").need).toMatch(/A4 sheet must be found\.$/);
    expect(setupWords({ ...base, a4: "found", declNeeded: true }, "en").need).toMatch(/tick both statements/);
    expect(setupWords({ ...base, declNeeded: true }, "en").need).toMatch(/A4 sheet.*both statements/);
    expect(setupWords({ ...base, problem: "phone" }, "en").need).toBe("");
  });
  it("no word 'calibrate' or 'scale' is shown", () => {
    const all =
      heightSetupHtml("en") +
      JSON.stringify(
        ["found", "finding", "moved"].map(a4 => setupWords({ ...base, a4: /** @type {any} */ (a4) }, "en")),
      );
    expect(all).not.toMatch(/calibrat|scale/i);
  });
});

describe("binding", () => {
  const fake = () => {
    /** @type {Record<string, any>} */ const els = {};
    for (const id of [
      "hsBack",
      "hsFind",
      "hsA4Row",
      "hsDone",
      "hsPill",
      "hsA4Txt",
      "hsGrTxt",
      "hsA4Ok",
      "hsGrOk",
      "hsDecl",
      "hsNote",
    ])
      els[id] = {
        id,
        children: /** @type {any[]} */ ([]),
        innerHTML: "",
        textContent: "",
        hidden: false,
        disabled: false,
        classList: {
          on: /** @type {Set<string>} */ (new Set()),
          toggle(/** @type {string} */ c, /** @type {boolean} */ v) {
            if (v) this.on.add(c);
            else this.on.delete(c);
          },
        },
        appendChild(/** @type {any} */ n) {
          this.children.push(n);
        },
      };
    return { els, doc: /** @type {any} */ ({ getElementById: (/** @type {string} */ id) => els[id] }) };
  };
  it("Done is disabled until ready, and calls onDone only then; the declarations are moved in and hidden once given", () => {
    const { els, doc } = fake();
    let st = /** @type {Record<string, any>} */ ({ a4: "finding", ground: "none", declNeeded: true, ready: false }),
      done = 0;
    const ui = bindHeightSetup(doc, {
      lang: "en",
      state: () => /** @type {any} */ (st),
      onBack() {},
      onFind() {},
      onAdjust() {},
      onDone: () => {
        done++;
      },
      declNodes: /** @type {any[]} */ ([{ n: 1 }, { n: 2 }]),
    });
    expect(els.hsDecl.children).toHaveLength(2);
    expect(els.hsDone.disabled).toBe(true);
    els.hsDone.onclick();
    expect(done).toBe(0);
    expect(els.hsDecl.hidden).toBe(false);
    st = { a4: "found", ground: "auto", declNeeded: false, ready: true };
    ui.refresh();
    expect(els.hsDone.disabled).toBe(false);
    els.hsDone.onclick();
    expect(done).toBe(1);
    expect(els.hsDecl.hidden).toBe(true);
    expect(els.hsA4Ok.classList.on.has("on")).toBe(true);
    expect(els.hsPill.innerHTML).toContain("A4 sheet found");
    expect(els.hsNote.hidden).toBe(true);
    st = { ...st, ready: false, note: "The camera is too slow." };
    ui.refresh();
    expect(els.hsNote.hidden).toBe(false);
    expect(els.hsNote.innerHTML.match(/class="hs-w"/g)).toHaveLength(1);
    expect(els.hsNote.innerHTML).toContain("<span>The camera is too slow.</span>");
    expect(els.hsDone.disabled).toBe(true);
  });
  it("Back, Find and the A4 row call the page", () => {
    const { els, doc } = fake();
    const calls = /** @type {string[]} */ ([]);
    bindHeightSetup(doc, {
      lang: "en",
      state: () => ({ a4: "finding", ground: "none", declNeeded: false, ready: false }),
      onBack: () => calls.push("back"),
      onFind: () => calls.push("find"),
      onAdjust: () => calls.push("adjust"),
      onDone() {},
      declNodes: [],
    });
    els.hsBack.onclick();
    els.hsFind.onclick();
    els.hsA4Row.onclick();
    expect(calls).toEqual(["back", "find", "adjust"]);
  });
});

describe("the phone turned to one side", () => {
  it("is not said: it cannot be read from the sheet well enough, and a straight phone was called turned (24 Dec 2026)", () => {
    expect(
      Object.keys(setupWords({ a4: "found", ground: "none", declNeeded: false, ready: true }, "en")),
    ).not.toContain("turned");
  });
});
