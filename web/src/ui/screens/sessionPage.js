// The session page: how much is done (the ring of the home page, small), one list, by test or by athlete, in which the
// next one stands out, and one Start for it. A row opens
// the people (or the tests) in it, so anything can be done out of order; what is done shows its value. Pure: data
// in, HTML out, built from src/ui/parts/kit.js; the buttons use the page's data-act hooks.
import { ICON, esc } from "../parts/kit.js";

/**
 * @typedef {{athleteId: number, testKey: string, title: string, value: string|null, note: string, band?:
 *   string}} SessionCell
 *   title: the person or the test; value: null when not done, band: the class for the coloured edge of its number; note: "Estimate" when it was not fully measured
 * @typedef {{no: string, title: string, sub: string, cells: SessionCell[]}} SessionGroup one test with its
 *   people, or one person with the tests
 * @typedef {{lang: string, done: number, total: number, next: null | {athleteId: number, name: string, testKey:
 *   string, test: string, how: "camera"|"hand"|"planned"}, retests: number, single: boolean, by: "stations"|"athletes", groups: SessionGroup[]}} SessionData
 *   single: one athlete, so the tests open at once
 */

/** @param {SessionData} d @returns {string} */
export function sessionHtml(d) {
  const L = (/** @type {string} */ en, /** @type {string} */ hi) => (d.lang === "hi" ? hi : en);
  const nx = d.next;
  const open = (/** @type {number} */ a, /** @type {string} */ t) =>
    `type="button" data-act="open" data-a="${a}" data-t="${esc(t)}"`;
  const isNext = (/** @type {SessionCell} */ c) => !!nx && c.athleteId === nx.athleteId && c.testKey === nx.testKey;
  const start = nx
    ? `<button class="sn-s" aria-label="${L("Start", "शुरू करें")}: ${esc(nx.test)}" ${open(nx.athleteId, nx.testKey)}><b>${L("Start", "शुरू करें")}</b>${ICON.chevRight}</button>`
    : `<button data-act="viewreport">${ICON.sheet}<b>${L("See report", "रिपोर्ट देखें")}</b></button>`;
  const row = (/** @type {SessionCell} */ c, /** @type {string} */ no) =>
    `<button class="k-row${isNext(c) ? " sn-nx" : ""}${c.band ? ` ${c.band}` : ""}" ${open(c.athleteId, c.testKey)}>${no ? `<span class="k-ico">${no}</span>` : ""}<span class="k-tx">${esc(c.title)}</span>${c.value !== null ? `<span class="sn-v sn-got">${esc(c.value)}${c.note ? `<small>${esc(c.note)}</small>` : ""}</span>` : ""}${ICON.chevRight}</button>`;
  const list = d.single
    ? d.groups.flatMap(g => g.cells.map(c => row(c, esc(g.no)))).join("")
    : d.groups
        .map(g => {
          const left = g.cells.filter(c => c.value === null).length;
          return `<details class="sn-g${g.cells.some(isNext) ? " sn-nx" : ""}${left ? "" : " sn-full"}" data-key="g${esc(g.no)}-${d.by}"><summary class="k-row"><span class="k-ico">${esc(g.no)}</span><span class="k-tx">${esc(g.title)}${g.sub ? `<small class="sn-sub">${esc(g.sub)}</small>` : ""}</span><span class="sn-v">${left ? L(`${left} left`, `${left} बाकी`) : `${ICON.tick}${L("Done", "हो गया")}`}</span>${ICON.chevDown}</summary><div class="sn-in">${g.cells.map(c => row(c, "")).join("")}</div></details>`;
        })
        .join("");
  const seg = d.single
    ? ""
    : `<div class="seg">${[
        ["stations", L("By test", "टेस्ट के अनुसार")],
        ["athletes", L("By athlete", "एथलीट के अनुसार")],
      ]
        .map(([v, w]) => `<button aria-pressed="${d.by === v}" data-act="list" data-v="${v}">${w}</button>`)
        .join("")}</div>`;
  const share = d.total ? Math.round((100 * d.done) / d.total) : 0;
  const ring = `<div class="sn-ring" role="progressbar" aria-label="${L("Tests done", "हुए टेस्ट")}" aria-valuemin="0" aria-valuenow="${d.done}" aria-valuemax="${d.total}"><svg viewBox="0 0 96 96" fill="none" aria-hidden="true"><circle cx="48" cy="48" r="46"/><circle cx="48" cy="48" r="46" data-ring="session|${d.by}|${d.total}|${d.groups.map(g => esc(g.title)).join()}" pathLength="100" stroke-dasharray="${share} 100" ${share ? "" : 'opacity="0"'} transform="rotate(-90 48 48)"/></svg><b>${d.done}<small>/${d.total}</small></b></div>`;
  const told = nx
    ? `<small>${L("Next", "अगला")}</small><h2>${esc(nx.test)}</h2>${d.single ? "" : `<p>${esc(nx.name)}</p>`}`
    : `<h2>${L("All tests done", "सभी टेस्ट हो गए")}</h2>${d.retests ? `<p>${L(`${d.retests} re-tests suggested`, `${d.retests} दोबारा टेस्ट सुझाए गए`)}</p>` : ""}`;
  return `<main class="main lit-long">
 <div class="sn-sum">${ring}<div>${told}</div></div>
 ${seg ? `<div class="lit-top">${seg}</div>` : ""}
 <section class="k-card k-lines">${list}</section>
</main><div class="lit-go lit-low sn-new">${start}</div>`;
}
