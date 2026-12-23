// Height: the test page (one page: what to do, the latest reading, Start) and the page to type a height by hand.
// Owner decision 23 Dec 2026: one short instruction page, "enter by hand" near the top, no jargon, no nested cards, no info boxes.
// Pure: data in, HTML out. The page supplies the words it already has (steps, the header) and the numbers; buttons use the page's own
// data-act hooks (manualfromcell, savemanual, back) and the id btnOpenCamera, so the page's click handling is unchanged.

/** @typedef {"en"|"hi"} Lang */
/**
 * One earlier reading, as the list shows it.
 * @typedef {{no: number, kind: "replaced"|"not_saved"|"set_aside", value: string|null, why: string, when: string}} Earlier
 */

import { attachSheet } from "../../ui/bottomSheet.js";

/** @param {string} s */
export const escHtml = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] || c);

/** @param {Lang|string} lang @param {string} en @param {string} hi */
const L = (lang, en, hi) => (lang === "hi" ? hi : en);

/** The setup drawing (side view): phone on a stand, 2.5 m, the wall with the A4 sheet, the student against it. Its words are in aria-label. @param {string} lang */
function heroSvg(lang) {
  return `<svg class="hp2-svg" viewBox="0 0 390 330" preserveAspectRatio="xMidYMax meet" role="img" aria-label="${escHtml(L(lang,
    "Phone on a stand 2.5 m from the wall, an A4 sheet on the wall at waist height, the student standing with the back against the wall",
    "दीवार से 2.5 मीटर दूर स्टैंड पर फ़ोन, दीवार पर कमर की ऊँचाई पर A4 शीट, दीवार से सटकर खड़ा विद्यार्थी"))}">
<rect class="w" x="250" y="-400" width="800" height="690"/><line class="e" x1="250" y1="-400" x2="250" y2="290"/><rect class="f" x="-800" y="290" width="2000" height="40"/>
<rect class="a4" x="262" y="176" width="34" height="48" rx="2"/>
<circle class="hd" cx="330" cy="104" r="14"/><path class="ln" d="M330 118 L330 214 M330 214 L322 288 M330 214 L338 288 M330 134 L314 196 M330 134 L346 196"/>
<path class="st" d="M72 288 L72 210 M72 236 L52 288 M72 236 L92 288"/><rect class="ph" x="62" y="176" width="20" height="34" rx="4"/>
<path class="sl" d="M84 193 L262 160 M84 193 L262 288"/>
<path class="dm" d="M80 306 L322 306 M80 300 L80 312 M322 300 L322 312"/><rect class="lb" x="176" y="296" width="50" height="20" rx="10"/><text x="201" y="310" text-anchor="middle">2.5 m</text></svg>`;
}

const CHEV = `<svg class="hp2-chev" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>`;

/**
 * The Height test page: the setup drawing, a panel that slides down to show the whole drawing, the steps (each opens with its arrow),
 * the latest reading (it opens the earlier ones), and Start fixed at the bottom.
 * @param {{lang: Lang|string, who: string, steps: Array<{title: string, detail: string, tips: boolean}>,
 *   latest: {value: string, no: number, band: "G"|"A", when: string}|null, earlier: Earlier[], canRecord: boolean, canManual: boolean}} d
 * @returns {string}
 */
