// The session page (src/ui/screens/sessionPage.js): who is next, how much is done, and a list where anything can be
// opened out of order.
import { describe, it, expect } from "vitest";
import { sessionHtml } from "@src/ui/screens/sessionPage.js";

const cell = (/** @type {number} */ a, /** @type {string} */ title, /** @type {string|null} */ value) => ({
  athleteId: a,
  testKey: "height",
  title,
  value,
  mark: "",
});
const data = (/** @type {any} */ o = {}) => ({
  lang: "en",
  done: 1,
  total: 4,
  next: { athleteId: 2, name: "Ravi <b>", testKey: "height", test: "Height", how: "camera" },
  counts: [
    { mark: "", label: "Measured", n: 1 },
    { mark: "", label: "Rejected", n: 0 },
  ],
  retests: 0,
  single: false,
  by: "stations",
  groups: [{ no: "1", title: "Height", sub: "", cells: [cell(1, "Asha", "150.2 cm"), cell(2, "Ravi <b>", null)] }],
  ...o,
});

describe("the session page", () => {
  it("the main button opens the next person's test; names are escaped; the results so far are counted", () => {
    const h = sessionHtml(data());
    expect(h.match(/sn-s"/g)).toHaveLength(1);
    expect(h).toMatch(
      /<h2>Height<\/h2><p>Ravi &lt;b&gt;<\/p><\/div><button class="sn-b sn-s"[^>]*data-act="open" data-a="2" data-t="height">Start</,
    );
    expect(h).not.toContain("Ravi <b>");
    expect(h).toContain("1 / 4");
    expect(h).toContain("<b>1</b><small>Measured</small>");
    expect(sessionHtml(data({ done: 0 })), "no results card before the first result").not.toContain("Measured");
  });
  it("by athlete: the participant code stands under the name, for the daily log", () => {
    const h = sessionHtml(
      data({ by: "athletes", groups: [{ no: "1", title: "Asha", sub: "P482913", cells: [cell(1, "Height", null)] }] }),
    );
    expect(h).toMatch(/Asha<small class="sn-sub">P482913<\/small>/);
    expect(sessionHtml(data())).not.toContain("sn-sub");
  });
  it("every person in a test can be opened, done or not; a done one shows its value", () => {
    const h = sessionHtml(data());
    expect(h).toMatch(/data-a="1" data-t="height"/);
    expect(h).toMatch(/data-a="2" data-t="height"><span class="k-tx">/);
    expect(h.match(/150\.2 cm/g)).toHaveLength(1);
    expect(h).toMatch(/Ravi &lt;b&gt;<\/span><svg/);
    expect(h).toContain("1 left");
  });
  it("one athlete: the tests open at once, with no switch between the two lists", () => {
    const h = sessionHtml(data({ single: true }));
    expect(h).not.toContain("<details");
    expect(h).not.toContain('data-act="list"');
  });
  it("all done: the main button is the report, and suggested re-tests are named", () => {
    const h = sessionHtml(data({ next: null, done: 4, retests: 2 }));
    expect(h).toContain("All tests done");
    expect(h).toContain("2 re-tests suggested");
    expect(h).toMatch(/<section class="k-blue sn-new">.*?<button[^>]*data-act="viewreport"/);
    expect(h).not.toContain('sn-s"');
  });
});
