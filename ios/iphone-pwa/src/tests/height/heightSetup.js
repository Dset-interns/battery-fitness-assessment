// Height: the camera set-up screen (owner design E, 23 Dec 2026). The camera fills the screen; a pill at the top says whether the A4 sheet
// is found; a small sheet at the bottom has the reference (A4 sheet, the only one), a Find button, the two things that must be ready (the sheet
// and the ground line), the declarations when they are not given yet in this session, and Done. The assessor is never asked to "calibrate".
// Page wiring only: the page tells this module what is found and what each button does; nothing here measures or saves anything.

import { attachSheet } from "../../ui/bottomSheet.js";

/** @param {string} s */
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] || c);
/** @param {string} lang @param {string} en @param {string} hi */
const L = (lang, en, hi) => (lang === "hi" ? hi : en);

const TICK = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>`;

/**
 * The overlay's HTML, put inside the camera box.
 * @param {string} lang
 * @returns {string}
 */
export function heightSetupHtml(lang) {
  const sheet = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 2.5h8l4 4v15H6z"/><path d="M14 2.5v4h4"/></svg>`;
  const ground = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M3 17h18M8 17v-3M16 17v-3"/></svg>`;
  return `<div class="hs-top"><button class="hs-back" id="hsBack" type="button" aria-label="${L(lang, "Close camera", "कैमरा बंद करें")}"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg></button>
<span class="hs-pill" id="hsPill" role="status" aria-live="polite"></span></div>
<section class="hs-sheet" id="hsSheet" aria-label="${L(lang, "Camera set-up", "कैमरा सेट-अप")}">
 <button class="hs-grab" id="hsGrab" type="button" aria-label="${L(lang, "Show or hide the set-up", "सेट-अप दिखाएँ या छिपाएँ")}"><span></span></button>
 <div class="hs-head"><h2>${L(lang, "Camera set-up", "कैमरा सेट-अप")}</h2>
  <label class="hs-sel"><span class="hs-sr">${L(lang, "Reference", "संदर्भ")}</span><select id="hsRef"><option value="a4" selected>${L(lang, "A4 sheet", "A4 शीट")}</option></select></label>
  <button class="hs-find" id="hsFind" type="button"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5"/></svg>${L(lang, "Find", "खोजें")}</button></div>
 <button class="hs-row" id="hsA4Row" type="button"><span class="hs-ico">${sheet}</span><span class="hs-tx"><b>${L(lang, "A4 sheet", "A4 शीट")}</b><small id="hsA4Txt"></small></span><span class="hs-ok" id="hsA4Ok">${TICK}</span></button>
 <div class="hs-row"><span class="hs-ico">${ground}</span><span class="hs-tx"><b>${L(lang, "Ground line", "ज़मीन की रेखा")}</b><small id="hsGrTxt"></small></span><span class="hs-ok" id="hsGrOk">${TICK}</span></div>
 <div class="hs-decl" id="hsDecl"></div>
 <p class="hs-note" id="hsNote" role="alert" hidden></p>
</section>
<div class="hs-bar"><button class="hs-done" id="hsDone" type="button">${L(lang, "Done", "हो गया")}</button></div>`;
}

/** @typedef {{a4: "found"|"finding"|"moved", ground: "auto"|"manual"|"none", declNeeded: boolean, ready: boolean, note?: string}} SetupState
 * note: a problem the page found that stops or limits the recording (the camera too slow, storage full), shown above Done */

/**
 * The words of the pill and the two rows for a state. Pure, so it is tested without a page.
 * @param {SetupState} s @param {string} lang
 */
export function setupWords(s, lang) {
  return {
    pill: s.a4 === "found" ? L(lang, "A4 sheet found", "A4 शीट मिल गई") : s.a4 === "moved" ? L(lang, "The phone moved. Finding the sheet again", "फ़ोन हिल गया। शीट फिर खोज रहे हैं")
      : L(lang, "Finding the A4 sheet", "A4 शीट खोज रहे हैं"),
    a4: s.a4 === "found" ? L(lang, "Found. Tap here to fix it by hand.", "मिल गई। हाथ से ठीक करने के लिए यहाँ टैप करें।")
      : L(lang, "Keep the whole sheet in view. Tap here to mark it by hand.", "पूरी शीट दिखती रहे। हाथ से चिह्नित करने के लिए यहाँ टैप करें।"),
    ground: s.ground === "manual" ? L(lang, "Set by hand. Drag the line to move it.", "हाथ से रखी गई। खिसकाने के लिए रेखा खींचें।")
      : s.ground === "auto" ? L(lang, "Found. Drag the line to the heels if needed.", "मिल गई। ज़रूरत हो तो रेखा को एड़ियों तक खींचें।")
      : L(lang, "Found at the heels when the student stands.", "विद्यार्थी के खड़े होने पर एड़ियों पर मिलेगी।"),
    done: s.ready,
  };
}

