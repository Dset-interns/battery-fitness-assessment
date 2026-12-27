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
    ? `<small>${L("Next", "अगला")}</small><h2>${esc(nx.test)}</h2><p>${esc(nx.name)} · ${nx.how === "camera" ? L("With the camera", "कैमरे से") : L("Enter by hand", "हाथ से दर्ज करें")}</p>`
    : `<small>${L("Finished", "पूरा हुआ")}</small><h2>${L("All tests done", "सभी टेस्ट हो गए")}</h2>${d.retests ? `<p>${L(`${d.retests} re-tests are suggested. Run them now, or leave them noted on the reports.`, `${d.retests} दोबारा टेस्ट सुझाए गए हैं। अभी लें, या रिपोर्ट में लिखा रहने दें।`)}</p>` : ""}`;
  const start = nx ? `<button class="sn-b sn-s" ${open(nx.athleteId, nx.testKey)}>${L("Start", "शुरू करें")}${ICON.chevRight}</button>` : report(L("View report", "रिपोर्ट देखें"));
  const row = (/** @type {SessionCell} */ c, /** @type {string} */ no) => `<button class="sn-r" ${open(c.athleteId, c.testKey)}>${no ? `<span class="sn-n">${no}</span>` : ""}<span class="sn-t">${esc(c.title)}</span>${c.value !== null ? `<span class="sn-v">${c.mark}${esc(c.value)}</span>` : ""}${ICON.chevRight}</button>`;
  const list = d.single
    ? d.groups.flatMap(g => g.cells.map(c => row(c, esc(g.no)))).join("")
    : d.groups.map(g => {
      const left = g.cells.filter(c => c.value === null).length;
      return `<details class="sn-g"><summary class="sn-r"><span class="sn-n">${esc(g.no)}</span><span class="sn-t">${esc(g.title)}${g.sub ? `<small class="sn-sub">${esc(g.sub)}</small>` : ""}</span><span class="sn-v">${left ? L(`${left} left`, `${left} बाकी`) : `${ICON.tick}${L("Done", "हो गया")}`}</span>${ICON.chevDown}</summary><div class="sn-in">${g.cells.map(c => row(c, "")).join("")}</div></details>`;
    }).join("");
  const seg = d.single ? "" : `<div class="seg">${[["stations", L("By test", "टेस्ट के अनुसार")], ["athletes", L("By athlete", "एथलीट के अनुसार")]].map(([v, w]) => `<button aria-pressed="${d.by === v}" data-act="list" data-v="${v}">${w}</button>`).join("")}</div>`;
  return `<main class="main">
 <section class="sn-new"><div class="sn-h"><div>${words}</div>${start}</div>
  <div role="progressbar" aria-label="${L("Tests done", "हुए टेस्ट")}" aria-valuemin="0" aria-valuenow="${d.done}" aria-valuemax="${d.total}">${kProgress(d.done, d.total)}</div><small>${L(`${d.done} of ${d.total} tests done`, `${d.total} में से ${d.done} टेस्ट हुए`)}</small></section>
 ${d.done ? `<section class="sn-c sn-res"><div>${d.counts.map(c => `<span><b>${c.n}</b><small>${c.mark}${c.label}</small></span>`).join("")}</div>${nx ? report(L("Report card", "रिपोर्ट कार्ड")) : ""}</section>` : ""}
 ${seg}
 <section class="sn-c sn-l">${list}</section>
</main>`;
}

export const SESSION_CSS = `
.sn,.sn .bar{background:var(--k-page)}.sn{--sn-a:var(--k-accent)}
.sn .bar .ib{background:var(--k-card)}.sn .main{gap:12px;padding:6px 16px 28px}
.sn button{font:inherit;color:inherit;border:0;text-align:left}.sn small{font-size:var(--t-xs);color:var(--k-grey)}
.sn-new{background:var(--sn-a);color:#fff;border-radius:20px;padding:18px}.sn .sn-new small{color:#fff;opacity:.85}
.sn-new h2{font-size:var(--t-l);font-weight:700;margin:2px 0}.sn-new p{font-size:var(--t-s);margin:0;overflow-wrap:anywhere}
.sn-h{display:flex;align-items:center;gap:12px;margin-bottom:16px}.sn-h>div{flex:1;min-width:0}
.sn .sn-b{height:40px;padding:0 16px;border-radius:20px;background:var(--k-chip);font-size:var(--t-s);font-weight:600;display:inline-flex;align-items:center;gap:7px;flex:none}.sn .sn-new .sn-b{background:#fff;color:#2F3B66}.sn .sn-s{padding-right:10px}
.sn-new .k-progress{height:6px;border-radius:3px;background:rgba(255,255,255,.28);margin-bottom:6px}.sn-new .k-progress i{background:#fff}
.sn-c{background:var(--k-card);border-radius:18px;padding:14px 16px}
.sn-res{display:flex;flex-direction:column;gap:14px}.sn-res>div{display:grid;grid-template-columns:repeat(3,1fr)}.sn-res>div span+span{border-left:1px solid var(--k-line);padding-left:14px}
.sn-res b{display:block;font-size:var(--t-l);line-height:1.3}.sn-res small{display:flex;align-items:center;gap:5px}.sn-res .sn-b{justify-content:center}
.sn .seg{background:var(--k-line)}.sn .seg button{min-height:38px;text-align:center}
.sn .sn-l{padding:4px 16px}.sn .sn-r{width:100%;min-height:52px;padding:6px 0;background:none;display:flex;align-items:center;gap:12px;list-style:none;cursor:pointer}.sn-r::-webkit-details-marker{display:none}
.sn-l>*+*{border-top:1px solid var(--k-line)!important}.sn-r>svg{color:var(--k-grey);flex:none}
.sn-n{width:30px;height:30px;border-radius:10px;background:var(--k-chip);display:grid;place-items:center;font-size:var(--t-s);font-weight:600;flex:none}
.sn-t{flex:1;min-width:0;font-size:var(--t-m);font-weight:600;line-height:1.3;overflow-wrap:anywhere}.sn-v{display:inline-flex;align-items:center;gap:5px;font-size:var(--t-s);color:var(--k-grey);white-space:nowrap}
.sn .sn-sub{display:block;font-weight:400}
.sn-g[open]>summary>svg:last-child{transform:rotate(180deg)}.sn-in{padding:0 0 8px 42px}.sn-in .sn-r{min-height:44px}.sn-in .sn-t{font-size:var(--t-s);font-weight:400}
`;
