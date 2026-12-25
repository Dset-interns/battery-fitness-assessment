// The session page: who is next and which test, how much is done, and one list, by test or by athlete. A row opens the people (or the tests) in it, so
// anything can be done out of order; what is done shows its value. Pure: data in, HTML out, built from src/ui/kit.js; the buttons use the page's data-act hooks.
import { esc, kBtn, kProgress, kRow, ICON } from "./kit.js";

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
  const top = nx
    ? `<p class="k-sub">${L("Next", "अगला")}</p><h2 class="k-h1">${esc(nx.name)}</h2>${kRow({ tag: "button", icon: nx.how === "camera" ? ICON.camera : ICON.ruler, title: esc(nx.test), sub: nx.how === "camera" ? L("With the camera", "कैमरे से") : L("Measure, then enter the result", "मापें, फिर परिणाम दर्ज करें"), end: "chev", "data-act": "open", "data-a": nx.athleteId, "data-t": nx.testKey })}`
    : `<h2 class="k-h1">${L("All tests done", "सभी टेस्ट हो गए")}</h2>${d.retests ? `<p class="k-sub">${L(`${d.retests} re-tests are suggested. Run them now, or leave them noted on the reports.`, `${d.retests} दोबारा टेस्ट सुझाए गए हैं। अभी लें, या रिपोर्ट में लिखा रहने दें।`)}</p>` : ""}`;
  const counts = d.counts.filter(c => c.n).map(c => `<span>${c.mark}${c.label} ${c.n}</span>`).join("");
  const cell = (/** @type {SessionCell} */ c, /** @type {string} */ icon) => kRow({ tag: "button", icon, title: esc(c.title), sub: c.value !== null ? `<span class="sn-v">${c.mark}${esc(c.value)}</span>` : L("Not done yet", "अभी नहीं हुआ"), end: "chev", "data-act": "open", "data-a": c.athleteId, "data-t": c.testKey });
  const list = d.single
    ? d.groups.flatMap(g => g.cells.map(c => cell(c, esc(g.no)))).join("")
    : d.groups.map(g => {
      const left = g.cells.filter(c => c.value === null).length;
      return `<details class="k-fold sn-g"><summary><span class="k-ico">${esc(g.no)}</span><span class="k-tx"><b>${esc(g.title)}</b><small>${g.sub ? esc(g.sub) + " · " : ""}${left ? L(`${left} left`, `${left} बाकी`) : L("Done", "हो गया")}</small></span>${left ? "" : `<span class="k-tick on">${ICON.tick}</span>`}<span class="k-chev">${ICON.chevDown}</span></summary><div class="sn-in">${g.cells.map(c => cell(c, c.value !== null ? ICON.tick : ICON.start)).join("")}</div></details>`;
    }).join("");
  const seg = d.single ? "" : `<div class="seg">${[["stations", L("By test", "टेस्ट के अनुसार")], ["athletes", L("By athlete", "एथलीट के अनुसार")]].map(([v, w]) => `<button aria-pressed="${d.by === v}" data-act="list" data-v="${v}">${w}</button>`).join("")}</div>`;
  const report = { "data-act": "viewreport" };
  return `<main class="main">
 <section class="hm-top">${top}<div role="progressbar" aria-label="${L("Tests done", "हुए टेस्ट")}" aria-valuemin="0" aria-valuenow="${d.done}" aria-valuemax="${d.total}">${kProgress(d.done, d.total)}</div><p class="k-sub">${L(`${d.done} of ${d.total} tests done`, `${d.total} में से ${d.done} टेस्ट हुए`)}</p>${counts ? `<p class="sn-c">${counts}</p>` : ""}</section>
 ${seg}
 <div class="list">${list}</div>
 <div>${nx && d.done ? kRow({ tag: "button", icon: ICON.sheet, title: L("Report card", "रिपोर्ट कार्ड"), sub: L("What is recorded so far", "अब तक जो दर्ज है"), end: "chev", ...report }) : ""}
 ${kRow({ tag: "button", icon: ICON.start, title: L("New assessment", "नया मूल्यांकन"), sub: L("Choose the athletes and the order", "एथलीट और क्रम चुनें"), end: "chev", "data-act": "newsession" })}</div>
</main>
<div class="bb">${nx ? kBtn(`${L("Next", "अगला")}: ${esc(nx.test)} · ${esc(nx.name.split(" ")[0])}`, "main", { "data-act": "open", "data-a": String(nx.athleteId), "data-t": nx.testKey }) : kBtn(L("View report", "रिपोर्ट देखें"), "main", report)}</div>`;
}

export const SESSION_CSS = `
.sn-c{margin:0;display:flex;flex-wrap:wrap;gap:4px 14px;font-size:var(--t-xs);color:var(--k-grey)}.sn-c span,.sn-v{display:inline-flex;align-items:center;gap:5px}
.sn-g summary{justify-content:flex-start;padding:10px 0}.sn-g .k-ico,.list>.k-row .k-ico{font-weight:600;font-size:var(--t-s)}
.sn-g:first-child{border-top:0}.sn-g summary .k-chev{margin-left:2px}.sn-in{padding:0 0 10px 48px}
`;
