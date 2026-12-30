// The settings page: who is assessing, language, theme, what is good to know once (the ten tests, offline use and
// video), and about the app. Pure: data in, HTML out, built from src/ui/parts/kit.js; the buttons use the page's
// data-act hooks.
import { ICON, esc } from "../parts/kit.js";
import { navHtml } from "./homePage.js";

/**
 * @typedef {{lang: string, themeLabel: string, assessor: string, offlineReady: boolean, version: string, tests:
 *   Array<{no: number, name: string, how: "camera"|"hand"|"planned"}>}} SettingsData
 */

/** The page under its title bar. @param {SettingsData} d @returns {string} */
export function settingsHtml(d) {
  const L = (/** @type {string} */ en, /** @type {string} */ hi) => (d.lang === "hi" ? hi : en);
  const how = { camera: L("Camera", "कैमरा"), hand: L("By hand", "हाथ से"), planned: L("Not yet", "अभी नहीं") };
  const row = (
    /** @type {string} */ icon,
    /** @type {string} */ title,
    /** @type {string} */ value,
    /** @type {string} */ act,
  ) =>
    `<button class="k-row" ${act}><span class="k-ico">${icon}</span><span class="k-tx">${title}</span><span class="sn-v">${value}</span>${ICON.chevRight}</button>`;
  const fold = (/** @type {string} */ icon, /** @type {string} */ title, /** @type {string} */ body) =>
    `<details class="sn-g"><summary class="k-row"><span class="k-ico">${icon}</span><span class="k-tx">${title}</span>${ICON.chevDown}</summary><div class="sn-in">${body}</div></details>`;
  const privacy = L(
    "Video is processed on this phone. It stays on this phone unless you choose to upload it to the SAI or NeGD servers.",
    "वीडियो इसी फ़ोन पर प्रोसेस होता है। जब तक आप उसे SAI या NeGD सर्वर पर अपलोड करना न चुनें, वह इसी फ़ोन पर रहता है।",
  );
  const partly = L("Not ready offline yet. Connect to the internet once.", "अभी ऑफ़लाइन तैयार नहीं। एक बार इंटरनेट से जोड़ें।");
  return `<main class="main">
 <div class="lit-sheet"><section class="k-card k-lines">${row(ICON.person, L("Assessor and server", "मूल्यांकनकर्ता और सर्वर"), d.assessor ? esc(d.assessor) : L("Add name", "नाम जोड़ें"), 'data-act="go" data-s="login"')}${row(ICON.sun, L("Theme", "थीम"), esc(d.themeLabel), 'data-act="theme"')}${row(ICON.gear, L("About the app", "ऐप के बारे में"), esc(d.version), 'data-act="go" data-s="about"')}</section>
 <section class="k-card k-lines">${fold(ICON.list, L("The ten tests", "दस टेस्ट"), d.tests.map(x => `<div class="k-row"><span class="k-tx">${x.no}. ${esc(x.name)}</span><span class="sn-v">${how[x.how]}</span></div>`).join(""))}${fold(ICON.camera, L("Offline and video", "ऑफ़लाइन और वीडियो"), `<p class="k-sub">${d.offlineReady ? L("Works offline.", "ऑफ़लाइन काम करता है।") : partly} ${privacy}</p>`)}</section></div>
</main>${navHtml(d.lang, "settings")}`;
}
