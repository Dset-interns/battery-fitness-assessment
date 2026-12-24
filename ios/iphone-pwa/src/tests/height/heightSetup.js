// Height: the camera set-up screen (owner design E, 23 Dec 2026). The camera fills the screen; a pill at the top says whether the A4 sheet
// is found; a small sheet at the bottom has the reference (A4 sheet, the only one), a Find button, the two things that must be ready (the sheet
// and the ground line), the declarations when they are not given yet in this session, and Done. The assessor is never asked to "calibrate".
// Page wiring only: the page tells this module what is found and what each button does; nothing here measures or saves anything.

import { attachSheet } from "../../ui/bottomSheet.js";
import { kBack, kBtn, kGrab, kRow, ICON } from "../../ui/kit.js";

/** @param {string} s */
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] || c);
/** @param {string} lang @param {string} en @param {string} hi */
const L = (lang, en, hi) => (lang === "hi" ? hi : en);

const TICK = ICON.tick;

/**
 * The overlay's HTML, put inside the camera box. Built from the shared pieces (src/ui/kit.js).
 * @param {string} lang
 * @returns {string}
 */
export function heightSetupHtml(lang) {
  return `<div class="hs-top">${kBack(L(lang, "Close camera", "कैमरा बंद करें"), { id: "hsBack" })}
<span class="hs-pill" id="hsPill" role="status" aria-live="polite"></span>
<span class="hs-right">${kBack(L(lang, "Switch camera", "कैमरा बदलें"), { id: "hsFlip" }, { icon: ICON.flip, right: true })}
${kBack(L(lang, "Debug settings", "डीबग सेटिंग"), { id: "hsGear" }, { icon: ICON.gear, right: true })}</span></div>
<div class="hs-dbg" id="hsDbg" role="dialog" aria-modal="true" aria-label="${L(lang, "Debug settings", "डीबग सेटिंग")}" hidden></div>
<section class="k-sheet hs-sheet" id="hsSheet" aria-label="${L(lang, "Camera set-up", "कैमरा सेट-अप")}">
 ${kGrab(L(lang, "Show or hide the set-up", "सेट-अप दिखाएँ या छिपाएँ"), { id: "hsGrab" })}
 <div class="hs-head"><h2>${L(lang, "Camera set-up", "कैमरा सेट-अप")}</h2>
  <label class="hs-sel"><span class="hs-sr">${L(lang, "Reference", "संदर्भ")}</span><select id="hsRef"><option value="a4" selected>${L(lang, "A4 sheet", "A4 शीट")}</option></select></label>
  ${kBtn(`${ICON.refresh}${L(lang, "Find", "खोजें")}`, "plain", { id: "hsFind" })}</div>
 ${kRow({ tag: "button", id: "hsA4Row", icon: ICON.sheet, title: L(lang, "A4 sheet", "A4 शीट"), sub: "", subId: "hsA4Txt", end: "tick", tickId: "hsA4Ok" })}
 ${kRow({ tag: "button", id: "hsGrRow", icon: ICON.ground, title: L(lang, "Ground line", "ज़मीन की रेखा"), sub: "", subId: "hsGrTxt", end: "tick", tickId: "hsGrOk" })}
 <div class="hs-decl" id="hsDecl"></div>
 <p class="hs-note" id="hsNote" role="alert" hidden></p>
</section>
<div class="k-bar hs-bar">${kBtn(L(lang, "Done", "हो गया"), "main", { id: "hsDone" })}</div>`;
}

/**
 * The debug settings sheet (field tuning, src/core/tuning.js).
 * @param {string} lang
 * @param {ReadonlyArray<{key: string, pct: boolean, min: number, max: number, step: number, en: string, hi: string}>} fields
 * @param {Record<string, number|boolean>} values  in force now
 * @param {Record<string, number|boolean>} defaults
 * @returns {string}
 */