/**
 * Wires the overlay. The page passes what is found now (state()), and what each button does.
 * @param {Document} doc
 * @param {{lang: string, state: () => SetupState, onBack: () => void, onFind: () => void, onAdjust: () => void, onDone: () => void, declNodes: Element[]}} o
 * @returns {{refresh: () => void, sheet: ReturnType<typeof attachSheet>|null}}
 */
export function bindHeightSetup(doc, o) {
  const $ = (/** @type {string} */ id) => doc.getElementById(id);
  const decl = $("hsDecl");
  if (decl) for (const n of o.declNodes) if (n) decl.appendChild(n);      // the page's own declaration controls (their words and handlers), moved here
  const back = $("hsBack"), find = $("hsFind"), row = $("hsA4Row"), done = $("hsDone");
  if (back) back.onclick = () => o.onBack();
  if (find) find.onclick = () => o.onFind();
  if (row) row.onclick = () => o.onAdjust();
  if (done) done.onclick = () => { if (!(/** @type {HTMLButtonElement} */ (done)).disabled) o.onDone(); };
  let last = "";
  const refresh = () => {
    const s = o.state(), w = setupWords(s, o.lang), key = JSON.stringify([s, w.pill]);
    if (key === last) return;      // called every frame: the page is touched only when something changed
    last = key;
    const pill = $("hsPill"); if (pill) { pill.innerHTML = (s.a4 === "found" ? TICK : `<span class="hs-spin" aria-hidden="true"></span>`) + esc(w.pill); pill.classList.toggle("ok", s.a4 === "found"); }
    const a4t = $("hsA4Txt"); if (a4t) a4t.textContent = w.a4;
    const grt = $("hsGrTxt"); if (grt) grt.textContent = w.ground;
    const a4o = $("hsA4Ok"); if (a4o) a4o.classList.toggle("on", s.a4 === "found");
    const gro = $("hsGrOk"); if (gro) gro.classList.toggle("on", s.ground !== "none");
    if (decl) decl.hidden = !s.declNeeded;
    const note = $("hsNote"); if (note) { note.textContent = s.note || ""; note.hidden = !s.note; }
    if (done) (/** @type {HTMLButtonElement} */ (done)).disabled = !w.done;
  };
  refresh();
  // The sheet collapses to its title row so the camera has the screen (owner request 23 Dec 2026); it opens by itself while the declarations are needed.
  const sheetEl = $("hsSheet"), head = sheetEl ? sheetEl.querySelector(".hs-head") : null;
  const sh = sheetEl ? attachSheet({
    sheet: /** @type {HTMLElement} */ (sheetEl), scroller: /** @type {HTMLElement} */ (sheetEl), handle: $("hsGrab"),
    closed: () => sheetEl && head ? Math.max(0, sheetEl.offsetHeight - (/** @type {HTMLElement} */ (head).offsetTop + /** @type {HTMLElement} */ (head).offsetHeight + 12)) : 0,
    start: o.state().declNeeded ? "open" : "closed",
  }) : null;
  return { refresh, sheet: sh };
}

