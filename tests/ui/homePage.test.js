// The home page (src/ui/homePage.js) is a plain start page; what it used to show has its own place: settings, the athletes and the session page.
import { describe, it, expect } from "vitest";
import { homeHtml } from "@src/ui/homePage.js";
import { settingsHtml, athletesHtml } from "@src/ui/settingsPage.js";

/** @typedef {import("@src/ui/homePage.js").HomeData} HomeData */
const base = /** @type {HomeData} */ ({ lang: "en", session: "none", offlineReady: true });
const settings = /** @type {import("@src/ui/settingsPage.js").SettingsData} */ ({ lang: "en", themeLabel: "Auto", assessor: "<i>Meera", offlineReady: true, version: "1.0", tests: [{ no: 1, name: "Height", how: "camera" }] });

describe("home page", () => {
  it("one main button in every state, and three places to go; no athlete, test or progress on it", () => {
    for (const [session, words] of /** @type {[HomeData["session"], string][]} */ ([["none", "Start assessment"], ["running", "Continue assessment"], ["done", "Open the assessment"]])) {
      const h = homeHtml({ ...base, session }); expect(h.match(/k-main/g)).toHaveLength(1); expect(h).toContain(`k-main" data-act="startflow">${words}<`);
      expect(h.match(/class="k-row"/g)).toHaveLength(3); for (const a of ['data-s="athletes"', 'data-act="viewreport"', 'data-s="settings"', 'data-act="lang"']) expect(h).toContain(a);
      expect(h).not.toMatch(/data-act="open"|tests done|k-progress/);
    }
  });
  it("says openly when the app is not yet ready for offline use", () => { expect(homeHtml(base)).not.toContain("offline"); expect(homeHtml({ ...base, offlineReady: false })).toContain("Keep the app open with internet once"); });
  it("is in Hindi when the app is", () => { const h = homeHtml({ ...base, lang: "hi", session: "running" }); expect(h).toContain("मूल्यांकन जारी रखें"); expect(h).not.toMatch(/Continue|Athletes|Reports|Settings/); });
});
describe("settings and athletes", () => {
  it("settings has the assessor, the theme, about, the ten tests and the video note; a name cannot bring markup in", () => {
    const h = settingsHtml(settings); for (const a of ['data-s="login"', 'data-act="theme"', 'data-s="about"', "The ten tests", "Works offline."]) expect(h).toContain(a); expect(h).toContain("&lt;i&gt;Meera"); expect(settingsHtml({ ...settings, offlineReady: false })).toContain("not ready for offline use yet");
  });
  it("a tap on an athlete edits, or opens the consent when it is not signed", () => {
    const h = athletesHtml({ lang: "en", trash: "", athletes: [{ id: 1, name: "Asha", line: "P1", consent: true }, { id: 2, name: "Ravi", line: "P2", consent: false }] });
    expect(h).toContain('data-act="editath" data-a="1"'); expect(h).toContain('data-act="consentath" data-a="2"'); expect(h.match(/Consent needed/g)).toHaveLength(1); expect(h).toContain('data-act="addath"');
  });
});