export function heightPageHtml(d) {
  const { lang } = d;
  const steps = d.steps.map(st => `<li class="hp2-step${st.tips ? " tips" : ""}"><details><summary><span class="hp2-dot" aria-hidden="true"></span><span class="hp2-t">${escHtml(st.title)}</span>${CHEV}</summary>${
    st.tips ? `<ul class="hp2-tips">${st.detail.split("\n").map(x => `<li>${escHtml(x)}</li>`).join("")}</ul>` : `<p class="hp2-d">${escHtml(st.detail)}</p>`}</details></li>`).join("");
  const kindText = (/** @type {Earlier["kind"]} */ k) => k === "replaced" ? L(lang, "Replaced by a later reading", "बाद की रीडिंग से बदली गई")
    : k === "set_aside" ? L(lang, "Set aside", "अलग रखी गई") : L(lang, "Not saved", "सहेजी नहीं गई");
  const earlier = d.earlier.length ? `<ul class="hp2-earlier">${[...d.earlier].reverse().map(e =>
    `<li><span class="hp2-ev">${e.value ? escHtml(e.value) : "–"}</span><span class="hp2-et">${L(lang, "Attempt", "प्रयास")} ${e.no} · ${kindText(e.kind)}${e.why ? ": " + escHtml(e.why) : ""}<br><span class="hp2-when">${escHtml(e.when)}</span></span></li>`).join("")}</ul>` : "";
  const ruler = `<span class="hp2-ico" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="2" width="8" height="20" rx="1.5"/><path d="M8 6h3M8 10h4M8 14h3M8 18h4"/></svg></span>`;
  const latest = d.latest
    ? `<details class="hp2-card"><summary>${ruler}<span class="hp2-lv"><b>${escHtml(d.latest.value)}</b><small>${L(lang, "Latest reading", "नवीनतम रीडिंग")} · ${escHtml(d.latest.when)}</small></span><span class="hp2-pill ${d.latest.band === "G" ? "g" : "a"}">${d.latest.band === "G" ? L(lang, "Measured", "मापा गया") : L(lang, "Estimate", "अनुमान")}</span>${d.earlier.length ? CHEV : ""}</summary>${earlier ? `<p class="hp2-foot">${L(lang, "Earlier readings. The latest one counts.", "पहले की रीडिंग। नवीनतम गिनी जाती है।")}</p>${earlier}` : ""}</details>`
    : (earlier ? `<details class="hp2-card"><summary>${ruler}<span class="hp2-lv"><b>${L(lang, "No reading yet", "अभी कोई रीडिंग नहीं")}</b><small>${L(lang, "Earlier attempts", "पहले के प्रयास")} (${d.earlier.length})</small></span>${CHEV}</summary>${earlier}</details>` : "");
  return `<div class="scr hp2">
 <div class="hp2-hero" id="hp2Hero">${heroSvg(lang)}</div>
 <button class="hp2-back" data-act="back" aria-label="${L(lang, "Back", "वापस")}"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg></button>
 <section class="hp2-panel" id="hp2Panel">
  <button class="hp2-grab" id="hp2Grab" aria-label="${L(lang, "Show the drawing", "चित्र दिखाएँ")}"><span></span></button>
  <div class="hp2-body">
   <h1 class="hp2-h">${L(lang, "Height", "ऊँचाई")}</h1><p class="hp2-who">${escHtml(d.who)}</p>
   <ol class="hp2-steps">${steps}</ol>
   ${latest}
  </div>
 </section>
 <div class="hp2-bar">
  <button class="hp2-start" id="btnOpenCamera" ${d.canRecord ? "" : "disabled"}>${L(lang, "Start", "शुरू करें")}</button>
  ${d.canManual ? `<button class="hp2-manual" data-act="manualfromcell" ${d.canRecord ? "" : "disabled"}>${L(lang, "Measured by hand?", "हाथ से मापा?")} <b>${L(lang, "Enter height", "ऊँचाई दर्ज करें")}</b></button>` : ""}
 </div>
</div>`;
}

/** How far the panel slides down to show the whole drawing (px), and where the panel's top is when it is up (px from the top of the screen). */
export const PANEL_DROP = 330, PANEL_TOP = 236;

/**
 * Makes the panel a bottom sheet (src/ui/bottomSheet.js): drag it anywhere or flick it; the steps scroll first, and pulling down at their top
 * closes the panel; the drawing grows into the space. Page wiring only.
 * @param {Document} doc
 * @returns {{set: (open: boolean) => void, isOpen: () => boolean, offset: () => number}|null}
 */
export function bindHeightPage(doc) {
  const grab = doc.getElementById("hp2Grab"), panel = doc.getElementById("hp2Panel"), hero = doc.getElementById("hp2Hero");
  if (!grab || !panel || !hero) return null;
  const hi = doc.documentElement.lang === "hi";
  return attachSheet({
    sheet: panel, scroller: /** @type {HTMLElement|null} */ (panel.querySelector(".hp2-body")), handle: grab, closed: () => PANEL_DROP,
    onMove: (off, closed, anim) => {
      hero.style.transition = anim ? "height .3s cubic-bezier(.2,.8,.2,1)" : "none";
      hero.style.height = `${PANEL_TOP + off}px`;      // the drawing fills the space above the panel, whole
      grab.setAttribute("aria-label", off > closed / 2 ? (hi ? "चरण दिखाएँ" : "Show the steps") : (hi ? "चित्र दिखाएँ" : "Show the drawing"));
    },
  });
}

/**
 * The page to type a height measured by hand (stadiometer, or a tape on the wall), in the Height page's style. Saved as entered by hand.
 * Buttons use the page's own hooks (data-f2=val for the field, savemanual, back).
 * @param {{lang: Lang|string, who: string, val: string}} d
 * @returns {string}
 */
