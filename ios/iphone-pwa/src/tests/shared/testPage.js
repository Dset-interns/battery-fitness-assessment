// The test page every test shares (owner decision 23 Dec 2026, first built for Height): a drawing at the top, a panel that slides, steps that each
// open with their own arrow, the readings, and Start fixed at the bottom; and the page to type a result by hand.
// Pure: data in, HTML out. A test supplies its drawing and words; buttons use the page's own data-act hooks (back, manualfromcell, savemanual)
// and the id btnOpenCamera, so the page's click handling is the same for every test.

/** @typedef {"en"|"hi"} Lang */
/**
 * One earlier reading, as the list shows it.
 * @typedef {AttemptRow} Earlier
 */
/** @typedef {{title: string, detail: string, tips: boolean}} Step  the tips row has one tip per line in detail */

import { attachSheet } from "../../ui/bottomSheet.js";
import { outdoorNoteHtml } from "./outdoors.js";
import { kBack, kBtn, kGrab, kPill, ICON, esc as escHtml } from "../../ui/kit.js";

/** @param {Lang|string} lang @param {string} en @param {string} hi */
export const L = (lang, en, hi) => (lang === "hi" ? hi : en);

const CHEV = `<span class="hp2-chev">${ICON.chevDown}</span>`;

/**
 * One recorded attempt in the list. entry: its place in the history, by which the page opens its result; no: the number it is called by.
 * @typedef {{entry: number, no: number, value: string|null, band: "G"|"A", kind: "counted"|"not_saved"|"set_aside"|"not_counted"|"replaced"|"earlier", when: string}} AttemptRow
 */
/** So many attempts are shown at once; the older ones open with one tap. Layout only. */
export const ATTEMPTS_SHOWN = 3;

/**
 * The attempts, newest first: the value, green or orange, and when. A tap opens the result page of that attempt, where the reasons and Retake are.
 * @param {string} lang @param {AttemptRow[]} rows @returns {string}
 */
export function attemptListHtml(lang, rows) {
  if (!rows.length) return "";
  const word = { counted: "", not_saved: "", replaced: L(lang, "Replaced", "बदली गई"), set_aside: L(lang, "Set aside", "अलग रखी गई"), not_counted: L(lang, "Not counted", "गिनी नहीं गई"), earlier: L(lang, "Earlier assessment", "पहले का मूल्यांकन") };
  const row = (/** @type {AttemptRow} */ r) => `<button type="button" class="k-row" data-act="attempt" data-n="${r.entry}"><span class="k-ico">${r.kind === "earlier" ? "–" : r.no}</span><span class="k-tx"><b>${r.value ? escHtml(r.value) : L(lang, "No result", "कोई नतीजा नहीं")}</b><small>${[word[r.kind], escHtml(r.when)].filter(Boolean).join(" · ")}</small></span>${
    r.value ? kPill(r.band === "G" ? L(lang, "Measured", "मापा गया") : L(lang, "Estimate", "अनुमान"), r.band === "G" ? "g" : "a") : kPill(L(lang, "Not saved", "सहेजी नहीं गई"), "r")}${ICON.chevRight}</button>`;
  const all = [...rows].sort((a, b) => b.entry - a.entry), old = all.slice(ATTEMPTS_SHOWN);
  return `<div class="k-card k-lines" id="attemptsList">${all.slice(0, ATTEMPTS_SHOWN).map(row).join("")}${old.length ? `<details id="attemptsOther"><summary class="k-row"><span class="k-tx"><b>${L(lang, "Older", "पुराने")} (${old.length})</b></span>${ICON.chevDown}</summary>${old.map(row).join("")}</details>` : ""}</div>`;
}

/** @typedef {{value: string, no: number, entry: number, band: "G"|"A", when: string, lines?: string|null}} Latest */
/**
 * The readings of a test where the latest one counts (Height, Weight).
 * @param {{lang: Lang|string, latest: Latest|null, earlier: Earlier[]}} d
 * @returns {string}
 */
export const readingsHtml = d => attemptListHtml(d.lang, [...(d.latest ? [{ ...d.latest, kind: /** @type {const} */ ("counted") }] : []), ...d.earlier]);

/**
 * For a test with a fixed number of attempts: one box for each, the best one marked; under them the list of what was recorded.
 * @param {{lang: Lang|string, permitted: number, used: number, canRecord: boolean, slots: Array<{value: string|null, best: boolean}>, rows: AttemptRow[], awaiting: number|null}} d
 *   slots: the attempts used, in order (value null: not saved)
 * @returns {string}
 */
