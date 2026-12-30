// The home page (src/ui/screens/homePage.js): one ring for the athlete whose turn it is, two things to do, nothing
// else; settings, the athletes and the session have their own pages.
import { describe, it, expect } from "vitest";
import { homeHtml, navHtml } from "@src/ui/screens/homePage.js";
import { shortName } from "@src/ui/parts/shortName.js";
import { settingsHtml } from "@src/ui/screens/settingsPage.js";
import { athletesHtml } from "@src/ui/screens/athletesPage.js";

/** @typedef {import("@src/ui/screens/homePage.js").HomeData} HomeData */
const base = /** @type {HomeData} */ ({ lang: "en", dark: false, session: null, choosing: false, offlineReady: true });
const open = { done: 3, total: 10, name: "Asha Verma", more: 12 };
const settings = /** @type {import("@src/ui/screens/settingsPage.js").SettingsData} */ ({
  lang: "en",
  themeLabel: "Auto",
  assessor: "<i>Meera",
  offlineReady: true,
  version: "1.0",
  tests: [{ no: 1, name: "Height", how: "camera" }],
});

describe("home page", () => {
  it("in every state: language, day or night, two things to do, and the menu leads to the three other pages", () => {
    for (const session of [null, open, { ...open, done: 10 }]) {
      const h = homeHtml({ ...base, session });
      for (const a of ['data-act="lang"', 'data-act="dark"']) expect(h.split(a), a).toHaveLength(2);
      const two = h.slice(h.indexOf('class="hm-act"'), h.indexOf("</main>"));
      expect(two.match(/<button/g)).toHaveLength(2);
      const nav = h.slice(h.indexOf("<nav"));
      expect(nav.match(/<button/g)).toHaveLength(3);
      for (const a of ['data-s="athletes"', 'data-act="viewreport"', 'data-s="settings"', 'aria-current="page"'])
        expect(nav).toContain(a);
      expect(h, "no single test is opened from here").not.toContain('data-act="open"');
    }
  });
  it("one person or a group can be started in every state: at once, or from the menu of Start new", () => {
    const starts = ['data-act="newone"', 'data-act="newgroup"'];
    for (const a of starts) expect(homeHtml(base).split(a), a).toHaveLength(2);
    for (const session of [open, { ...open, done: 10 }]) {
      const shut = homeHtml({ ...base, session });
      expect(shut).toContain('data-act="modal" data-v="new"');
      const h = homeHtml({ ...base, session, choosing: true });
      for (const a of starts) {
        expect(shut).not.toContain(a);
        expect(h.split(a), a).toHaveLength(2);
      }
      expect(h, "a tap beside the menu shuts it").toContain('class="hm-veil" data-act="back"');
    }
  });
  it("the open assessment: how far the next athlete is; a full one leads to the report; nothing when none is open", () => {
    expect(homeHtml(base)).not.toMatch(/startflow|<small>|data-v="again"/);
    const h = homeHtml({ ...base, session: open });
    expect(h).toContain("<b>3<small>/10</small></b>");
    expect(h).toContain('aria-label="3 of 10 tests done"');
    expect(h).toContain('stroke-dasharray="30 100"');
    expect(h).toMatch(/data-act="startflow">.*<span>Continue</);
    const full = homeHtml({ ...base, session: { ...open, done: 10 } });
    expect(full).toMatch(/data-act="viewreport">.*<span>See report</);
    expect(full).not.toContain("startflow");
    expect(homeHtml({ ...base, session: { ...open, done: 0 } }), "no dot at 0").toMatch(
      /class="hm-arc"[^>]*opacity="0"/,
    );
  });
  it("whose turn it is, short; a group that is done by its number; a name cannot bring markup in", () => {
    const who = (/** @type {object} */ o) =>
      /hm-who">([^\n]*)<\/p>/.exec(homeHtml({ ...base, session: { ...open, ...o } }))?.[1];
    expect(who({})).toBe("Asha");
    expect(who({ name: "", done: 10 })).toBe("12 athletes");
    expect(who({ name: "<b>Al" })).toBe("&lt;b&gt;Al");
  });
  it("says openly when the app is not yet ready for offline use", () => {
    expect(homeHtml(base)).not.toContain("internet");
    expect(homeHtml({ ...base, offlineReady: false })).toContain("Connect to the internet once");
  });
  it("is in Hindi when the app is", () => {
    for (const session of [null, open, { ...open, done: 10, name: "" }]) {
      const h = homeHtml({ ...base, lang: "hi", session, choosing: true, offlineReady: false });
      expect(h).toContain("एक समूह");
      expect(h).not.toMatch(/Continue|Start|report<|One |Athletes|athletes<|Reports|Settings|internet|tests done/);
    }
    expect(homeHtml({ ...base, lang: "hi", session: open })).toContain("जारी रखें");
  });
  it("a name of at most 8 signs: whole when it fits, else the first name, else cut", () => {
    const names = [
      ["Asha", "Asha"],
      ["Om Rao ", "Om Rao"],
      ["Asha Verma", "Asha"],
      ["K. Sample", "Sample"],
      ["S. K. Narayanan", "Narayan…"],
      ["Venkatesh Iyer", "Venkate…"],
      ["Al Bo Cy Du", "Al"],
      ["नारायण कृष्णमूर्ति", "नारायण"],
    ];
    for (const [full, short] of names) expect(shortName(full, 8), full).toBe(short);
  });
});