export function heightManualHtml(d) {
  const { lang } = d;
  return `<div class="scr hp2 hpm">
 <button class="hp2-back" data-act="back" aria-label="${L(lang, "Back", "वापस")}"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg></button>
 <section class="hpm-body">
  <h1 class="hp2-h">${L(lang, "Enter height", "ऊँचाई दर्ज करें")}</h1><p class="hp2-who">${escHtml(d.who)}</p>
  <label class="hpm-field"><span class="hpm-k">${L(lang, "Height", "ऊँचाई")}</span><span class="hpm-in"><input data-f2="val" value="${escHtml(d.val)}" inputmode="decimal" aria-label="${L(lang, "Height in cm", "ऊँचाई सेमी में")}" placeholder="0.0"><span class="hpm-u">cm</span></span></label>
  <ul class="hpm-hints">
   <li>${L(lang, "Barefoot, heels, hips and back against a stadiometer or a tape on the wall.", "नंगे पैर, एड़ियाँ, कूल्हे और पीठ स्टैडियोमीटर या दीवार पर लगे टेप से सटी हों।")}</li>
   <li>${L(lang, "Read it to the nearest 0.1 cm.", "0.1 सेमी तक पढ़ें।")}</li>
   <li>${L(lang, "It is saved as entered by hand.", "यह हाथ से दर्ज के रूप में सहेजा जाता है।")}</li>
  </ul>
 </section>
 <div class="hp2-bar"><button class="hp2-start" data-act="savemanual">${L(lang, "Save", "सहेजें")}</button><button class="hp2-manual" data-act="back"><b>${L(lang, "Cancel", "रद्द करें")}</b></button></div>
</div>`;
}

