// The session page: who is next and which test, how much is done, and one list, by test or by athlete. A row opens the people (or the tests) in it, so
// anything can be done out of order; what is done shows its value. Pure: data in, HTML out, built from src/ui/kit.js; the buttons use the page's data-act hooks.
import { esc, kProgress, ICON } from "./kit.js";

/**
 * @typedef {{athleteId: number, testKey: string, title: string, value: string|null, mark: string}} SessionCell  title: the person or the test; value: null when not done, mark: the small sign of how good it is (safe HTML)
 * @typedef {{no: string, title: string, sub: string, cells: SessionCell[]}} SessionGroup  one test with its people, or one person with the tests
 * @typedef {{lang: string, done: number, total: number, next: null | {athleteId: number, name: string, testKey: string, test: string, how: "camera"|"hand"|"planned"},
 *   counts: Array<{mark: string, label: string, n: number}>, retests: number, single: boolean, by: "stations"|"athletes", groups: SessionGroup[]}} SessionData
 *   single: one athlete, so the tests open at once; counts: how many of each kind (their marks are safe HTML)
 */

/** @param {SessionData} d @returns {string} */
export function sessionHtml(d) {
  const L = (/** @type {string} */ en, /** @type {string} */ hi) => (d.lang === "hi" ? hi : en), nx = d.next;
  const open = (/** @type {number} */ a, /** @type {string} */ t) => `type="button" data-act="open" data-a="${a}" data-t="${esc(t)}"`;
  const report = (/** @type {string} */ words) => `<button type="button" class="sn-b" data-act="viewreport">${ICON.sheet}${words}</button>`;
  const words = nx
    ? `<h2>${esc(nx.test)}</h2>${d.single ? "" : `<p>${esc(nx.name)}</p>`}`
    : `<h2>${L("All tests done", "सभी टेस्ट हो गए")}</h2>${d.retests ? `<p>${L(`${d.retests} re-tests suggested`, `${d.retests} दोबारा टेस्ट सुझाए गए`)}</p>` : ""}`;
  const start = nx ? `<button class="sn-b sn-s" ${open(nx.athleteId, nx.testKey)}>${L("Start", "शुरू करें")}${ICON.chevRight}</button>` : report(L("View report", "रिपोर्ट देखें"));
  const row = (/** @type {SessionCell} */ c, /** @type {string} */ no) => `<button class="k-row" ${open(c.athleteId, c.testKey)}>${no ? `<span class="k-ico">${no}</span>` : ""}<span class="k-tx">${esc(c.title)}</span>${c.value !== null ? `<span class="sn-v">${c.mark}${esc(c.value)}</span>` : ""}${ICON.chevRight}</button>`;
  const list = d.single
    ? d.groups.flatMap(g => g.cells.map(c => row(c, esc(g.no)))).join("")
    : d.groups.map(g => {
      const left = g.cells.filter(c => c.value === null).length;
      return `<details class="sn-g" data-key="g${esc(g.no)}-${d.by}"><summary class="k-row"><span class="k-ico">${esc(g.no)}</span><span class="k-tx">${esc(g.title)}${g.sub ? `<small class="sn-sub">${esc(g.sub)}</small>` : ""}</span><span class="sn-v">${left ? L(`${left} left`, `${left} बाकी`) : `${ICON.tick}${L("Done", "हो गया")}`}</span>${ICON.chevDown}</summary><div class="sn-in">${g.cells.map(c => row(c, "")).join("")}</div></details>`;
    }).join("");
  const seg = d.single ? "" : `<div class="seg">${[["stations", L("By test", "टेस्ट के अनुसार")], ["athletes", L("By athlete", "एथलीट के अनुसार")]].map(([v, w]) => `<button aria-pressed="${d.by === v}" data-act="list" data-v="${v}">${w}</button>`).join("")}</div>`;
  return `<main class="main">
 <section class="k-blue sn-new"><div class="sn-h"><div>${words}</div>${start}</div>
  <div role="progressbar" aria-label="${L("Tests done", "हुए टेस्ट")}" aria-valuemin="0" aria-valuenow="${d.done}" aria-valuemax="${d.total}">${kProgress(d.done, d.total)}</div><small>${`${d.done} / ${d.total}`}</small></section>
 ${d.done ? `<section class="k-card sn-res"><div>${d.counts.map(c => `<span><b>${c.n}</b><small>${c.mark}${c.label}</small></span>`).join("")}</div>${nx ? report(L("Report card", "रिपोर्ट कार्ड")) : ""}</section>` : ""}
 ${seg}
 <section class="k-card k-lines">${list}</section>
</main>`;
}

export const SESSION_CSS = `
.sn,.sn .bar{background:var(--k-page)}.sn{--sn-a:var(--k-accent)}
.sn .main{gap:12px;padding:6px 16px 28px}

.sn-h{display:flex;align-items:center;gap:12px;margin-bottom:16px}.sn-h>div{flex:1;min-width:0}
.sn .main{gap:12px;padding:6px 16px 28px}.sn .bar .k-round{background:var(--k-card);color:var(--k-ink);box-shadow:none}
.sn-res{display:flex;flex-direction:column;gap:14px}.sn-res>div{display:grid;grid-template-columns:repeat(3,1fr)}.sn-res>div span+span{border-left:1px solid var(--k-line);padding-left:14px}
.sn-v{display:inline-flex;align-items:center;gap:5px;font-size:var(--t-s);color:var(--k-grey);white-space:nowrap}.sn-in{padding:0 0 8px 44px}.sn-in .k-row{min-height:44px}.sn-in .k-tx{font-size:var(--t-s);font-weight:400}
.sn-res b{display:block;font-size:var(--t-l);line-height:1.3}.sn-res small{display:flex;align-items:center;gap:5px}.sn-res .sn-b{justify-content:center}
.sn .seg{background:var(--k-line)}.sn .seg button{min-height:44px;text-align:center}
.sn-v{display:inline-flex;align-items:center;gap:5px;font-size:var(--t-s);color:var(--k-grey);white-space:nowrap}
.sn .sn-sub{display:block;font-weight:400}
.sn-g[open]>summary>svg:last-child{transform:rotate(180deg)}.sn-in{padding:0 0 8px 42px}
`;
