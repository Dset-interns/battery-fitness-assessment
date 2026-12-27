// The home page (src/ui/homePage.js) starts an assessment and shows counts only; settings, the athletes and the session have their own pages.
import { describe, it, expect } from "vitest";
import { homeHtml } from "@src/ui/homePage.js";
import { settingsHtml } from "@src/ui/settingsPage.js";
import { athletesHtml } from "@src/ui/athletesPage.js";

/** @typedef {import("@src/ui/homePage.js").HomeData} HomeData */
const base = /** @type {HomeData} */ ({ lang: "en", dark: false, hour: 9, assessor: "", session: null, athletes: 12, reports: 7, noConsent: 0, retests: 0, offlineReady: true });
const open = { done: 3, total: 20, measured: 2, estimates: 1, rejected: 0 };
const settings = /** @type {import("@src/ui/settingsPage.js").SettingsData} */ ({ lang: "en", themeLabel: "Auto", assessor: "<i>Meera", offlineReady: true, version: "1.0", tests: [{ no: 1, name: "Height", how: "camera" }] });

describe("home page", () => {
  it("one person or a group can be started in every state, and the menu leads to the three other pages", () => {
    for (const session of [null, open, { ...open, done: 20 }]) {
      const h = homeHtml({ ...base, session }); for (const a of ['data-act="newone"', 'data-act="newgroup"', 'data-act="lang"', 'data-act="dark"']) expect(h.split(a), a).toHaveLength(2);
      const nav = h.slice(h.indexOf("<nav")); expect(nav.match(/<button/g)).toHaveLength(3); for (const a of ['data-s="athletes"', 'data-act="viewreport"', 'data-s="settings"', 'aria-current="page"']) expect(nav).toContain(a);
      expect(h, "no single test is opened from here").not.toContain('data-act="open"');
    }
  });
  it("the open assessment: how far it is and its results; nothing of it when none is open", () => {
    expect(homeHtml(base)).not.toMatch(/startflow|Results so far/);
    const h = homeHtml({ ...base, session: open }); expect(h).toContain("Continue assessment"); expect(h).toContain("3 of 20 tests done"); expect(h).toContain("width:15%"); expect(h).toContain("Results so far"); expect(h).toContain("<b>2</b><small>Measured</small>");
    expect(homeHtml({ ...base, session: { ...open, done: 20 } })).toContain("Open the last assessment"); expect(homeHtml({ ...base, session: { ...open, done: 0, total: 0 } })).toContain("width:0%");
  });
  it("what is waiting is listed with its number, or it says that nothing is", () => {
    expect(homeHtml(base)).toContain("Nothing is waiting."); const h = homeHtml({ ...base, noConsent: 2, retests: 3 }); expect(h).toContain("Consent to sign: 2"); expect(h).toContain("Tests to repeat: 3"); expect(h).not.toContain("Nothing is waiting.");
  });
  it("greets by the hour; the assessor's name cannot bring markup in", () => { for (const [hour, w] of /** @type {[number, string][]} */ ([[9, "morning"], [12, "afternoon"], [17, "evening"]])) expect(homeHtml({ ...base, hour })).toContain(`Good ${w}`); expect(homeHtml({ ...base, assessor: "<i>Meera" })).toContain("&lt;i&gt;Meera"); });
  it("says openly when the app is not yet ready for offline use", () => { expect(homeHtml(base)).not.toContain("offline"); expect(homeHtml({ ...base, offlineReady: false })).toContain("Keep the app open with internet once"); });
  it("is in Hindi when the app is", () => { const h = homeHtml({ ...base, lang: "hi", session: open, noConsent: 1, retests: 1 }); expect(h).toContain("मूल्यांकन जारी रखें"); expect(h).not.toMatch(/Continue|Athletes|Reports|Settings|Consent|repeat|Measured|Good /); });
});
describe("settings and athletes", () => {
  it("settings has the assessor, the theme, about, the ten tests and the video note; a name cannot bring markup in", () => {
    const h = settingsHtml(settings); for (const a of ['data-s="login"', 'data-act="theme"', 'data-s="about"', "The ten tests", "Works offline."]) expect(h).toContain(a); expect(h).toContain("&lt;i&gt;Meera"); expect(settingsHtml({ ...settings, offlineReady: false })).toContain("not ready for offline use yet");
  });
  const asha = { id: 1, name: "Asha <b>", line: "P1", consent: true, picked: true }, ravi = { id: 2, name: "Ravi", line: "P2", consent: false, picked: true };
  const page = (/** @type {any} */ o = {}) => athletesHtml({ lang: "en", trash: "", one: true, open: false, byTest: true, athletes: [asha, ravi], ...o });
  it("one person: a tap on the name edits, Start is on the row, and Sign consent in its place when it is not signed", () => {
    const h = page(); expect(h).toContain('data-act="editath" data-a="1"'); expect(h).toContain('data-act="startone" data-a="1"'); expect(h).not.toContain('data-act="startone" data-a="2"'); expect(h).toContain('data-act="consentath" data-a="2"'); expect(h.match(/Sign consent/g)).toHaveLength(1); expect(h).toContain("Asha &lt;b&gt;"); expect(h).not.toContain('data-act="startsession"');
  });
  it("a group: only athletes with consent can be ticked and are counted; Start waits for one", () => {
    const h = page({ one: false }); expect(h).toContain('data-act="pick" data-a="1"'); expect(h).not.toContain('data-act="pick" data-a="2"'); expect(h).toContain("1 selected"); expect(h).toMatch(/data-act="startsession" >/);
    const none = page({ one: false, athletes: [{ ...asha, picked: false }, ravi] }); expect(none).toContain("0 selected"); expect(none).toContain('data-act="startsession" disabled');
  });
  it("says that a new assessment closes the open one, and that there is nobody yet", () => { expect(page()).not.toContain("closes the open one"); expect(page({ open: true })).toContain("closes the open one"); const h = page({ one: false, athletes: [] }); expect(h).toContain("No athletes on this phone yet."); expect(h).not.toContain("startsession"); });
});
