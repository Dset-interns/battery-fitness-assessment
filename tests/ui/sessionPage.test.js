// The session page (src/ui/sessionPage.js): who is next, how much is done, and a list where anything can be opened out of order.
import { describe, it, expect } from "vitest";
import { sessionHtml } from "@src/ui/sessionPage.js";

const cell = (/** @type {number} */ a, /** @type {string} */ title, /** @type {string|null} */ value) => ({ athleteId: a, testKey: "height", title, value, mark: "" });
const data = (/** @type {any} */ o = {}) => ({ lang: "en", done: 1, total: 4, next: { athleteId: 2, name: "Ravi <b>", testKey: "height", test: "Height", how: "camera" }, counts: [{ mark: "", label: "Measured", n: 1 }, { mark: "", label: "Rejected", n: 0 }],
  retests: 0, single: false, by: "stations", groups: [{ no: "1", title: "Height", sub: "", cells: [cell(1, "Asha", "150.2 cm"), cell(2, "Ravi <b>", null)] }], ...o });

describe("the session page", () => {
  it("the main button opens the next person's test; names are escaped; only kinds that exist are counted", () => {
    const h = sessionHtml(data());
    expect(h).toMatch(/<div class="bb"><button[^>]*data-act="open" data-a="2" data-t="height">Next: Height · Ravi</); expect(h).not.toContain("<b>&lt;"); expect(h).toContain("Ravi &lt;b&gt;");
    expect(h).toContain("1 of 4 tests done"); expect(h).toContain("Measured 1"); expect(h).not.toContain("Rejected");
  });
  it("every person in a test can be opened, done or not; a done one shows its value", () => {
    const h = sessionHtml(data()); expect(h).toMatch(/data-a="1" data-t="height"/); expect(h).toContain("150.2 cm"); expect(h).toContain("Not done yet"); expect(h).toContain("1 left");
  });
  it("one athlete: the tests open at once, with no switch between the two lists", () => { const h = sessionHtml(data({ single: true })); expect(h).not.toContain("<details"); expect(h).not.toContain('data-act="list"'); });
  it("all done: the main button is the report, and suggested re-tests are named", () => { const h = sessionHtml(data({ next: null, done: 4, retests: 2 })); expect(h).toContain("All tests done"); expect(h).toContain("2 re-tests are suggested"); expect(h).toMatch(/<div class="bb"><button[^>]*data-act="viewreport"/); });
});
