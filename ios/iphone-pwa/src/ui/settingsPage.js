// The settings page: who is assessing, language, theme, what is good to know once
// (the ten tests, offline use and video), and about the app. Pure: data in, HTML out, built from src/ui/kit.js; the buttons use the page's data-act hooks.
import { esc, ICON } from "./kit.js";
import { navHtml } from "./homePage.js";

/** @typedef {{lang: string, themeLabel: string, assessor: string, offlineReady: boolean, version: string, tests: Array<{no: number, name: string, how: "camera"|"hand"|"planned"}>}} SettingsData */

/** The page under its title bar. @param {SettingsData} d @returns {string} */
export function settingsHtml(d) {
  const L = (/** @type {string} */ en, /** @type {string} */ hi) => (d.lang === "hi" ? hi : en);
  const how = { camera: L("Camera", "कैमरा"), hand: L("By hand", "हाथ से"), planned: L("Not yet", "अभी नहीं") };
  const row = (/** @type {string} */ icon, /** @type {string} */ title, /** @type {string} */ value, /** @type {string} */ act) => `<button class="sn-r" ${act}><span class="sn-n">${icon}</span><span class="sn-t">${title}</span><span class="sn-v">${value}</span>${ICON.chevRight}</button>`;
  const fold = (/** @type {string} */ icon, /** @type {string} */ title, /** @type {string} */ body) => `<details class="sn-g"><summary class="sn-r"><span class="sn-n">${icon}</span><span class="sn-t">${title}</span>${ICON.chevDown}</summary><div class="sn-in">${body}</div></details>`;
  const privacy = L("Video is processed on this phone. It stays on this phone unless you choose to upload it to the SAI or NeGD servers.", "वीडियो इसी फ़ोन पर प्रोसेस होता है। जब तक आप उसे SAI या NeGD सर्वर पर अपलोड करना न चुनें, वह इसी फ़ोन पर रहता है।");
  const partly = L("The app is not ready for offline use yet: keep it open with internet once. The 30 m, shuttle, endurance and ball tests already work without internet; the others need the pose models.", "ऐप अभी ऑफ़लाइन उपयोग के लिए तैयार नहीं है: एक बार इंटरनेट के साथ खुला रखें। 30 मी, शटल, सहनशक्ति और गेंद टेस्ट बिना इंटरनेट के पहले से चलते हैं; बाकी को पोज़ मॉडल चाहिए।");
  return `<main class="main">
 <section class="sn-c sn-l">${row(ICON.person, L("Assessor and server", "मूल्यांकनकर्ता और सर्वर"), d.assessor ? esc(d.assessor) : L("Add name", "नाम जोड़ें"), 'data-act="go" data-s="login"')}${row(ICON.sun, L("Theme", "थीम"), esc(d.themeLabel), 'data-act="theme"')}${row(ICON.gear, L("About the app", "ऐप के बारे में"), esc(d.version), 'data-act="go" data-s="about"')}</section>
 <section class="sn-c sn-l">${fold(ICON.list, L("The ten tests", "दस टेस्ट"), d.tests.map(x => `<div class="sn-r"><span class="sn-t">${x.no}. ${esc(x.name)}</span><span class="sn-v">${how[x.how]}</span></div>`).join(""))}${fold(ICON.camera, L("Offline and video", "ऑफ़लाइन और वीडियो"), `<p class="k-sub">${d.offlineReady ? L("Works offline.", "ऑफ़लाइन काम करता है।") : partly} ${privacy}</p>`)}</section>
</main>${navHtml(d.lang, "settings")}`;
}
