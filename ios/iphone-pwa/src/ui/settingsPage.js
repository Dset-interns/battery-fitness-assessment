// The settings page and the list of athletes, both reached from the home page. Settings: who is assessing, language, theme, what is good to know once
// (the ten tests, offline use and video), and about the app. Pure: data in, HTML out, built from src/ui/kit.js; the buttons use the page's data-act hooks.
import { esc, kBtn, kFold, kRow, ICON } from "./kit.js";

/** @typedef {{lang: string, themeLabel: string, assessor: string, offlineReady: boolean, version: string, tests: Array<{no: number, name: string, how: "camera"|"hand"|"planned"}>}} SettingsData */

/** The page under its title bar. @param {SettingsData} d @returns {string} */
export function settingsHtml(d) {
  const L = (/** @type {string} */ en, /** @type {string} */ hi) => (d.lang === "hi" ? hi : en);
  const how = { camera: L("With the camera", "कैमरे से"), hand: L("Typed in by hand", "हाथ से दर्ज"), planned: L("Not available yet", "अभी उपलब्ध नहीं") };
  const row = (/** @type {string} */ icon, /** @type {string} */ title, /** @type {string} */ sub, /** @type {Record<string, string>} */ a) => kRow({ icon, title, sub, end: "chev", tag: "button", ...a });
  const privacy = L("Video is processed on this phone. It stays on this phone unless you choose to upload it to the SAI or NeGD servers.", "वीडियो इसी फ़ोन पर प्रोसेस होता है। जब तक आप उसे SAI या NeGD सर्वर पर अपलोड करना न चुनें, वह इसी फ़ोन पर रहता है।");
  const partly = L("The app is not ready for offline use yet: keep it open with internet once. The 30 m, shuttle, endurance and ball tests already work without internet; the others need the pose models.", "ऐप अभी ऑफ़लाइन उपयोग के लिए तैयार नहीं है: एक बार इंटरनेट के साथ खुला रखें। 30 मी, शटल, सहनशक्ति और गेंद टेस्ट बिना इंटरनेट के पहले से चलते हैं; बाकी को पोज़ मॉडल चाहिए।");
  return `<main class="main">
 <div>${row(ICON.person, L("Assessor and server", "मूल्यांकनकर्ता और सर्वर"), d.assessor ? esc(d.assessor) : L("Add your name, it is printed on every report", "अपना नाम जोड़ें, यह हर रिपोर्ट पर छपता है"), { "data-act": "go", "data-s": "login" })}
 ${row(ICON.sun, L("Theme", "थीम"), esc(d.themeLabel), { "data-act": "theme" })}
 ${row(ICON.gear, L("About the app", "ऐप के बारे में"), `${L("Version", "संस्करण")} ${esc(d.version)}`, { "data-act": "go", "data-s": "about" })}</div>
 <div>${kFold(L("The ten tests", "दस टेस्ट"), d.tests.map(x => kRow({ icon: String(x.no), title: esc(x.name), sub: how[x.how] })).join(""))}
 ${kFold(L("Offline and video", "ऑफ़लाइन और वीडियो"), `<p class="k-sub">${d.offlineReady ? L("Works offline.", "ऑफ़लाइन काम करता है।") : partly} ${privacy}</p>`)}</div>
</main>`;
}

/**
 * The athletes on this phone: a tap edits one, or opens the consent form when it is not signed yet.
 * @param {{lang: string, athletes: Array<{id: number, name: string, line: string, consent: boolean}>, trash: string}} d  line: code, age and gender; trash: the icon
 * @returns {string}
 */
export function athletesHtml(d) {
  const L = (/** @type {string} */ en, /** @type {string} */ hi) => (d.lang === "hi" ? hi : en);
  const rows = d.athletes.map(a => `<div class="lirow"><button class="li" data-act="${a.consent ? "editath" : "consentath"}" data-a="${a.id}"><span class="grow"><span class="t">${esc(a.name)}</span><span class="d">${esc(a.line)}</span></span>${a.consent ? "" : `<span class="tag warn">${L("Consent needed", "सहमति चाहिए")}</span>`}</button><button class="ib" data-act="rmath" data-a="${a.id}" aria-label="${L("Remove", "हटाएँ")} ${esc(a.name)}">${d.trash}</button></div>`).join("");
  return `<main class="main">${rows ? `<div class="list">${rows}</div>` : `<p class="k-sub">${L("No athletes on this phone yet.", "इस फ़ोन पर अभी कोई एथलीट नहीं।")}</p>`}</main>
<div class="bb">${kBtn(`${ICON.plus}${L("Add athlete", "एथलीट जोड़ें")}`, "main", { "data-act": "addath" })}</div>`;
}
