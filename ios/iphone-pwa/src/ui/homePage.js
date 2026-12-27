// The home page (layout chosen by the owner, 25 Dec 2026): a main card that starts a new assessment for one person or a group, the open assessment with
// its progress, the athletes and the reports with their counts, what is waiting, and a small menu at the bottom. Counts only: no athlete and no single test
// is named here. Pure: data in, HTML out; the buttons use the page's data-act hooks.
import { esc, ICON } from "./kit.js";

/** @typedef {{lang: string, dark: boolean, hour: number, assessor: string, session: null|{done: number, total: number, measured: number, estimates: number, rejected: number}, athletes: number, reports: number, noConsent: number, retests: number, offlineReady: boolean}} HomeData */

const HOUSE = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/></svg>';
const MOON = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/></svg>';
const NOON = 12, EVENING = 17;      // the hours the greeting changes at; own design

/** The small menu at the bottom of the main pages. @param {string} lang @param {"home"|"athletes"|"reports"|"settings"} at  the page shown @returns {string} */
export function navHtml(lang, at) {
  const L = (/** @type {string} */ en, /** @type {string} */ hi) => (lang === "hi" ? hi : en);
  const items = [["home", HOUSE, L("Home", "होम"), 'data-act="go" data-s="home"'], ["athletes", ICON.people, L("Athletes", "एथलीट"), 'data-act="go" data-s="athletes"'], ["reports", ICON.sheet, L("Reports", "रिपोर्ट"), 'data-act="viewreport"'], ["settings", ICON.gear, L("Settings", "सेटिंग"), 'data-act="go" data-s="settings"']];
  return `<nav class="hm-nav">${items.map(([k, icon, name, act]) => (k === at ? `<b aria-current="page">${icon}${name}</b>` : `<button ${act} aria-label="${name}">${icon}</button>`)).join("")}</nav>`;
}

/** @param {HomeData} d @returns {string} */
export function homeHtml(d) {
  const L = (/** @type {string} */ en, /** @type {string} */ hi) => (d.lang === "hi" ? hi : en), s = d.session;
  const hello = d.hour < NOON ? L("Good morning", "सुप्रभात") : d.hour < EVENING ? L("Good afternoon", "नमस्ते") : L("Good evening", "शुभ संध्या");
  const count = (/** @type {string} */ icon, /** @type {number} */ n, /** @type {string} */ name, /** @type {string} */ act) => `<button class="hm-c hm-n" ${act}><span class="hm-i">${icon}</span><span><b>${n}</b><small>${name}</small></span></button>`;
  const todo = (/** @type {string} */ icon, /** @type {string} */ text, /** @type {string} */ act) => `<button class="hm-t" ${act}><span class="hm-i">${icon}</span><span>${text}</span>${ICON.chevRight}</button>`;
  const waiting = [
    d.noConsent ? todo(ICON.person, `${L("Consent to sign", "सहमति बाकी")}: ${d.noConsent}`, 'data-act="go" data-s="athletes"') : "",
    d.retests ? todo(ICON.refresh, `${L("Tests to repeat", "दोहराने वाले टेस्ट")}: ${d.retests}`, 'data-act="startflow"') : "",
    d.offlineReady ? "" : `<div class="hm-t"><span class="hm-i">${ICON.sun}</span><span>${L("Keep the app open with internet once, so that it works offline", "एक बार इंटरनेट के साथ ऐप खुला रखें, ताकि यह ऑफ़लाइन चले")}</span></div>`,
  ].join("");
  return `<div class="scr hm">
<main class="main">
 <div class="hm-bar"><span class="hm-sai"><img src="sai-logo.png" alt="Sports Authority of India"></span><button class="hm-l hm-d" data-act="dark" aria-label="${d.dark ? L("Light mode", "लाइट मोड") : L("Dark mode", "डार्क मोड")}">${d.dark ? ICON.sun : MOON}</button><button class="hm-l" data-act="lang">${d.lang === "en" ? "हिन्दी" : "English"}</button></div>
 <div class="hm-top"><small>${hello}${d.assessor ? `, ${esc(d.assessor)}` : ""}</small><h1>${L("Fitness assessment", "फिटनेस मूल्यांकन")}</h1></div>
 <section class="hm-new"><small>${L("New assessment", "नया मूल्यांकन")}</small><h2>${L("Who are you testing today?", "आज किसका टेस्ट है?")}</h2><div><button data-act="newone">${ICON.person}${L("One person", "एक व्यक्ति")}</button><button data-act="newgroup">${ICON.people}${L("Group", "समूह")}</button></div></section>
 ${s ? `<button class="hm-c hm-go" data-act="startflow"><span><b>${s.done < s.total ? L("Continue assessment", "मूल्यांकन जारी रखें") : L("Open the last assessment", "पिछला मूल्यांकन खोलें")}</b><i><i style="width:${s.total ? Math.round(100 * s.done / s.total) : 0}%"></i></i><small>${L(`${s.done} of ${s.total} tests done`, `${s.total} में से ${s.done} टेस्ट हुए`)}</small></span>${ICON.chevRight}</button>` : ""}
 <div class="hm-two">${count(ICON.people, d.athletes, L("Athletes", "एथलीट"), 'data-act="go" data-s="athletes"')}${count(ICON.sheet, d.reports, L("Reports", "रिपोर्ट"), 'data-act="viewreport"')}</div>
 ${s ? `<section class="hm-c"><h3>${L("Results so far", "अब तक के नतीजे")}</h3><div class="hm-r">${[[s.measured, L("Measured", "मापे गए")], [s.estimates, L("Estimates", "अनुमान")], [s.rejected, L("Rejected", "अस्वीकृत")]].map(([n, w]) => `<span><b>${n}</b><small>${w}</small></span>`).join("")}</div></section>` : ""}
 <section class="hm-c hm-todo"><h3>${L("To do", "बाकी काम")}</h3>${waiting || `<p>${L("Nothing is waiting.", "कुछ बाकी नहीं है।")}</p>`}</section>
 <p class="hm-by"><img src="dset_logo.png" alt="">${L("Built by DSeT Consulting", "DSeT Consulting द्वारा निर्मित")}</p>
</main>
${navHtml(d.lang, "home")}</div>`;
}