describe("settings and athletes", () => {
  it("settings has the assessor, the theme, about, the ten tests and the video note; a name cannot bring markup in", () => {
    const h = settingsHtml(settings);
    for (const a of ['data-s="login"', 'data-act="theme"', 'data-s="about"', "The ten tests", "Works offline."])
      expect(h).toContain(a);
    expect(h).toContain("&lt;i&gt;Meera");
    expect(settingsHtml({ ...settings, offlineReady: false })).toContain("Not ready offline yet");
  });
  const asha = { id: 1, name: "Asha <b>", line: "P1", consent: true, picked: true },
    ravi = { id: 2, name: "Ravi", line: "P2", consent: false, picked: true };
  const page = (/** @type {any} */ o = {}) =>
    athletesHtml({ lang: "en", trash: "", one: true, athletes: [asha, ravi], ...o });
  it("one person: a tap on the person starts, edit and remove are icons beside it; without consent the tap asks for it (owner, 27 Dec 2026)", () => {
    const h = page();
    expect(h).toContain('data-act="editath" data-a="1"');
    expect(h).toContain('data-act="startone" data-a="1"');
    expect(h).not.toContain('data-act="startone" data-a="2"');
    expect(h).toContain('data-act="consentath" data-a="2"');
    expect(h.match(/Sign consent/g)).toHaveLength(1);
    expect(h).toContain("Asha &lt;b&gt;");
    expect(h).not.toContain('data-act="startsession"');
  });
  it("a group: only athletes with consent can be ticked and are counted; Start waits for one", () => {
    const h = page({ one: false });
    expect(h).toContain('data-act="pick" data-a="1"');
    expect(h).not.toContain('data-act="pick" data-a="2"');
    expect(h).toContain("1 selected");
    expect(h).toMatch(/data-act="startsession" >/);
    const none = page({ one: false, athletes: [{ ...asha, picked: false }, ravi] });
    expect(none).toContain("0 selected");
    expect(none).toContain('data-act="startsession" disabled');
  });
  it("says that there is nobody yet", () => {
    const h = page({ one: false, athletes: [] });
    expect(h).toContain("No athletes on this phone yet.");
    expect(h).not.toContain("startsession");
  });
});

describe("who built it", () => {
  it("stands under the menu of the four main pages, in both languages", () => {
    for (const at of /** @type {const} */ (["home", "athletes", "reports", "settings"])) {
      expect(navHtml("en", at)).toMatch(/<\/nav><p class="hm-by">Built by DSeT Consulting</);
      expect(navHtml("hi", at)).toContain("DSeT Consulting द्वारा निर्मित");
    }
  });
});