/** The overlay's styles. Black and grey; the only colour is the Done button (the page's accent). The camera box fills the screen while setting up. */
export const HEIGHT_SETUP_CSS = `
.gcam.ht{--hp-accent:#5265A0}
.gcam.ht .cam-wrap{background:#111318}
.gcam.ht .cam-wrap video:not([data-live]){opacity:0}
.hs-starting{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;gap:10px;color:#C9CCD2;font-size:14px;z-index:1;pointer-events:none}
.cam-wrap.live .hs-starting{display:none}
.hs-starting .hs-spin{border-color:#3A3F48;border-top-color:#C9CCD2}
:root[data-theme=dark] .gcam.ht{--hp-accent:#8D9DD6}
.gcam.ht .cam-wrap.hs:not(.fs):not(.rd):not(.spm){position:fixed;inset:0;z-index:60;width:100%;height:100dvh;max-height:none;aspect-ratio:auto;border-radius:0;touch-action:none}
.gcam.ht .cam-wrap .capzone,.gcam.ht .cam-wrap .cam-hud-top,.gcam.ht .cam-wrap .cam-hud-bottom,.gcam.ht .cam-wrap .hud-live-metric{display:none!important}
.cam-wrap .hs-top,.cam-wrap .hs-sheet{display:none}
.cam-wrap .hs-bar{display:none}
.cam-wrap.hs:not(.fs):not(.rd):not(.spm) .hs-top,.cam-wrap.hs:not(.fs):not(.rd):not(.spm) .hs-sheet,.cam-wrap.hs:not(.fs):not(.rd):not(.spm) .hs-bar{display:flex}
.hs-top{position:absolute;left:0;right:0;top:calc(14px + var(--st,0px));z-index:72;justify-content:center;pointer-events:none}
.hs-back{position:absolute;left:16px;top:0;width:44px;height:44px;border-radius:50%;border:0;background:#fff;color:#111318;display:flex;align-items:center;justify-content:center;pointer-events:auto;box-shadow:0 2px 10px rgba(0,0,0,.15)}
.hs-pill{margin-top:4px;display:flex;align-items:center;gap:8px;height:36px;padding:0 14px;border-radius:999px;background:#fff;color:#111318;font-size:14px;font-weight:600;box-shadow:0 2px 10px rgba(0,0,0,.15)}
.hs-spin{width:12px;height:12px;border-radius:50%;border:2px solid #C9CCD2;border-top-color:#111318;animation:hsspin .9s linear infinite}
@keyframes hsspin{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){.hs-spin{animation:none}}
.hs-sheet{position:absolute;left:0;right:0;bottom:calc(80px + var(--sb,0px));z-index:72;flex-direction:column;gap:6px;background:#fff;color:#111318;border-radius:28px 28px 0 0;padding:0 20px 12px;max-height:62dvh;overflow-y:auto;overscroll-behavior:contain;touch-action:pan-y;will-change:transform;box-shadow:0 -6px 24px rgba(0,0,0,.18)}
.hs-grab{flex:none;height:24px;border:0;background:none;display:flex;align-items:center;justify-content:center;cursor:grab}
.hs-grab span{width:40px;height:5px;border-radius:3px;background:#D3D5DA}
.hs-bar{position:absolute;left:0;right:0;bottom:0;z-index:73;background:#fff;padding:12px 16px calc(12px + var(--sb,0px));flex-direction:column}
.hs-head{display:flex;align-items:center;gap:8px;margin-bottom:4px}
.hs-head h2{flex:1;margin:0;font-size:20px;font-weight:800;letter-spacing:-.01em}
.hs-sel select{height:40px;border:0;border-radius:999px;background:#F2F3F5;color:#111318;font:600 13px inherit;padding:0 30px 0 14px;appearance:none;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='14' height='14' viewBox='0 0 24 24' fill='none' stroke='%23111318' stroke-width='2' stroke-linecap='round'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E");background-repeat:no-repeat;background-position:right 10px center}
.hs-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
.hs-find{display:flex;align-items:center;gap:6px;height:40px;padding:0 14px;border:0;border-radius:999px;background:#F2F3F5;color:#111318;font:600 13px inherit}
.hs-row{display:flex;align-items:center;gap:12px;padding:10px 0;border:0;border-top:1px solid #EEF0F2;background:none;text-align:left;font:inherit;color:inherit;width:100%}
.hs-row:first-of-type{border-top:0}
.hs-ico{flex:none;width:36px;height:36px;border-radius:50%;background:#F2F3F5;display:flex;align-items:center;justify-content:center}
.hs-tx{flex:1;display:flex;flex-direction:column}.hs-tx b{font-size:15px;font-weight:600}.hs-tx small{font-size:12px;color:#6B7079}
.hs-ok{flex:none;width:26px;height:26px;border-radius:50%;border:2px solid #D3D5DA;color:transparent;display:flex;align-items:center;justify-content:center}
.hs-ok.on{background:#111318;border-color:#111318;color:#fff}
.hs-decl{display:flex;flex-direction:column;gap:8px;padding:10px 0 4px;border-top:1px solid #EEF0F2;font-size:13px;color:#4A4F57}
.hs-decl[hidden]{display:none}
.hs-note{margin:4px 0 0;padding:10px 12px;border-radius:12px;background:#FBEED8;color:#6B3D00;font-size:13px;line-height:1.4}
.hs-note[hidden]{display:none}
.hs-done{height:56px;display:flex;align-items:center;justify-content:center;border:0;border-radius:999px;background:var(--hp-accent,#5265A0);color:#fff;font:600 17px inherit}
.hs-done:disabled{opacity:.4}
.gcam.ht .glh span{left:50%;top:34px;transform:translateX(-50%);background:#fff;color:#111318;font-size:12px}
.gcam.ht .glh::before{background:#fff}.gcam.ht .glh::after{background:#111318;box-shadow:0 5px 0 #111318}
`;