export function attemptsHtml(d) {
  const { lang } = d;
  const box = Array.from({ length: d.permitted }, (_, i) => { const s = d.slots[i]; return `<li class="${s && s.best ? "best" : ""}"><b>${s ? (s.value ? escHtml(s.value) : L(lang, "Not saved", "सहेजी नहीं")) : "–"}</b><small>${s && s.best ? L(lang, "Best", "सर्वश्रेष्ठ") : `${L(lang, "Attempt", "प्रयास")} ${i + 1}`}</small></li>`; }).join("");
  const note = !d.canRecord ? `<p class="hp2-foot" id="attemptsFull">${L(lang, d.permitted === 1 ? "The attempt is used. If it was not fair to the student, tap that attempt, then Retake." : `All ${d.permitted} attempts are used. If one was not fair to the student, tap that attempt, then Retake.`, d.permitted === 1 ? "प्रयास हो चुका है। यदि वह विद्यार्थी के लिए निष्पक्ष नहीं था, तो उस प्रयास पर टैप करें, फिर दोबारा लें।" : `सभी ${d.permitted} प्रयास हो चुके हैं। यदि कोई विद्यार्थी के लिए निष्पक्ष नहीं था, तो उस प्रयास पर टैप करें, फिर दोबारा लें।`)}</p>`
    : d.awaiting !== null ? `<p class="hp2-foot" id="attemptsAwaiting">${L(lang, `Attempt ${d.awaiting} was set aside. Record a new one to replace it.`, `प्रयास ${d.awaiting} अलग रखा गया। उसकी जगह नया रिकॉर्ड करें।`)}</p>` : "";
  return `<ol class="hp2-tries" style="--n:${d.permitted}">${box}</ol>${note}${attemptListHtml(lang, d.rows)}`;
}

/**
 * The latest reading that counts and the others, from a test's attempts (src/measure/attempts.js attemptsView).
 * @template {{status: string, no: number, attempt: any}} E
 * @param {E[]} entries @param {number} before  how many belong to an earlier assessment (they are not numbered)
 * @param {{value: (v: number) => string, when: (ms: number) => string}} words
 * @returns {{last: E|null, earlier: Earlier[]}}
 */
export function readingsOf(entries, before, words) {
  const good = entries.filter(e => e.status === "counted" && e.attempt.valid && e.attempt.value !== null), last = good[good.length - 1] || null;
  return { last, earlier: entries.filter(e => e !== last).map(e => ({
    entry: e.no, no: e.no - before, band: e.attempt.confidence === "GREEN" ? /** @type {const} */ ("G") : /** @type {const} */ ("A"), kind: e.status === "earlier" ? "earlier" : e.status === "superseded" ? "replaced" : e.status === "retaken" ? "set_aside" : "not_saved",
    value: e.attempt.valid && e.attempt.value !== null ? words.value(e.attempt.value) : null,
    when: words.when(e.attempt.atMs),
  })) };
}

/**
 * The test page: the drawing, a panel that slides down to show the whole drawing, the steps (each opens with its arrow),
 * the latest reading (it opens the earlier ones), and Start fixed at the bottom.
 * @param {{key?: string, lang: Lang|string, title: string, who: string, hero: string, steps: Step[],
 *   latest: Latest|null, earlier: Earlier[], canRecord: boolean, manual: string|null, extra?: string, start?: string}} d
 *   key: the test, for its warning to go outside (outdoors.js); extra: more under the steps, such as the attempts (safe HTML); start: the words of the button, when not just Start
 *   hero: the drawing (SVG, class hp2-svg, already safe HTML); manual: the words of the "enter by hand" link, null when this test has none
 * @returns {string}
 */