export const HOME_CSS = `
.hm{background:var(--k-page);height:100dvh;--hm-a:var(--k-accent)}
.hm button{font:inherit;border:0;color:inherit;text-align:left}.hm small{font-size:var(--t-xs);color:var(--k-grey)}
.hm .main{flex:1;min-height:0;overflow:auto;display:flex;flex-direction:column;gap:12px;padding:calc(var(--st) + 14px) 16px 96px}.hm .main>*{flex:none}
.hm-bar{display:flex;align-items:center;gap:8px;margin:0 4px}.hm-sai{margin-right:auto;display:flex}.hm-sai{border-radius:12px;padding:4px 8px;margin-left:-8px}.hm-sai img{height:36px;display:block}:root[data-theme=dark] .hm-sai{background:#fff}.hm-bar{height:44px}
.hm .hm-l.hm-d{width:40px;padding:0;border-radius:50%;display:grid;place-items:center}.hm-d svg{display:block;width:20px;height:20px}.hm-by{margin:2px 0 0;display:flex;align-items:center;justify-content:center;gap:8px;font-size:var(--t-xs);color:var(--k-grey)}.hm-by img{height:18px}
.hm-top{margin:0 4px 2px}.hm-top h1{font-size:var(--t-l);font-weight:700;margin:0}
.hm .hm-l{background:var(--k-card);border-radius:20px;height:40px;padding:0 16px;font-size:var(--t-s);font-weight:600}
.hm-new{background:var(--hm-a);color:#fff;border-radius:20px;padding:20px 18px}.hm-new small{color:#fff;opacity:.8}.hm-new h2{font-size:var(--t-l);font-weight:700;margin:4px 0 18px}
.hm-new div{display:flex;gap:8px}.hm .hm-new button{height:40px;padding:0 16px;border-radius:20px;background:#fff;color:#2F3B66;font-size:var(--t-s);font-weight:600;display:flex;gap:8px;align-items:center}
.hm-c{background:var(--k-card);border-radius:18px;padding:14px 16px}.hm-c b{font-size:var(--t-m);font-weight:650}
.hm-go{display:flex;align-items:center;gap:14px}.hm-go>span{flex:1}.hm-go i{display:block;height:6px;border-radius:3px;background:var(--k-line)}.hm-go i i{background:var(--hm-a)}.hm-go>span>i{margin:8px 0 5px}
.hm-two{display:grid;grid-template-columns:1fr 1fr;gap:10px}.hm-n{display:flex;flex-direction:column;gap:12px}.hm-n b,.hm-n small{display:block;line-height:1.25}.hm-n b{font-size:var(--t-l)}
.hm-i{width:36px;height:36px;border-radius:12px;background:var(--k-chip);display:grid;place-items:center;flex:none}
.hm-r{display:grid;grid-template-columns:repeat(3,1fr);margin-top:8px}.hm-r span+span{border-left:1px solid var(--k-line);padding-left:14px}.hm-r b,.hm-r small{display:block;line-height:1.3}.hm-r b{font-size:var(--t-l)}
.hm-c h3{font-size:var(--t-s);font-weight:650;margin:0 0 2px}.hm-todo p{font-size:var(--t-s);color:var(--k-grey);margin:4px 0}
.hm .hm-t{display:flex;align-items:center;gap:12px;width:100%;background:none;padding:8px 0;font-size:var(--t-s)}.hm-t+.hm-t{border-top:1px solid var(--k-line)}.hm-t>span:nth-child(2){flex:1}
.hm-nav{--hm-a:var(--k-accent);z-index:7;position:fixed;left:16px;right:16px;bottom:calc(14px + env(safe-area-inset-bottom));height:56px;border-radius:28px;background:var(--k-card);border:1px solid var(--k-line);display:flex;align-items:center;justify-content:space-between;padding:0 7px}

.hm-nav b svg{width:18px;height:18px}.hm-nav b{height:42px;padding:0 16px;border-radius:21px;background:var(--hm-a);color:#fff;font-size:var(--t-s);font-weight:600;display:flex;gap:7px;align-items:center}
.hm-nav button{border:0;padding:0;color:var(--k-ink);width:64px;height:48px;background:none;display:grid;place-items:center}
`;
