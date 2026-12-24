// Weight: the one page of the test (src/tests/weight/weightPage.js).
import { describe, it, expect } from "vitest";
import { weightPageHtml, weightMissing } from "@src/tests/weight/weightPage.js";
import { readingsOf } from "@src/tests/shared/testPage.js";

const base = { lang: "en", who: "A <b>", val: "46", photoUrl: null, latest: null, earlier: [] };

describe("the Weight page", () => {
  it("is one field in kg with the drawing, three hints, Save and Cancel, and no camera button", () => {
    const h = weightPageHtml(base);
    expect(h).toMatch(/data-f2="val" value="46"[^>]*aria-label="Weight in kg"/); expect(h).toContain('<span class="hpm-u">kg</span>');
    expect(h).toContain('role="img"'); expect((h.match(/   <li>/g) || [])).toHaveLength(3);
    expect(h).toContain('data-act="savemanual"'); expect((h.match(/data-act="back"/g) || [])).toHaveLength(2);
    expect(h).not.toContain("btnOpenCamera"); expect(h).toContain("A &lt;b&gt;");
    for (const bad of ['class="eyebrow"', 'class="note', "Rung"]) expect(h).not.toContain(bad);
  });
  it("the photo is optional, through the page's own field, and the row says when it is taken", () => {
    const h = weightPageHtml(base);
    expect(h).toMatch(/<label class="wt-photo" for="inp-photo">/); expect(h).toMatch(/<input id="inp-photo" type="file" accept="image\/\*" capture="environment" hidden>/);
    expect(h).toContain("Optional. Whole display, sharp, nobody in it."); expect(h).not.toContain("wt-img"); expect(h).not.toContain('k-tick on');
    const g = weightPageHtml({ ...base, photoUrl: "blob:x" });
    expect(g).toContain("Tap to take it again"); expect(g).toContain('src="blob:x"'); expect(g).toContain('class="k-tick on"');
  });
  it("shows the latest reading, which opens the earlier ones and says the latest counts", () => {
    const { last, earlier } = readingsOf([
      { status: "superseded", no: 1, attempt: { valid: true, value: 45, atMs: 1 } }, { status: "counted", no: 2, attempt: { valid: true, value: 46, atMs: 2 } }], 0, { value: v => v + " kg", why: () => "", when: ms => "t" + ms });
    expect(last && last.no).toBe(2); expect(earlier).toEqual([{ no: 1, kind: "replaced", value: "45 kg", why: "", when: "t1" }]);
    const h = weightPageHtml({ ...base, latest: { value: "46 kg", no: 2, band: "G", when: "t2" }, earlier });
    expect(h).toContain("The latest one counts"); expect(h).toContain("45 kg"); expect(weightPageHtml(base)).not.toContain("hp2-card");
  });
  it("is in Hindi too", () => { const h = weightPageHtml({ ...base, lang: "hi" }); expect(h).toContain("मशीन की रीडिंग"); expect(h).toContain("सहेजें"); expect(weightMissing("hi")).not.toBe(weightMissing("en")); });
});

describe("the readings of a test", () => {
  it("name what happened to each: earlier assessment, set aside, not saved with the reason", () => {
    const { last, earlier } = readingsOf([
      { status: "earlier", no: 1, attempt: { valid: true, value: 1, atMs: 1 } }, { status: "retaken", no: 2, attempt: { valid: true, value: 2, atMs: 2 } },
      { status: "counted", no: 3, attempt: { valid: false, value: null, atMs: 3 } }], 1, { value: String, why: () => "too close", when: String });
    expect(last).toBeNull();
    expect(earlier.map(e => [e.no, e.kind, e.value, e.why])).toEqual([[0, "earlier", "1", ""], [1, "set_aside", "2", ""], [2, "not_saved", null, "too close"]]);
  });
});
