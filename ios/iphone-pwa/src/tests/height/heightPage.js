// Height: the test page (one page: what to do, the latest reading, Start) and the page to type a height by hand.
// Owner decision 23 Dec 2026: one short instruction page, "enter by hand" near the top, no jargon, no nested cards, no info boxes.
// Pure: data in, HTML out. The page supplies the words it already has (steps, the header) and the numbers; buttons use the page's own
// data-act hooks (manualfromcell, savemanual, back) and the id btnOpenCamera, so the page's click handling is unchanged.

/** @typedef {"en"|"hi"} Lang */
/**
 * One earlier reading, as the list shows it.
 * @typedef {{no: number, kind: "replaced"|"not_saved"|"set_aside", value: string|null, why: string, when: string}} Earlier
 */

/** @param {string} s */
export const escHtml = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] || c);

/** @param {Lang|string} lang @param {string} en @param {string} hi */
const L = (lang, en, hi) => (lang === "hi" ? hi : en);

/**
 * The Height test page.
 * @param {{lang: Lang|string, header: string, steps: string[], latest: {value: string, no: number, band: "G"|"A", when: string}|null,
 *   earlier: Earlier[], canRecord: boolean, canManual: boolean}} d
 * @returns {string}
 */
export function heightPageHtml(d) {
  const { lang } = d;
  const steps = `<ol class="hp-steps">${d.steps.map(s => `<li>${escHtml(s)}</li>`).join("")}</ol>`;
  const manual = d.canManual
    ? `<button class="hp-manual" data-act="manualfromcell" ${d.canRecord ? "" : "disabled"}>${L(lang, "Measured with a stadiometer? Enter the height", "स्टैडियोमीटर से मापा? ऊँचाई दर्ज करें")}</button>`
    : "";
  const latest = d.latest
    ? `<div class="hp-latest"><span class="hp-k">${L(lang, "Latest reading", "नवीनतम रीडिंग")}</span><span class="hp-v">${escHtml(d.latest.value)}</span><span class="hp-d">${d.latest.band === "G" ? L(lang, "Measured", "मापा गया") : L(lang, "Estimate", "अनुमान")} · ${L(lang, "attempt", "प्रयास")} ${d.latest.no} · ${escHtml(d.latest.when)}</span></div>`
    : "";
  const kindText = (/** @type {Earlier["kind"]} */ k) => k === "replaced" ? L(lang, "Replaced by a later reading", "बाद की रीडिंग से बदली गई")
    : k === "set_aside" ? L(lang, "Set aside", "अलग रखी गई") : L(lang, "Not saved", "सहेजी नहीं गई");
  const earlier = d.earlier.length
    ? `<details class="hp-earlier"><summary>${L(lang, "Earlier readings", "पहले की रीडिंग")} (${d.earlier.length})</summary><ul>${[...d.earlier].reverse().map(e =>
      `<li><span class="hp-no">${e.no}</span><span class="hp-ev">${e.value ? escHtml(e.value) : "–"}</span><span class="hp-et">${kindText(e.kind)}${e.why ? ": " + escHtml(e.why) : ""}<br><span class="hp-when">${escHtml(e.when)}</span></span></li>`).join("")}</ul>
      <p class="hp-foot">${L(lang, "The latest reading counts. Earlier ones are kept with their time.", "नवीनतम रीडिंग गिनी जाती है। पहले की रीडिंग समय के साथ रखी जाती हैं।")}</p></details>`
    : "";
  return `<div class="scr">${d.header}
<main class="main hp">
 ${manual}
 ${steps}
 ${latest}${earlier}
</main>
<div class="bb"><button class="btn p" id="btnOpenCamera" ${d.canRecord ? "" : "disabled"}>${L(lang, "Start", "शुरू करें")}</button></div></div>`;
}

/**
 * The page to type a height measured by hand (stadiometer, or a tape on the wall). Shown later as "Entered by hand".
 * @param {{lang: Lang|string, header: string, val: string}} d
 * @returns {string}
 */
export function heightManualHtml(d) {
  const { lang } = d;
  return `<div class="scr">${d.header}
<main class="main hp">
 <label class="hp-field"><span>${L(lang, "Height", "ऊँचाई")}</span><span class="hp-in"><input data-f2="val" value="${escHtml(d.val)}" inputmode="decimal" aria-label="${L(lang, "Height in cm", "ऊँचाई सेमी में")}" placeholder="0.0"><span>cm</span></span></label>
 <p class="hp-hint">${L(lang, "Measured barefoot against a stadiometer or a tape on the wall, to the nearest 0.1 cm. It is saved as entered by hand.", "नंगे पैर, स्टैडियोमीटर या दीवार पर टेप से, 0.1 सेमी तक मापा गया। यह हाथ से दर्ज के रूप में सहेजा जाता है।")}</p>
</main>
<div class="bb" style="flex-direction:column;gap:4px"><button class="btn p" data-act="savemanual">${L(lang, "Save", "सहेजें")}</button><button class="btn q" data-act="back">${L(lang, "Cancel", "रद्द करें")}</button></div></div>`;
}

/** The page's styles for these two pages (added once to the page's style sheet). Flat: no cards inside cards, no tinted info boxes. */
export const HEIGHT_PAGE_CSS = `
.hp{gap:20px}
.hp-steps{margin:0;padding:0 0 0 22px;display:flex;flex-direction:column;gap:10px;font-size:1.0625rem;line-height:1.45;color:var(--ink)}
.hp-steps li::marker{color:var(--muted);font-weight:600}
.hp-manual{align-self:flex-start;background:none;border:1px solid var(--line-strong);border-radius:var(--r-md);padding:10px 14px;font:inherit;font-size:.9375rem;color:var(--primary);min-height:var(--touch)}
.hp-manual:disabled{opacity:.5}
.hp-latest{display:grid;grid-template-columns:1fr auto;gap:2px 12px;padding:14px 0;border-top:1px solid var(--line);border-bottom:1px solid var(--line)}
.hp-k{color:var(--ink-2);font-size:.9375rem}
.hp-v{grid-row:span 2;font-family:var(--font-num);font-size:2rem;font-weight:600;align-self:center}
.hp-d{color:var(--muted);font-size:.875rem}
.hp-earlier summary{cursor:pointer;color:var(--ink-2);padding:6px 0;min-height:var(--touch);display:flex;align-items:center}
.hp-earlier ul{list-style:none;margin:0;padding:0}
.hp-earlier li{display:grid;grid-template-columns:2.2em 5em 1fr;gap:8px;padding:10px 0;border-top:1px solid var(--line);font-size:.9375rem}
.hp-no{color:var(--muted)}.hp-ev{font-family:var(--font-num)}.hp-et{color:var(--ink-2)}.hp-when{color:var(--muted);font-size:.8125rem}
.hp-foot{color:var(--muted);font-size:.875rem;margin:8px 0 0}
.hp-field{display:flex;flex-direction:column;gap:8px;font-size:1rem;color:var(--ink-2)}
.hp-in{display:flex;align-items:baseline;gap:8px}
.hp-in input{font-family:var(--font-num);font-size:2.5rem;width:6ch;padding:6px 10px;border:1px solid var(--line-strong);border-radius:var(--r-md);background:var(--surface);color:var(--ink)}
.hp-in span{font-size:1.25rem;color:var(--ink-2)}
.hp-hint{color:var(--ink-2);margin:0;line-height:1.45}
`;
