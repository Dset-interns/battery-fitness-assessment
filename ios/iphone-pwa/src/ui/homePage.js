// The home page: a start page and nothing more (owner, 25 Dec 2026: "it should be simple, no details of an individual test"). One drawing, one main
// button, and the three places to go: athletes, reports, settings. Who is next and what is done is on the session page. Pure: data in, HTML out, built from
// src/ui/kit.js; the buttons use the page's own data-act hooks.
import { kBtn, kRow, ICON } from "./kit.js";
import { heroSvg, ground, runner } from "../tests/shared/heroParts.js";

/** @typedef {{lang: string, session: "none"|"running"|"done", offlineReady: boolean}} HomeData */

/** Three athletes on one ground line: one runs, one jumps up, one jumps far. */
const DRAWING = `<path class="ln" d="M240 130L243 100L236 72L252 42M243 100L256 128M236 72L220 92"/><circle class="hd" cx="232" cy="58" r="10"/><path class="ar" d="M274 118V62M267 70L274 61L281 70"/>
<path class="ln" d="M330 108L316 84L334 60M316 84L340 98L336 120L350 122M331 66L358 62"/><circle class="hd" cx="342" cy="48" r="10"/>`;

/** @param {HomeData} d @returns {string} */
export function homeHtml(d) {
  const L = (/** @type {string} */ en, /** @type {string} */ hi) => (d.lang === "hi" ? hi : en);
  const row = (/** @type {string} */ icon, /** @type {string} */ title, /** @type {Record<string, string>} */ a) => kRow({ icon, title, end: "chev", tag: "button", ...a });
  const main = { none: L("Start assessment", "मूल्यांकन शुरू करें"), running: L("Continue assessment", "मूल्यांकन जारी रखें"), done: L("Open the assessment", "मूल्यांकन खोलें") }[d.session];
  return `<div class="scr hm">
<header class="bar"><div class="sai grow"><span class="lg"><img src="sai-logo.png" alt="SAI"></span><div><b>${L("Sports Authority of India", "भारतीय खेल प्राधिकरण")}</b></div></div>${kBtn(d.lang === "en" ? "हिन्दी" : "English", "plain", { "data-act": "lang" })}</header>
<div class="hm-hero">${heroSvg(L("Three athletes: one runs, one jumps up, one jumps forward", "तीन एथलीट: एक दौड़ता है, एक ऊपर कूदता है, एक आगे कूदता है"), ground(150) + runner(96, 168, 0.62) + DRAWING)}</div>
<main class="main">
 <div><h1 class="k-h1">${L("Fitness assessment", "फिटनेस मूल्यांकन")}</h1><p class="k-sub">${L("Ten tests, one phone", "दस टेस्ट, एक फ़ोन")}</p></div>
 <nav>${row(ICON.person, L("Athletes", "एथलीट"), { "data-act": "go", "data-s": "athletes" })}${row(ICON.sheet, L("Reports", "रिपोर्ट"), { "data-act": "viewreport" })}${row(ICON.gear, L("Settings", "सेटिंग"), { "data-act": "go", "data-s": "settings" })}</nav>
 ${d.offlineReady ? "" : `<p class="k-sub">${L("Keep the app open with internet once, so that it also works offline.", "एक बार इंटरनेट के साथ ऐप खुला रखें, ताकि यह ऑफ़लाइन भी चले।")}</p>`}
</main>
<div class="k-bar k-fix">${kBtn(main, "main", { "data-act": "startflow" })}</div></div>`;
}

export const HOME_CSS = `
.hm{--hp-line:#DCDEE2;background:var(--k-card)}:root[data-theme=dark] .hm{--hp-line:#343B47}
.hm .bar{background:#E9EAED;gap:8px;padding-left:20px;padding-right:20px;min-height:calc(var(--st) + 68px)}
.hm .sai{min-width:0}.hm .sai b{font-size:var(--t-s)}
.hm-hero{flex:1 1 260px;min-height:180px;max-height:380px;display:flex;align-items:flex-end;background:#E9EAED;overflow:hidden}
.hm-hero .hp2-svg{height:auto;flex:1}
:root[data-theme=dark] .hm .bar,:root[data-theme=dark] .hm-hero{background:#1B1F26}
.hm .main{flex:0 0 auto;gap:18px;padding:26px 20px 24px;background:var(--k-card);border-radius:28px 28px 0 0;margin-top:-28px;position:relative}
.hm-top{display:flex;flex-direction:column;gap:8px}.hm-top .k-h1{overflow-wrap:anywhere}
`;
