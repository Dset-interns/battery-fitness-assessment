// The home page: who is next and which test, one main button to go on, and under it the few other things an assessor starts from here.
// What is only read now and then (the ten tests, video and privacy) is folded away. Pure: data in, HTML out, built from src/ui/kit.js;
// the buttons use the page's own data-act hooks.
import { kBack, kBtn, kFold, kProgress, kRow, ICON, esc } from "./kit.js";

/**
 * @typedef {{
 *   lang: string, themeLabel: string, athletes: number, assessor: string, offlineReady: boolean, version: string, built: string, team: string,
 *   session: null | {date: string|null, done: number, total: number, next: null | {athleteId: number, name: string, testKey: string, test: string, how: "camera"|"hand"|"planned"}},
 *   tests: Array<{no: number, name: string, how: "camera"|"hand"|"planned"}>
 * }} HomeData  session.date: null when the assessment is from today
 */

/** @param {HomeData} d @returns {string} */
export function homeHtml(d) {
  const L = (/** @type {string} */ en, /** @type {string} */ hi) => (d.lang === "hi" ? hi : en), s = d.session, nx = s && s.next;
  const how = { camera: L("With the camera", "कैमरे से"), hand: L("Typed in by hand", "हाथ से दर्ज"), planned: L("Not available yet", "अभी उपलब्ध नहीं") };
  const row = (/** @type {string} */ icon, /** @type {string} */ title, /** @type {string} */ sub, /** @type {Record<string, any>} */ a) => kRow({ icon, title, sub, end: "chev", tag: "button", ...a });
  const count = s ? `${kProgress(s.done, s.total)}<p class="k-sub">${L(`${s.done} of ${s.total} tests done`, `${s.total} में से ${s.done} टेस्ट हुए`)}${s.date ? ` · ${esc(s.date)}` : ""}</p>` : "";
  const top = nx
    ? `<p class="k-sub">${L("Next", "अगला")}</p><h1 class="k-h1">${esc(nx.name)}</h1><div>${row(nx.how === "camera" ? ICON.camera : ICON.ruler, esc(nx.test), how[nx.how], { "data-act": "open", "data-a": nx.athleteId, "data-t": nx.testKey })}</div>${count}`
    : s ? `<h1 class="k-h1">${L("All tests done", "सभी टेस्ट हो गए")}</h1>${count}`
      : `<h1 class="k-h1">${L("Fitness assessment", "फिटनेस मूल्यांकन")}</h1><p class="k-sub">${d.athletes
        ? L(`${d.athletes} ${d.athletes === 1 ? "athlete" : "athletes"} on this phone. No assessment is running.`, `इस फ़ोन पर ${d.athletes} एथलीट। कोई मूल्यांकन नहीं चल रहा।`)
        : L("Add the athletes first, then test them one by one.", "पहले एथलीट जोड़ें, फिर एक-एक करके टेस्ट लें।")}</p>`;
  const privacy = L("Video is processed on this phone. It stays on this phone unless you choose to upload it to the SAI or NeGD servers.", "वीडियो इसी फ़ोन पर प्रोसेस होता है। जब तक आप उसे SAI या NeGD सर्वर पर अपलोड करना न चुनें, वह इसी फ़ोन पर रहता है।");
  const partly = L("The 30 m, shuttle, endurance and ball tests already work without internet. The other tests need the pose models, which are saved with the app files.", "30 मी, शटल, सहनशक्ति और गेंद टेस्ट बिना इंटरनेट के पहले से चलते हैं। बाकी टेस्ट को पोज़ मॉडल चाहिए, जो ऐप की फ़ाइलों के साथ सहेजे जाते हैं।");
  const main = s ? (nx ? L("Continue assessment", "मूल्यांकन जारी रखें") : L("Open the assessment", "मूल्यांकन खोलें")) : d.athletes ? L("Start assessment", "मूल्यांकन शुरू करें") : L("Add the first athlete", "पहला एथलीट जोड़ें");
  return `<div class="scr hm">
<header class="bar"><div class="sai grow"><span class="lg"><img src="sai-logo.png" alt="SAI"></span><div><b>Sports Authority of India</b><span>${L("Battery Fitness Assessment", "बैटरी फिटनेस मूल्यांकन")}</span></div></div>${kBtn(d.lang === "en" ? "हिन्दी" : "English", "plain", { "data-act": "lang" })}${kBack(`${L("Theme", "थीम")}: ${d.themeLabel}`, { "data-act": "theme" }, { icon: ICON.sun, right: true })}</header>
<main class="main">
 <section class="hm-top">${top}</section>
 ${d.offlineReady ? "" : `<p class="hm-note"><b>${L("One-time setup for offline use.", "ऑफ़लाइन उपयोग के लिए एक बार का सेटअप।")}</b> ${L("Keep the app open with internet once, until all its files are saved on this phone.", "एक बार इंटरनेट के साथ ऐप खुला रखें, जब तक इसकी सभी फ़ाइलें इस फ़ोन पर सहेज न ली जाएँ।")}</p>`}
 <nav>
  ${row(ICON.plus, L("Add athlete", "एथलीट जोड़ें"), L("Name, age, school and ID", "नाम, आयु, स्कूल और ID"), { "data-act": "go", "data-s": "register" })}
  ${s ? row(ICON.start, L("New assessment", "नया मूल्यांकन"), L("Choose the athletes and the order", "एथलीट और क्रम चुनें"), { "data-act": "newsession" }) : ""}
  ${row(ICON.sheet, L("Report card", "रिपोर्ट कार्ड"), s && s.done ? L("View and download the report", "रिपोर्ट देखें और डाउनलोड करें") : L("Available after you record a test", "टेस्ट दर्ज होने के बाद उपलब्ध"), { "data-act": "viewreport" })}
  ${row(ICON.person, d.assessor ? esc(d.assessor) : L("Assessor login", "मूल्यांकनकर्ता लॉगिन"), d.assessor ? L("Assessor, printed on every report", "मूल्यांकनकर्ता, हर रिपोर्ट पर छपता है") : L("Your name on every report", "हर रिपोर्ट पर आपका नाम"), { "data-act": "go", "data-s": "login" })}
 </nav>
 <div>
  ${kFold(L("The ten tests", "दस टेस्ट"), d.tests.map(x => kRow({ icon: String(x.no), title: esc(x.name), sub: how[x.how] })).join(""))}
  ${kFold(d.offlineReady ? L("Works offline", "ऑफ़लाइन काम करता है") : L("Offline and video", "ऑफ़लाइन और वीडियो"), `<p class="k-sub">${d.offlineReady ? "" : `${partly} `}${privacy}</p>`)}
 </div>
 <footer class="hm-foot"><span class="dset"><img src="dset_logo.png" alt="DSeT Consulting">${L("Built by DSeT Consulting", "DSeT Consulting द्वारा निर्मित")}</span><p>${L("National Hackathon on AI-Powered Battery Fitness Assessment · NeGD · MeitY · MYAS", "AI-संचालित बैटरी फिटनेस मूल्यांकन पर राष्ट्रीय हैकथॉन · NeGD · MeitY · MYAS")}</p>${kBtn(`${L("About", "ऐप के बारे में")} · ${L("Version", "संस्करण")} ${esc(d.version)} · ${L("built", "निर्माण")} ${esc(d.built)} · ${esc(d.team)}`, "link", { "data-act": "go", "data-s": "about" })}</footer>
</main>
<div class="k-bar k-fix">${kBtn(main, "main", { "data-act": "startflow" })}</div></div>`;
}

export const HOME_CSS = `
.hm,.hm .bar{background:var(--k-card)}
.hm .bar{gap:8px;padding-left:20px;padding-right:20px;min-height:calc(var(--st) + 68px)}
.hm .sai{min-width:0}.hm .sai b{font-size:var(--t-s)}.hm .sai div span{font-size:var(--t-xs)}
.hm .main{gap:24px;padding:16px 20px 28px}
.hm-top{display:flex;flex-direction:column;gap:8px}.hm-top .k-h1{overflow-wrap:anywhere}
.hm-note{padding:14px;border-radius:16px;background:var(--k-chip);color:var(--k-ink);font-size:var(--t-s)}
.hm-foot{display:flex;flex-direction:column;gap:8px;font-size:var(--t-xs);color:var(--k-grey)}.hm-foot .dset{font-size:var(--t-xs)}
`;