/** The page's styles for these two pages (added once to the page's style sheet). Flat: no cards inside cards, no tinted info boxes. */
export const HEIGHT_PAGE_CSS = `
.hp2{position:relative;height:100dvh;overflow:hidden;background:var(--hp-hero,#E9EAED);--hp-accent:#5265A0;--hp-grey:#6B7079;--hp-chip:#F2F3F5;--hp-line:#DCDEE2}
:root[data-theme=dark] .hp2{--hp-hero:#1B1F26;--hp-accent:#8D9DD6;--hp-grey:#A3A9B3;--hp-chip:#232933;--hp-line:#343B47}
.hp2-hero{position:absolute;left:0;right:0;top:0;height:236px;overflow:hidden;padding-top:calc(8px + var(--st,0px));box-sizing:border-box}
.hp2-svg{width:100%;height:100%;display:block;overflow:visible}
.hp2-svg .w{fill:var(--surface)}.hp2-svg .e{stroke:var(--hp-line);stroke-width:2}.hp2-svg .f{fill:var(--hp-line)}
.hp2-svg .a4{fill:var(--surface);stroke:var(--ink);stroke-width:1.6}.hp2-svg .hd{fill:var(--surface);stroke:var(--ink);stroke-width:2}
.hp2-svg .ln{fill:none;stroke:var(--ink);stroke-width:2.4;stroke-linecap:round}.hp2-svg .st{fill:none;stroke:var(--ink);stroke-width:2;stroke-linecap:round}
.hp2-svg .ph{fill:var(--ink)}.hp2-svg .sl{fill:none;stroke:var(--ink);stroke-width:1.2;stroke-dasharray:3 5;opacity:.5}
.hp2-svg .dm{fill:none;stroke:var(--ink);stroke-width:1.4}.hp2-svg .lb{fill:var(--surface)}.hp2-svg text{font-size:12px;font-weight:600;fill:var(--ink)}
.hp2-back{position:absolute;left:16px;top:calc(16px + var(--st,0px));width:44px;height:44px;border-radius:50%;border:0;background:var(--surface);color:var(--ink);display:flex;align-items:center;justify-content:center;box-shadow:0 2px 10px rgba(17,19,24,.08);z-index:3}
.hp2-panel{position:absolute;left:0;right:0;top:236px;bottom:0;touch-action:pan-y;will-change:transform;background:var(--surface);border-radius:28px 28px 0 0;box-shadow:0 -6px 24px rgba(17,19,24,.06);display:flex;flex-direction:column;z-index:2}
.hp2-grab{flex:none;height:30px;border:0;background:none;display:flex;align-items:center;justify-content:center;touch-action:none;cursor:grab}
.hp2-grab span{width:40px;height:5px;border-radius:3px;background:var(--hp-line)}
.hp2-body{flex:1;overflow-y:auto;overscroll-behavior:contain;padding:4px 20px 150px;display:flex;flex-direction:column;gap:14px}
.hp2-h{margin:0;font-size:30px;font-weight:800;letter-spacing:-.02em;line-height:1.1;color:var(--ink)}
.hp2-who{margin:-10px 0 0;font-size:14px;color:var(--hp-grey)}
.hp2-steps{list-style:none;margin:0;padding:0;display:flex;flex-direction:column}
.hp2-step{position:relative;padding-left:26px}
.hp2-step:not(:nth-last-child(-n+2))::before{content:"";position:absolute;left:3.25px;top:33px;bottom:-15px;width:1.5px;background:var(--hp-line)}
.hp2-step summary{list-style:none;display:flex;align-items:center;gap:8px;min-height:46px;cursor:pointer;font-size:16px;font-weight:600;color:var(--ink)}
.hp2-step summary::-webkit-details-marker{display:none}
.hp2-dot{position:absolute;left:0;top:19px;width:8px;height:8px;border-radius:50%;background:var(--ink)}
.hp2-step.tips .hp2-dot{background:var(--hp-line)}
.hp2-t{flex:1}
.hp2-chev{flex:none;color:var(--hp-grey);transition:transform .2s}
details[open]>summary .hp2-chev{transform:rotate(180deg)}
.hp2-d{margin:0 26px 10px 0;font-size:14px;line-height:1.45;color:var(--hp-grey)}
.hp2-tips{margin:0 26px 10px 0;padding-left:18px;font-size:14px;line-height:1.45;color:var(--hp-grey);display:flex;flex-direction:column;gap:4px}
.hp2-card{border-radius:16px;background:var(--surface);box-shadow:0 2px 14px rgba(17,19,24,.07);padding:0 14px}
.hp2-card summary{list-style:none;display:flex;align-items:center;gap:12px;min-height:64px;cursor:pointer}
.hp2-card summary::-webkit-details-marker{display:none}
.hp2-ico{flex:none;width:40px;height:40px;border-radius:50%;background:var(--hp-chip);color:var(--ink);display:flex;align-items:center;justify-content:center}
.hp2-lv{flex:1;display:flex;flex-direction:column}.hp2-lv b{font-size:18px;color:var(--ink)}.hp2-lv small{font-size:12px;color:var(--hp-grey)}
.hp2-pill{font-size:12px;font-weight:600;padding:5px 10px;border-radius:999px}.hp2-pill.a{background:var(--amber-bg);color:var(--amber)}.hp2-pill.g{background:var(--green-bg);color:var(--green)}
.hp2-foot{margin:0 0 6px;font-size:13px;color:var(--hp-grey)}
.hp2-earlier{list-style:none;margin:0;padding:0 0 8px}
.hp2-earlier li{display:grid;grid-template-columns:5.2em 1fr;gap:8px;padding:10px 0;border-top:1px solid var(--hp-line);font-size:14px}
.hp2-ev{font-weight:600;color:var(--ink)}.hp2-et{color:var(--hp-grey)}.hp2-when{font-size:12px}
.hp2-bar{position:absolute;left:0;right:0;bottom:0;background:var(--surface);padding:10px 16px calc(12px + var(--sb,0px));display:flex;flex-direction:column;gap:2px;box-shadow:0 -1px 0 var(--hp-line);z-index:4}
.hp2-start{height:56px;display:flex;align-items:center;justify-content:center;border:0;border-radius:999px;background:var(--hp-accent);color:#fff;font:inherit;font-size:17px;font-weight:600}
.hp2-start:disabled,.hp2-manual:disabled{opacity:.45}
.hp2-manual{height:44px;display:flex;align-items:center;justify-content:center;gap:4px;border:0;background:none;font:inherit;font-size:14px;color:var(--hp-grey)}.hp2-manual b{color:var(--ink);font-weight:600}
.hpm{background:var(--surface)}
.hpm-body{padding:calc(76px + var(--st,0px)) 20px 160px;display:flex;flex-direction:column;gap:14px}
.hpm-field{display:flex;flex-direction:column;gap:8px;margin-top:10px}
.hpm-k{font-size:14px;font-weight:600;color:var(--ink)}
.hpm-in{display:flex;align-items:baseline;gap:10px;padding:14px 18px;border-radius:18px;background:var(--hp-chip)}
.hpm-in:focus-within{box-shadow:0 0 0 2px var(--hp-accent)}
.hpm-in input{flex:1;min-width:0;border:0;background:none;outline:none;font-family:var(--font-num);font-size:44px;font-weight:600;color:var(--ink);padding:0}
.hpm-u{font-size:20px;font-weight:600;color:var(--hp-grey)}
.hpm-hints{margin:4px 0 0;padding-left:18px;display:flex;flex-direction:column;gap:6px;font-size:14px;line-height:1.45;color:var(--hp-grey)}
.hp-field{display:flex;flex-direction:column;gap:8px;font-size:1rem;color:var(--ink-2)}
.hp-in{display:flex;align-items:baseline;gap:8px}
.hp-in input{font-family:var(--font-num);font-size:2.5rem;width:6ch;padding:6px 10px;border:1px solid var(--line-strong);border-radius:var(--r-md);background:var(--surface);color:var(--ink)}
.hp-in span{font-size:1.25rem;color:var(--ink-2)}
.hp-hint{color:var(--ink-2);margin:0;line-height:1.45}
`;
