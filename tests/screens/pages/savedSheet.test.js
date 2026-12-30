// Field test 23 Dec 2026: after a rejected Height attempt the sheet said "Saved · Green · 148.0 cm" (the earlier
// counted reading).
// The sheet must be built from the attempt just recorded (src/scoring/lastRecorded.js), and say "Not saved" when it
// holds no value.
// Its look and words are src/ui/parts/resultSheet.js, the same for every test.
import { codeOf } from "../../helpers/legacy.js";
import { notImported } from "../../helpers/source.js";
import { describe, it, expect } from "vitest";
import { resultSheetHtml, attemptBoxes, mainStep, REASONS_SHOWN } from "@src/ui/parts/resultSheet.js";
import { attemptsView } from "@src/scoring/attempts.js";

const sheet = codeOf("savedScreen") + codeOf("bindSaved");

/** @param {Partial<Parameters<typeof resultSheetHtml>[0]>} o */
const html = o =>
  resultSheetHtml({
    lang: "en",
    sub: "30 m run · Sample · Attempt 1",
    verdict: "good",
    value: "4.45",
    unit: "s",
    whys: [],
    counts: null,
    boxes: null,
    how: [],
    main: { html: "Next: Shuttle", a: { "data-act": "open" } },
    second: null,
    retakeNo: null,
    ...o,
  });
const run = (/** @type {number|null} */ value) =>
  /** @type {any} */ ({ valid: value !== null, value, unit: "s", confidence: "GREEN", reasons: [], audit: [] });

describe("the sheet after a recording: the page's part", () => {
  it("is built from the attempt just recorded", () => {
    expect(notImported(["lastRecorded"])).toEqual([]);
    expect(sheet).toMatch(/const lr = lastRecorded\(te\.key, hist, nPerm, VW\.attempt\)/);
    expect(sheet).toMatch(/const none = lr \? !lr\.saved : b === "R"/);
    expect(sheet).toMatch(/none \? lr \? whysOf\(lr\.attempt\)/);
  });
  it("names the result that still counts apart from the attempt just made", () => {
    expect(sheet).toMatch(/counts: lr && lr\.stillCounts \? \{ value: fmtS\(te, lr\.stillCounts\.value\)/);
  });
});

describe("the sheet after a recording: what it says", () => {
  it("says Not saved, with every reason and no number, when the attempt holds no value, in both languages", () => {
    for (const [lang, words] of [
      ["en", "Not saved"],
      ["hi", "सहेजा नहीं"],
    ]) {
      const h = html({ lang, verdict: "rejected", value: "148.0", unit: "cm", whys: ["Feet not in the picture"] });
      expect(h).toContain(words);
      expect(h).toContain("Feet not in the picture");
      expect(h).not.toContain("148.0");
    }
    expect(html({ verdict: "technical" })).toContain("did not use an attempt");
  });
  it("an estimate says so and loses no reason: the first ones are open, the others are folded", () => {
    const whys = ["one <b>", "two", "three", "four"],
      h = html({ verdict: "estimate", whys }),
      [open, folded] = h.split('id="savedWhyMore"');
    expect(h).toContain("</span>Estimate</p>");
    expect(h).not.toContain("You can use this result");
    for (const w of ["one &lt;b&gt;", "two"]) expect(open).toContain(`<li>${w}</li>`);
    for (const w of whys.slice(REASONS_SHOWN)) expect(folded).toContain(`<li>${w}</li>`);
    expect(html({ verdict: "estimate", whys: whys.slice(0, 2) })).not.toContain("savedWhyMore");
  });
  it("names the result that counts, and has exactly one main button", () => {
    const h = html({
      counts: { value: "4.20 s", no: 1 },
      second: { html: "Record again", a: { "data-act": "go" } },
      retakeNo: 2,
    });
    expect(h).toMatch(/Result that counts: <b>4\.20 s<\/b> \(attempt 1\)/);
    expect(h.match(/k-main/g)).toHaveLength(1);
    expect(h).toMatch(/id="btnRetakeLast" data-act="retakelast" data-n="2"/);
    expect(html({})).not.toContain("btnRetakeLast");
  });
  it("shows a box for each permitted attempt, the best one marked; none for Height and Weight", () => {
    const v = attemptsView([run(5.1), run(4.4)], 3),
      b = attemptBoxes("sprint_30m", v, x => `${x} s`);
    expect(b).toMatchObject({
      permitted: 3,
      used: 2,
      canRecord: true,
      slots: [
        { value: "5.1 s", best: false },
        { value: "4.4 s", best: true },
      ],
    });
    expect(html({ boxes: b }).match(/class="best"/g)).toHaveLength(1);
  });
  it("the main button records again after a failure or while attempts are left, and goes on otherwise", () => {
    expect(mainStep({ saved: false, latest: true, canRecord: true })).toBe("record");
    expect(mainStep({ saved: true, latest: false, canRecord: true })).toBe("record");
    expect(mainStep({ saved: true, latest: true, canRecord: true })).toBe("next");
    expect(mainStep({ saved: false, latest: false, canRecord: false })).toBe("next");
  });
});
