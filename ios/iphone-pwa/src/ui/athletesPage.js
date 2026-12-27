// The athletes page, also opened by "One person" and "Group" on the home page. One list, in the look of the session page: for one person every row has its
// own Start; for a group the rows are ticked and one Start is on top. An athlete without a signed consent has Sign in place of Start.
// Pure: data in, HTML out; the buttons use the page's data-act hooks.
import { esc, ICON } from "./kit.js";
import { navHtml } from "./homePage.js";

/** @typedef {{id: number, name: string, line: string, consent: boolean, picked: boolean}} AthleteRow  line: code, age and gender */

/** @param {{lang: string, one: boolean, open: boolean, byTest: boolean, athletes: AthleteRow[], trash: string}} d  open: an assessment is open; trash: the icon @returns {string} */
export function athletesHtml(d) {
  const L = (/** @type {string} */ en, /** @type {string} */ hi) => (d.lang === "hi" ? hi : en), n = d.athletes.filter(a => a.picked && a.consent).length;
  const seg = (/** @type {string} */ act, /** @type {Array<[string, string, boolean]>} */ xs) => `<div class="seg">${xs.map(([v, w, on]) => `<button aria-pressed="${on}" data-act="${act}" data-v="${v}">${w}</button>`).join("")}</div>`;
  const sign = (/** @type {AthleteRow} */ a) => `<button class="sn-b" data-act="consentath" data-a="${a.id}">${L("Sign consent", "सहमति लें")}</button>`;
  const words = (/** @type {AthleteRow} */ a) => `<b>${esc(a.name)}</b><small>${esc(a.line)}</small>`;
  const row = (/** @type {AthleteRow} */ a, /** @type {number} */ i) => d.one
    ? `<div class="sn-r at-r"><span class="sn-n">${i + 1}</span><button class="at-w" data-act="editath" data-a="${a.id}" aria-label="${L("Edit", "बदलें")} ${esc(a.name)}">${words(a)}</button>${a.consent ? `<button class="sn-b at-go" data-act="startone" data-a="${a.id}">${L("Start", "शुरू करें")}</button>` : sign(a)}<button class="at-x" data-act="rmath" data-a="${a.id}" aria-label="${L("Remove", "हटाएँ")} ${esc(a.name)}">${d.trash}</button></div>`
    : `<div class="sn-r at-r">${a.consent ? `<button class="at-p" data-act="pick" data-a="${a.id}" role="checkbox" aria-checked="${a.picked}"><span class="sn-n at-t">${a.picked ? ICON.tick : ""}</span><span class="at-w">${words(a)}</span></button>` : `<span class="sn-n">–</span><span class="at-w">${words(a)}</span>${sign(a)}`}</div>`;
  const list = d.athletes.length ? `<section class="sn-c sn-l">${d.athletes.map(row).join("")}</section>` : `<section class="sn-c"><p class="k-sub">${L("No athletes on this phone yet.", "इस फ़ोन पर अभी कोई एथलीट नहीं।")}</p></section>`;
  const group = d.one || !d.athletes.length ? "" : `<section class="sn-new"><div class="sn-h"><div><small>${L("Group assessment", "समूह मूल्यांकन")}</small><h2>${L(`${n} selected`, `${n} चुने गए`)}</h2></div><button class="sn-b sn-s" data-act="startsession" ${n ? "" : "disabled"}>${L("Start", "शुरू करें")}${ICON.chevRight}</button></div>${seg("order", [["TEST_WISE", L("By test", "टेस्ट के अनुसार"), d.byTest], ["ATHLETE_WISE", L("By athlete", "एथलीट के अनुसार"), !d.byTest]])}</section>`;
  return `<main class="main">
 ${seg("mode", [["indiv", L("One person", "एक व्यक्ति"), d.one], ["coach", L("Group", "समूह"), !d.one]])}
 ${group}
 ${list}
 ${d.open ? `<p class="at-note">${L("Starting a new assessment closes the open one. Its results are kept.", "नया मूल्यांकन शुरू करने पर खुला मूल्यांकन बंद हो जाएगा। उसके नतीजे सुरक्षित रहेंगे।")}</p>` : ""}
</main>${navHtml(d.lang, "athletes")}`;
}

export const ATHLETES_CSS = `
.sn .at-r{min-height:60px;cursor:default}.sn .at-w{flex:1;min-width:0;background:none;padding:8px 0;display:flex;flex-direction:column}.at-w b{font-size:var(--t-m);font-weight:600;line-height:1.3;overflow-wrap:anywhere}
.sn .at-go{background:var(--sn-a);color:#fff}.sn .at-r .sn-b{height:36px;padding:0 14px}
.sn .at-x{width:32px;height:44px;margin-right:-8px;padding:0;background:none;color:var(--k-grey);display:grid;place-items:center}.at-x svg{width:18px;height:18px}
.sn .at-p{flex:1;display:flex;align-items:center;gap:12px;background:none;padding:0}.at-p[aria-checked=true] .at-t{background:var(--sn-a);color:#fff}
.at-note{margin:0 6px;font-size:var(--t-xs);color:var(--k-grey)}
.sn .sn-new .seg{background:rgba(255,255,255,.18);margin-top:2px}.sn .sn-new .seg button{color:#fff}.sn .sn-new .seg button[aria-pressed=true]{background:#fff;color:#2F3B66}
.sn .sn-b:disabled{opacity:.5}
`;