export function tuningSheetHtml(lang, fields, values, defaults) {
  const show = (/** @type {{pct: boolean}} */ f, /** @type {number} */ v) => f.pct ? String(Math.round(v * 1000) / 10) : String(v);
  const rows = fields.map(f => `<label class="hs-dr"><span>${esc(lang === "hi" ? f.hi : f.en)}<small>${L(lang, "default", "डिफ़ॉल्ट")} ${show(f, /** @type {number} */ (defaults[f.key]))}${f.pct ? " %" : ""}</small></span><span class="hs-dv"><input type="number" inputmode="decimal" data-tk="${f.key}" data-pct="${f.pct ? 1 : 0}" min="${show(f, f.min)}" max="${show(f, f.max)}" step="${show(f, f.step)}" value="${show(f, /** @type {number} */ (values[f.key]))}">${f.pct ? "%" : ""}</span></label>`).join("");
  return `<div class="hs-dbox"><h2>${L(lang, "Debug settings", "डीबग सेटिंग")}</h2><p>${L(lang, "For testing only. Saved on this phone; changed values are written to the log with each recording.", "केवल जाँच के लिए। इसी फ़ोन पर सहेजा जाता है; बदले मान हर रिकॉर्डिंग के साथ लॉग में लिखे जाते हैं।")}</p>
${rows}<label class="hs-dr"><span>${L(lang, "Keep 30 fps in dim light (exposure guard)", "कम रोशनी में 30 fps रखें (एक्सपोज़र गार्ड)")}</span><input type="checkbox" data-tk="exposureGuard" ${values.exposureGuard ? "checked" : ""}></label>
<div class="hs-da"><button type="button" id="hsDbgReset">${L(lang, "Reset", "रीसेट")}</button><button type="button" id="hsDbgClose">${L(lang, "Cancel", "रद्द")}</button><button type="button" id="hsDbgSave" class="p">${L(lang, "Save", "सहेजें")}</button></div></div>`;
}

/** @typedef {{a4: "found"|"finding"|"moved"|"lost", ground: "auto"|"manual"|"none", declNeeded: boolean, ready: boolean, note?: string, problem?: "phone"|"sheet"|null, tilt?: string, turned?: number|null}} SetupState
 * tilt: the phone's tilt in words, under the pill's message; turned: degrees the phone is turned from square to the wall, + when it must turn right (a warning: it does not stop Done)
 * note: a problem the page found that stops or limits the recording (the camera too slow, storage full), shown above Done */

/**
 * The words of the pill and the two rows for a state. Pure, so it is tested without a page.
 * @param {SetupState} s @param {string} lang
 */
export function setupWords(s, lang) {
  return {
    pill: s.problem === "phone" ? L(lang, "Stand the phone up straight", "फ़ोन को सीधा खड़ा करें") : s.problem === "sheet" ? L(lang, "The sheet is not straight", "शीट सीधी नहीं है") : s.a4 === "found" ? L(lang, "A4 sheet found", "A4 शीट मिल गई") : s.a4 === "moved" ? L(lang, "Phone moved. Finding the sheet", "फ़ोन हिला। शीट खोज रहे हैं")
      : s.a4 === "lost" ? L(lang, "A4 sheet not in view", "A4 शीट नहीं दिख रही") : L(lang, "Finding the A4 sheet", "A4 शीट खोज रहे हैं"),
    a4: s.a4 === "found" ? L(lang, "Found. Tap here to fix it by hand.", "मिल गई। हाथ से ठीक करने के लिए यहाँ टैप करें।")
      : L(lang, "Flat on the wall, whole sheet in view. Tap here to mark it by hand.", "दीवार पर सपाट, पूरी शीट दिखे। हाथ से चिह्नित करने के लिए यहाँ टैप करें।"),
    ground: s.ground === "manual" ? L(lang, "Set by hand. Tap here to put it back on the heels.", "हाथ से रखी गई। एड़ियों पर वापस लाने के लिए यहाँ टैप करें।")
      : s.ground === "auto" ? L(lang, "Found.", "मिल गई।")
      : L(lang, "Not needed to start. The app finds it when the student stands at the wall.", "शुरू करने के लिए ज़रूरी नहीं। विद्यार्थी के दीवार पर खड़े होने पर ऐप इसे खोज लेता है।"),
    problem: s.problem === "phone" ? L(lang, "The phone is leaning, which makes the height wrong. Put it on a stand, upright and level.", "फ़ोन झुका है, इससे ऊँचाई ग़लत आती है। इसे स्टैंड पर सीधा और समतल रखें।")
      : s.problem === "sheet" ? L(lang, "Stick the sheet flat and upright on the wall, right beside the student, and point the phone straight at the wall.", "शीट को दीवार पर, विद्यार्थी के ठीक बगल में, सपाट और सीधा चिपकाएँ, और फ़ोन को दीवार के ठीक सामने रखें।") : "",
    need: s.ready || s.problem ? "" : s.a4 !== "found" && s.declNeeded ? L(lang, "Before Done: the A4 sheet must be found, and both statements ticked.", "हो गया से पहले: A4 शीट मिलनी चाहिए और दोनों कथनों पर टिक होना चाहिए।")
      : s.a4 !== "found" ? L(lang, "Before Done: the A4 sheet must be found.", "हो गया से पहले: A4 शीट मिलनी चाहिए।") : s.declNeeded ? L(lang, "Before Done: tick both statements.", "हो गया से पहले: दोनों कथनों पर टिक करें।") : "",
    turned: !s.turned || s.a4 !== "found" ? "" : s.turned > 0 ? L(lang, "The phone is turned to one side, which changes the height. Turn it a little to the right, until it faces the wall straight on.", "फ़ोन एक ओर घूमा है, इससे ऊँचाई बदल जाती है। इसे थोड़ा दाईं ओर घुमाएँ, ताकि यह दीवार के ठीक सामने हो।")
      : L(lang, "The phone is turned to one side, which changes the height. Turn it a little to the left, until it faces the wall straight on.", "फ़ोन एक ओर घूमा है, इससे ऊँचाई बदल जाती है। इसे थोड़ा बाईं ओर घुमाएँ, ताकि यह दीवार के ठीक सामने हो।"),
    done: s.ready,
  };
}