export function testPageHtml(d) {
  const { lang } = d;
  const steps = d.steps.map(st => `<li class="hp2-step${st.tips ? " tips" : ""}"><details><summary><span class="hp2-dot" aria-hidden="true"></span><span class="hp2-t">${escHtml(st.title)}</span>${CHEV}</summary>${
    st.tips ? `<ul class="hp2-tips">${st.detail.split("\n").map(x => `<li>${escHtml(x)}</li>`).join("")}</ul>` : `<p class="hp2-d">${escHtml(st.detail)}</p>`}</details></li>`).join("");
  const latest = readingsHtml(d);
  return `<div class="scr hp2">
 <div class="hp2-hero" id="hp2Hero">${d.hero}</div>
 <div class="hp2-topl">${kBack(L(lang, "Back", "वापस"), { "data-act": "back" })}</div>
 <section class="k-sheet hp2-panel" id="hp2Panel">
  ${kGrab(L(lang, "Show the drawing", "चित्र दिखाएँ"), { id: "hp2Grab" })}
  <div class="hp2-body">
   <h1 class="k-h1">${escHtml(d.title)}</h1><p class="k-sub hp2-who">${escHtml(d.who)}</p>
   ${outdoorNoteHtml(d.key || "", lang)}<ol class="hp2-steps">${steps}</ol>
   ${d.extra || ""}${latest}
   ${d.latest && d.latest.lines ? kBtn(d.key === "sit_ups" ? L(lang, "See each sit-up", "हर सिट-अप देखें") : L(lang, "Check the lines", "रेखाएँ जाँचें"), "plain", { "data-lines": d.latest.lines }) : ""}
  </div>
 </section>
 <div class="k-bar hp2-bar">
  ${kBtn(d.start || L(lang, "Start", "शुरू करें"), "main", { id: "btnOpenCamera", disabled: !d.canRecord })}
  ${d.manual ? kBtn(`${L(lang, "Measured by hand?", "हाथ से मापा?")} <b>${escHtml(d.manual)}</b>`, "link", { "data-act": "manualfromcell", disabled: !d.canRecord }) : ""}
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
export function bindTestPage(doc) {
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
 * The page to type a result measured by hand. Buttons use the page's own hooks (data-f2=val for the field, savemanual, back).
 * @param {{lang: Lang|string, title: string, who: string, field: string, aria: string, unit: string, placeholder: string, val: string, hints: string[], hero?: string, extra?: string}} d
 *   hero: a drawing above the field (safe HTML), as on the test page; extra: more under the hints (safe HTML)
 * @returns {string}
 */
export function typedPageHtml(d) {
  const { lang } = d;
  return `<div class="scr hp2 hpm${d.hero ? " hpm-d" : ""}">${d.hero ? `
 <div class="hp2-hero">${d.hero}</div>` : ""}
 <div class="hp2-topl">${kBack(L(lang, "Back", "वापस"), { "data-act": "back" })}</div>
 <section class="${d.hero ? "k-sheet " : ""}hpm-body">
  <h1 class="k-h1">${escHtml(d.title)}</h1><p class="k-sub hp2-who">${escHtml(d.who)}</p>
  <label class="hpm-field"><span class="hpm-k">${escHtml(d.field)}</span><span class="hpm-in"><input data-f2="val" value="${escHtml(d.val)}" inputmode="decimal" aria-label="${escHtml(d.aria)}" placeholder="${escHtml(d.placeholder)}"><span class="hpm-u">${escHtml(d.unit)}</span></span></label>
  <ul class="hpm-hints">
${d.hints.map(x => `   <li>${escHtml(x)}</li>
`).join("")}  </ul>${d.extra ? `
  ${d.extra}` : ""}
 </section>
 <div class="k-bar hp2-bar">${kBtn(L(lang, "Save", "सहेजें"), "main", { "data-act": "savemanual" })}${kBtn(`<b>${L(lang, "Cancel", "रद्द करें")}</b>`, "link", { "data-act": "back" })}</div>
</div>`;
}

/** The layout of these two pages (the shared look is src/ui/kit.js KIT_CSS). Flat: no cards inside cards, no tinted info boxes. */
export const TEST_PAGE_CSS = `
.hp2{position:relative;height:100dvh;overflow:hidden;background:var(--k-page)}
.hp2-topl{position:absolute;left:16px;top:calc(16px + var(--st,0px));z-index:3}
.hp2-bar{position:absolute;left:0;right:0;bottom:0;z-index:4}
.hp2-hero{position:absolute;left:0;right:0;top:0;height:236px;overflow:hidden;padding-top:calc(8px + var(--st,0px));box-sizing:border-box}
.hp2-svg{width:100%;height:100%;display:block;overflow:visible}
.hp2-svg .w{fill:var(--k-card)}.hp2-svg .e{stroke:var(--k-line);stroke-width:2}.hp2-svg .f{fill:var(--k-line)}
.hp2-svg .a4{fill:var(--k-card);stroke:var(--k-ink);stroke-width:1.6}.hp2-svg .hd{fill:var(--k-card);stroke:var(--k-ink);stroke-width:2}
.hp2-svg .ln{fill:none;stroke:var(--k-ink);stroke-width:2.4;stroke-linecap:round}.hp2-svg .st{fill:none;stroke:var(--k-ink);stroke-width:2;stroke-linecap:round}
.hp2-svg .ph{fill:var(--k-ink)}.hp2-svg .sl{fill:none;stroke:var(--k-ink);stroke-width:1.2;stroke-dasharray:3 5;opacity:.5}
.hp2-svg .dm{fill:none;stroke:var(--k-ink);stroke-width:1.4}.hp2-svg .lb{fill:var(--k-card)}.hp2-svg text{font-size:var(--t-xs);font-weight:600;fill:var(--k-ink)}
.hp2-panel{position:absolute;left:0;right:0;top:236px;bottom:0;display:flex;flex-direction:column;z-index:2}
.hp2-body{flex:1;overflow-y:auto;overscroll-behavior:contain;padding:4px 20px 150px;display:flex;flex-direction:column;gap:14px}
.hp2-who{margin:-10px 0 0;font-size:var(--t-s);color:var(--k-grey)}
.hp2-warn{display:flex;gap:12px;align-items:flex-start;background:var(--amber-bg);color:var(--amber);border-radius:var(--r-3);padding:12px 16px;margin:0 0 12px}.hp2-warn svg{flex:none}.hp2-warn p{margin:0;line-height:1.45}.hp2-warn b{display:block}
.hp2-steps{list-style:none;margin:0;padding:0;display:flex;flex-direction:column}
.hp2-step{position:relative;padding-left:26px}
.hp2-step:not(:nth-last-child(-n+2))::before{content:"";position:absolute;left:3.25px;top:33px;bottom:-15px;width:1.5px;background:var(--k-line)}
.hp2-step summary{list-style:none;display:flex;align-items:center;gap:8px;min-height:46px;cursor:pointer;font-size:var(--t-m);font-weight:600;color:var(--k-ink)}
.hp2-step summary::-webkit-details-marker{display:none}
.hp2-dot{position:absolute;left:0;top:19px;width:8px;height:8px;border-radius:50%;background:var(--k-ink)}
.hp2-step.tips .hp2-dot{background:var(--k-line)}
.hp2-t{flex:1}
.hp2-chev{flex:none;color:var(--k-grey);transition:transform .2s}
details[open]>summary .hp2-chev{transform:rotate(180deg)}
.hp2-d{margin:0 26px 10px 0;font-size:var(--t-s);line-height:1.45;color:var(--k-grey)}
.hp2-tips{margin:0 26px 10px 0;padding-left:18px;font-size:var(--t-s);line-height:1.45;color:var(--k-grey);display:flex;flex-direction:column;gap:4px}
.hp2-foot{margin:0 0 6px;font-size:var(--t-s);color:var(--k-grey)}
.hp2-tries{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(var(--n),1fr);gap:8px}
.hp2-tries li{display:flex;flex-direction:column;align-items:center;gap:2px;padding:10px 4px;border-radius:var(--r-2);background:var(--k-chip);text-align:center}
.hp2-tries b{font-size:var(--t-m);color:var(--k-ink)}.hp2-tries small{font-size:var(--t-xs);color:var(--k-grey)}
.hp2-tries .best{box-shadow:var(--sh-on)}.hp2-tries .best small{color:var(--k-accent);font-weight:600}
.hpm{background:var(--k-card)}
.hpm-body{padding:calc(76px + var(--st,0px)) 20px 160px;display:flex;flex-direction:column;gap:14px}
.hpm-field{display:flex;flex-direction:column;gap:8px;margin-top:10px}
.hpm-k{font-size:var(--t-s);font-weight:600;color:var(--k-ink)}
.hpm-in{display:flex;align-items:baseline;gap:10px;padding:14px 18px;border-radius:var(--r-3);background:var(--k-chip)}
.hpm-in:focus-within{box-shadow:var(--sh-on)}
.hpm-in input{flex:1;min-width:0;border:0;background:none;outline:none;font-family:var(--font-num);font-size:var(--t-n);font-weight:600;color:var(--k-ink);padding:0}
.hpm-u{font-size:var(--t-l);font-weight:600;color:var(--k-grey)}
.hpm-hints{margin:4px 0 0;padding-left:18px;display:flex;flex-direction:column;gap:6px;font-size:var(--t-s);line-height:1.45;color:var(--k-grey)}
.hpm-d{background:var(--k-page)}
.hpm-d .hpm-body{position:absolute;left:0;right:0;top:236px;bottom:0;overflow-y:auto;padding:24px 20px 150px}
/* little room (the keyboard is open): no drawing, the field at the top */
@media (max-height:560px){.hpm-d .hp2-hero{display:none}.hpm-d .hpm-body{top:0;border-radius:0;box-shadow:none;padding-top:calc(72px + var(--st,0px))}}
`;
