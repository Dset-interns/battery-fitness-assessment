// The home page (src/ui/homePage.js): who is next is on it, one main button, and nothing the old page offered is missing.
import { describe, it, expect } from "vitest";
import { homeHtml } from "@src/ui/homePage.js";

/** @typedef {import("@src/ui/homePage.js").HomeData} HomeData */
const base = /** @type {HomeData} */ ({ lang: "en", themeLabel: "Auto", athletes: 2, assessor: "", offlineReady: true, version: "1.0", built: "2026-12-25", team: "Team",
  session: null, tests: [{ no: 1, name: "Height", how: "camera" }, { no: 2, name: "Weight", how: "hand" }] });
const running = /** @type {HomeData} */ ({ ...base, session: { date: null, done: 3, total: 20, next: { athleteId: 7, name: "<b>Asha", testKey: "height", test: "Height", how: "camera" } } });

describe("home page", () => {
  it("shows the next athlete and test, a tap opens that test, and a name cannot bring markup in", () => {
    const h = homeHtml(running);
    expect(h).toContain('data-act="open" data-a="7" data-t="height"'); expect(h).toContain("&lt;b&gt;Asha"); expect(h).not.toContain("<b>Asha");
    expect(h).toContain("3 of 20 tests done");
  });
  it("has one main button in every state, with words that fit it", () => {
    const done = /** @type {HomeData} */ ({ ...base, session: { date: "24 Dec 2026", done: 20, total: 20, next: null } });
    for (const [d, words] of /** @type {[HomeData, string][]} */ ([[base, "Start assessment"], [{ ...base, athletes: 0 }, "Add the first athlete"], [running, "Continue assessment"], [done, "Open the assessment"]])) {
      const h = homeHtml(d); expect(h.match(/k-main/g)).toHaveLength(1); expect(h).toContain(`k-main" data-act="startflow">${words}<`);
    }
    expect(homeHtml(done), "an assessment from another day says its date").toContain("24 Dec 2026");
  });
  it("keeps every way in: add athlete, new assessment, report, login, about, language, theme", () => {
    const h = homeHtml(running);
    for (const a of ['data-s="register"', 'data-act="newsession"', 'data-act="viewreport"', 'data-s="login"', 'data-s="about"', 'data-act="lang"', 'data-act="theme"']) expect(h.split(a), a).toHaveLength(2);
    expect(homeHtml(base)).not.toContain('data-act="newsession"');
  });
  it("says openly when the app is not yet ready for offline use", () => {
    expect(homeHtml(base)).not.toContain("One-time setup"); expect(homeHtml({ ...base, offlineReady: false })).toContain("One-time setup for offline use.");
  });
  it("is in Hindi when the app is", () => {
    const h = homeHtml({ ...running, lang: "hi" }); expect(h).toContain("मूल्यांकन जारी रखें"); expect(h).not.toMatch(/Continue|Add athlete|tests done|Report card/);
  });
});
