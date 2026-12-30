// The athletes page, also opened by "One person" and "Group" on the home page. One list, in the look of the
// session page: a tap on a person starts, with edit and remove beside it; for a group the rows are ticked and one
// Start is on top. An athlete without a signed consent has Sign in place of Start. Pure: data in, HTML out; the
// buttons use the page's data-act hooks.
import { ICON, esc } from "../parts/kit.js";
import { navHtml } from "./homePage.js";

/**
 * @typedef {{id: number, name: string, line: string, consent: boolean, picked: boolean}} AthleteRow line: code,
 *   age and gender
 */

/**
 * @param {{lang: string, one: boolean, athletes: AthleteRow[], trash: string}} d trash: the
 *   icon
 * @returns {string}
 */
export function athletesHtml(d) {
  const L = (/** @type {string} */ en, /** @type {string} */ hi) => (d.lang === "hi" ? hi : en);
  const n = d.athletes.filter(a => a.picked && a.consent).length;
  const seg = (/** @type {string} */ act, /** @type {Array<[string, string, boolean]>} */ xs) =>
    `<div class="seg">${xs.map(([v, w, on]) => `<button aria-pressed="${on}" data-act="${act}" data-v="${v}">${w}</button>`).join("")}</div>`;
  const sign = (/** @type {AthleteRow} */ a) =>
    `<button class="sn-b" data-act="consentath" data-a="${a.id}">${L("Sign consent", "सहमति लें")}</button>`;
  // the code only where a name is there twice
  const twice = (/** @type {AthleteRow} */ a) => d.athletes.filter(b => b.name.trim() === a.name.trim()).length > 1;
  const words = (/** @type {AthleteRow} */ a) =>
    `<b>${esc(a.name)}</b>${twice(a) ? `<small>${esc(a.line)}</small>` : ""}`;
  const row = (/** @type {AthleteRow} */ a, /** @type {number} */ i) =>
    d.one
      ? `<div class="k-row at-r" data-key="a${a.id}"><button class="at-p" data-act="${a.consent ? "startone" : "consentath"}" data-a="${a.id}"><span class="k-ico">${i + 1}</span><span class="at-w">${words(a)}</span></button>${a.consent ? "" : sign(a)}<button class="at-x" data-act="editath" data-a="${a.id}" aria-label="${L("Edit", "बदलें")} ${esc(a.name)}">${ICON.pen}</button><button class="at-x" data-act="rmath" data-a="${a.id}" aria-label="${L("Remove", "हटाएँ")} ${esc(a.name)}">${d.trash}</button></div>`
      : `<div class="k-row at-r" data-key="a${a.id}">${a.consent ? `<button class="at-p" data-act="pick" data-a="${a.id}" role="checkbox" aria-checked="${a.picked}"><span class="k-ico at-t">${ICON.tick}</span><span class="at-w">${words(a)}</span></button>` : `<span class="k-ico">–</span><span class="at-w">${words(a)}</span>${sign(a)}`}</div>`;
  const list = d.athletes.length
    ? `<section class="k-card k-lines">${d.athletes.map(row).join("")}</section>`
    : `<section class="k-card"><p class="k-sub">${L("No athletes on this phone yet.", "इस फ़ोन पर अभी कोई एथलीट नहीं।")}</p></section>`;
  // by test or by athlete is chosen on the page of the assessment
  const start =
    d.one || !d.athletes.length
      ? ""
      : `<div class="lit-go sn-new"><button aria-label="${L(`Start, ${n} selected`, `शुरू करें, ${n} चुने गए`)}" data-act="startsession" ${n ? "" : "disabled"}><b>${L("Start", "शुरू करें")}</b>${n ? `<span>${n}</span>` : ""}${ICON.chevRight}</button></div>`;
  return `<main class="main${start ? " lit-long" : ""}">
 <div class="lit-top sn-new">${seg("mode", [
   ["indiv", L("One person", "एक व्यक्ति"), d.one],
   ["coach", L("Group", "समूह"), !d.one],
 ])}</div>
 <div class="lit-sheet">${list}</div>
</main>${start}${navHtml(d.lang, "athletes")}`;
}