/**
 * Wires the overlay. The page passes what is found now (state()), and what each button does.
 * @param {Document} doc
 * @param {{lang: string, state: () => SetupState, onBack: () => void, onFind: () => void, onAdjust: () => void, onGround?: () => void, onFlip?: () => void, onDone: () => void, declNodes: Element[],
 *   tune?: {fields: ReadonlyArray<any>, values: () => Record<string, number|boolean>, defaults: Record<string, number|boolean>, onSave: (v: Record<string, number|boolean>|null) => void}}} o
 *   tune: the debug settings; onSave(null) resets to the defaults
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
  const flip = $("hsFlip"); if (flip) flip.onclick = () => { if (o.onFlip) o.onFlip(); };
  const gr = $("hsGrRow"); if (gr) gr.onclick = () => { if (o.onGround) o.onGround(); };
  const gear = $("hsGear"), dbg = $("hsDbg"), tn = o.tune;
  if (gear && !tn) gear.hidden = true;
  if (gear && dbg && tn) {
    const close = () => { dbg.hidden = true; };
    gear.onclick = () => {
      dbg.innerHTML = tuningSheetHtml(o.lang, tn.fields, tn.values(), tn.defaults); dbg.hidden = false;
      const q = (/** @type {string} */ id) => doc.getElementById(id);
      const c = q("hsDbgClose"), r = q("hsDbgReset"), sv = q("hsDbgSave");
      if (c) c.onclick = close;
      if (r) r.onclick = () => { tn.onSave(null); close(); };
      if (sv) sv.onclick = () => {
        /** @type {Record<string, number|boolean>} */ const v = {};
        dbg.querySelectorAll("[data-tk]").forEach(el => { const i = /** @type {HTMLInputElement} */ (el), k = i.dataset.tk || ""; if (i.type === "checkbox") v[k] = i.checked; else { const n = parseFloat(i.value); if (Number.isFinite(n)) v[k] = i.dataset.pct === "1" ? n / 100 : n; } });
        tn.onSave(v); close();
      };
    };
  }
  if (done) done.onclick = () => { if (!(/** @type {HTMLButtonElement} */ (done)).disabled) o.onDone(); };
  let last = "";
  const refresh = () => {
    const s = o.state(), w = setupWords(s, o.lang), key = JSON.stringify([s, w.pill]);
    if (key === last) return;      // called every frame: the page is touched only when something changed
    last = key;
    const good = s.a4 === "found" && !s.problem, words = [w.problem, w.turned, s.note, w.need].filter(Boolean).join(" ");
    const pill = $("hsPill"); if (pill) { pill.innerHTML = (good ? TICK : `<span class="hs-spin" aria-hidden="true"></span>`) + `<span>${esc(w.pill)}${s.tilt ? `<small class="hs-tilt">${esc(s.tilt)}</small>` : ""}</span>`; pill.classList.toggle("ok", good); }
    const a4t = $("hsA4Txt"); if (a4t) a4t.textContent = w.a4;
    const grt = $("hsGrTxt"); if (grt) grt.textContent = w.ground;
    const a4o = $("hsA4Ok"); if (a4o) a4o.classList.toggle("on", s.a4 === "found" && s.problem !== "sheet");
    const gro = $("hsGrOk"); if (gro) { gro.classList.toggle("on", s.ground !== "none"); gro.classList.toggle("hs-off", s.ground === "none"); }      // no empty circle: it looked like something still to do (owner, 24 Dec 2026)
    if (decl) decl.hidden = !s.declNeeded;
    const note = $("hsNote"); if (note) { note.textContent = words; note.hidden = !words; }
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
.gcam.ht .cam-wrap{background:#111318}
.gcam.ht .cam-wrap video:not([data-live]){opacity:0}
.hs-starting{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;gap:10px;color:#C9CCD2;font-size:14px;z-index:1;pointer-events:none}
.cam-wrap.live .hs-starting{display:none}
.hs-starting .hs-spin{border-color:#3A3F48;border-top-color:#C9CCD2}
.gcam.ht .cam-wrap.hs:not(.fs):not(.rd):not(.spm){position:fixed;inset:0;z-index:60;width:100%;height:100dvh;max-height:none;aspect-ratio:auto;border-radius:0;touch-action:none}
.gcam.ht .cam-wrap .capzone,.gcam.ht .cam-wrap .cam-hud-top,.gcam.ht .cam-wrap .cam-hud-bottom,.gcam.ht .cam-wrap .hud-live-metric{display:none!important}
.cam-wrap .hs-top,.cam-wrap .hs-sheet{display:none}
.cam-wrap .hs-bar{display:none}
.cam-wrap.hs:not(.fs):not(.rd):not(.spm) .hs-top,.cam-wrap.hs:not(.fs):not(.rd):not(.spm) .hs-sheet,.cam-wrap.hs:not(.fs):not(.rd):not(.spm) .hs-bar{display:flex}
.hs-top{position:absolute;left:16px;right:16px;top:calc(14px + var(--st,0px));z-index:72;justify-content:space-between;align-items:flex-start;pointer-events:none}
.hs-top .k-round{pointer-events:auto}
.hs-off{visibility:hidden}
.hs-right{display:flex;flex-direction:column;gap:10px;pointer-events:none}
.hs-top .k-round[hidden]{visibility:hidden}
.hs-dbg{position:absolute;inset:0;z-index:80;background:rgba(17,19,24,.55);display:flex;align-items:flex-end}
.hs-dbg[hidden]{display:none}
.hs-dbox{width:100%;max-height:85dvh;overflow-y:auto;background:#fff;color:#111318;border-radius:28px 28px 0 0;padding:20px 20px calc(16px + var(--sb,0px));display:flex;flex-direction:column;gap:12px}
.hs-dbox h2{margin:0;font-size:20px;font-weight:800}.hs-dbox p{margin:0;font-size:13px;color:#6B7079}
.hs-dr{display:flex;align-items:center;gap:12px;font-size:14px;font-weight:600}.hs-dr>span:first-child{flex:1;display:flex;flex-direction:column}.hs-dr small{font-weight:400;color:#6B7079;font-size:12px}
.hs-dv{display:flex;align-items:center;gap:4px}.hs-dv input{width:76px;height:40px;border:0;border-radius:12px;background:#F2F3F5;text-align:right;padding:0 10px;font:600 15px inherit;color:#111318}
.hs-dr input[type=checkbox]{width:24px;height:24px}
.hs-da{display:flex;gap:8px;margin-top:6px}.hs-da button{flex:1;height:48px;border:0;border-radius:999px;background:#F2F3F5;color:#111318;font:600 15px inherit}.hs-da button.p{background:var(--k-accent);color:#fff}
.hs-pill{margin-top:4px;max-width:calc(100% - 120px);display:flex;align-items:center;justify-content:center;gap:8px;min-height:36px;padding:7px 14px;box-sizing:border-box;border-radius:18px;background:#fff;color:#111318;font-size:14px;font-weight:600;line-height:1.3;text-align:center;box-shadow:0 2px 10px rgba(0,0,0,.15)}
.hs-tilt{display:block;font-size:12px;font-weight:500;color:#6B7079;font-variant-numeric:tabular-nums}
.hs-spin{width:12px;height:12px;border-radius:50%;border:2px solid #C9CCD2;border-top-color:#111318;animation:hsspin .9s linear infinite}
@keyframes hsspin{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){.hs-spin{animation:none}}
.hs-sheet{position:absolute;left:0;right:0;bottom:calc(78px + var(--sb,0px));z-index:72;flex-direction:column;gap:0;padding:0 20px 12px;max-height:62dvh;overflow-y:auto}
.hs-bar{position:absolute;left:0;right:0;bottom:0;z-index:73}
.hs-head{display:flex;align-items:center;gap:8px;margin-bottom:4px}
.hs-head h2{flex:1;margin:0;font-size:20px;font-weight:800;letter-spacing:-.01em}
.hs-head .k-plain{height:40px;font-size:13px}
.hs-sel select{height:40px;border:0;border-radius:999px;background:#F2F3F5;color:#111318;font:600 13px inherit;padding:0 30px 0 14px;appearance:none;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='14' height='14' viewBox='0 0 24 24' fill='none' stroke='%23111318' stroke-width='2' stroke-linecap='round'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E");background-repeat:no-repeat;background-position:right 10px center}
.hs-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
.hs-decl{display:flex;flex-direction:column;gap:8px;padding:10px 0 4px;border-top:1px solid #EEF0F2;font-size:13px;color:#4A4F57}
.hs-decl[hidden]{display:none}
.hs-note{margin:4px 0 0;padding:10px 12px;border-radius:12px;background:#FBEED8;color:#6B3D00;font-size:13px;line-height:1.4}
.hs-note[hidden]{display:none}
.gcam.ht .sp .spseg,.gcam.ht .sp .spother{display:none!important}
.gcam.ht .sp .sptop{background:none;padding:calc(14px + var(--st,0px)) 16px 0;align-items:center;gap:12px}
.gcam.ht .sp .sptop button.k-round{flex:none;width:44px;height:44px;margin:0;padding:0;border:0;border-radius:50%;background:#fff;color:#111318;font-size:0;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 10px rgba(0,0,0,.14)}      /* the shared round button (.k-round), over the older picker rule */
.gcam.ht .sp .sptop button svg{position:static;inset:auto;width:20px;height:20px}      /* the picker's own rule stretches every svg inside it over the whole picture */
.gcam.ht .sp .sptop>div{background:#fff;color:#111318;border-radius:18px;padding:8px 14px;box-shadow:0 2px 10px rgba(0,0,0,.15)}
.gcam.ht .sp .sptop b{font-size:15px;font-weight:700}.gcam.ht .sp .sptop span{font-size:12px;color:#6B7079;opacity:1}.gcam.ht .sp .sptop span.bad{color:#8C4F00}
.gcam.ht .sp .sph{border-color:#fff;background:rgba(255,255,255,.15)}.gcam.ht .sp .sph::after{background:#fff;box-shadow:0 0 0 1.5px #111318}.gcam.ht .sp .sph.on{border-color:#fff;border-width:3px}
.gcam.ht .sp #spLine{stroke:#fff}.gcam.ht .sp #spCands circle{fill:rgba(255,255,255,.18);stroke:#fff}
.gcam.ht .sp #spLoupe{border-color:#fff}
.gcam.ht .sp .spbot{background:#fff;color:#111318;border-radius:28px 28px 0 0;padding:18px 16px calc(14px + var(--sb,0px));gap:10px}
.gcam.ht .sp .spfind{height:48px;min-height:0;margin:0;border-radius:999px;box-shadow:none;background:#F2F3F5;color:#111318;font-size:15px;font-weight:600}
.gcam.ht .sp .spact button{height:56px;border-radius:999px;font-size:17px}
.gcam.ht .sp #spCancel{background:var(--k-chip);color:var(--k-ink);box-shadow:none}.gcam.ht .sp #spSave{background:var(--k-accent);color:#fff}
.gcam.ht .sp .spinfo{color:#6B7079;font-size:13px}
.gcam.ht .jr .jrtop,.gcam.ht .jg .jgtop{margin:calc(12px + var(--st,0px)) 16px 0;padding:12px 16px;border-radius:18px;background:#fff;color:#111318;box-shadow:0 2px 12px rgba(0,0,0,.18)}
.gcam.ht .jr .jrtop b,.gcam.ht .jg .jgtitle{font-size:17px;font-weight:700}
.gcam.ht .jr .jrtop span,.gcam.ht .jg .jgsub{font-size:14px;color:#4A4F57;opacity:1;font-weight:500}
.gcam.ht .jg.t-fix .jgsub{color:#8C4F00;font-weight:600}
.gcam.ht .jg .jgstep{color:#6B7079}.gcam.ht .jg .jghint{color:#8C4F00}
.gcam.ht .jg .jgtimer{font-size:44px;font-weight:700;color:#fff;text-shadow:0 1px 8px rgba(0,0,0,.6)}
.gcam.ht .jr .jrbot,.gcam.ht .jg .jgbot{background:none}
.gcam.ht .jr .jrbot #jrCancel,.gcam.ht .jg .jgbot #jgCancel{justify-self:start;min-height:0;padding:0}      /* the shared round button (.k-round) */
.gcam.ht .glh span{left:50%;top:34px;transform:translateX(-50%);background:#fff;color:#111318;font-size:12px}
/* only the white knob can be dragged: the band is as wide as the screen and a stray touch used to move the line */
.gcam.ht .camworld .glh{pointer-events:none}.gcam.ht .camworld .glh::before{pointer-events:auto}
.gcam.ht .glh::before{background:#fff}.gcam.ht .glh::after{background:#111318;box-shadow:0 5px 0 #111318}
`;
