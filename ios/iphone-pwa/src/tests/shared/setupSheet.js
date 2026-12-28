// The camera set-up screen every camera test shares (owner design E, 23 Dec 2026, first built for Height). The camera fills the screen; a pill at the
// top says whether the A4 sheet is found; a small sheet at the bottom has the reference (A4 sheet, the only one), a Find button, the two things that
// must be ready (the sheet, and one row of the test's own), the declarations when they are not given yet in this session, and Done.
// The assessor is never asked to "calibrate". Page wiring only: the page says what is found and what each button does; nothing here measures or saves.

import { attachSheet } from "../../ui/bottomSheet.js";
import { kBack, kBtn, kGrab, kRow, ICON, esc } from "../../ui/kit.js";

/** @param {string} lang @param {string} en @param {string} hi */
const L = (lang, en, hi) => (lang === "hi" ? hi : en);
/** What stays in view of the closed set-up sheet (px): the handle and one line. Own design. */
const STRIP_PX = 46;

const TICK = ICON.tick;

/** The tests whose camera screens (set-up, marking the sheet by hand, recording) have the new look. The page gives their camera box the class "ht". A test is added here when its screens are built. */
const NEW_CAMERA_SCREENS = Object.freeze(["height", "vertical_jump", "sprint_30m", "shuttle_run", "endurance_run", "sit_ups", "medicine_ball_throw", "broad_jump", "sit_and_reach"]);
/** @param {string} testKey @returns {boolean} */
export const hasNewCameraScreens = testKey => NEW_CAMERA_SCREENS.includes(testKey);

/** @typedef {{a4: "found"|"finding"|"moved"|"lost", ground: "auto"|"manual"|"none", declNeeded: boolean, ready: boolean, note?: string, problem?: "phone"|"sheet"|"turn"|null, turnTo?: "right"|"left"|null, tilt?: string, rows?: Record<string, boolean>}} SetupState
 * rows: for a test without the A4 sheet, which of its own rows are set; ground: the state of the test's own row; tilt: the phone's tilt in words, under the pill's message
 * note: a problem the page found that stops or limits the recording (the camera too slow, storage full), shown above Done */
/** @typedef {{pill: string, a4: string, ground: string, problem: string, need: string, done: boolean, rows?: Record<string, string>, good?: boolean}} SetupWords  the words of the pill, the two rows (or the test's own rows) and the note; good: the pill's tick, for a test without the A4 sheet; done: whether Done can be pressed */

/**
 * The overlay's HTML, put inside the camera box. Built from the shared pieces (src/ui/kit.js).
 * @param {string} lang
 * @param {{icon: string, title: string, fixed?: boolean}|null} row  the test's own second row, under the A4 sheet (Height: the ground line); fixed: a reminder only, nothing to tap; null for a test without the A4 sheet
 * @param {{rows?: ReadonlyArray<{id: string, icon: string, title: string, fixed?: boolean, attrs?: Record<string, string>}>, tool?: string, extra?: string}} [o]  rows: its own rows instead, one for each thing to set; tool: a button beside the title; extra: more controls under the rows (safe HTML)
 * @returns {string}
 */
export function setupSheetHtml(lang, row, o = {}) {
  const a4Tool = `<label class="hs-sel"><span class="hs-sr">${L(lang, "Reference", "संदर्भ")}</span><select id="hsRef"><option value="a4" selected>${L(lang, "A4 sheet", "A4 शीट")}</option></select></label>
  ${kBtn(`${ICON.refresh}${L(lang, "Find", "खोजें")}`, "plain", { id: "hsFind" })}`;
  const rows = (row ? [kRow({ tag: "button", id: "hsA4Row", icon: ICON.sheet, title: L(lang, "A4 sheet", "A4 शीट"), sub: "", subId: "hsA4Txt", end: "tick", tickId: "hsA4Ok" }),
    kRow({ tag: row.fixed ? "div" : "button", id: "hsGrRow", icon: row.icon, title: row.title, sub: "", subId: "hsGrTxt", end: "tick", tickId: "hsGrOk" })] : [])
    .concat((o.rows || []).map(r => kRow({ tag: r.fixed ? "div" : "button", id: r.id, icon: r.icon, title: r.title, sub: "", subId: `${r.id}Txt`, end: "tick", tickId: `${r.id}Ok`, ...r.attrs })));
  return `<div class="hs-top">${kBack(L(lang, "Close camera", "कैमरा बंद करें"), { id: "hsBack" })}
<span class="hs-pill" id="hsPill" role="status" aria-live="polite"></span>
<span class="hs-right">${kBack(L(lang, "Switch camera", "कैमरा बदलें"), { id: "hsFlip" }, { icon: ICON.flip, right: true })}
${kBack(L(lang, "Debug settings", "डीबग सेटिंग"), { id: "hsGear" }, { icon: ICON.gear, right: true })}</span></div>
<div class="hs-dbg" id="hsDbg" role="dialog" aria-modal="true" aria-label="${L(lang, "Debug settings", "डीबग सेटिंग")}" hidden></div>
<section class="k-sheet hs-sheet" id="hsSheet" aria-label="${L(lang, "Camera set-up", "कैमरा सेट-अप")}">
 ${kGrab(L(lang, "Show or hide the set-up", "सेट-अप दिखाएँ या छिपाएँ"), { id: "hsGrab" })}
 <span class="hs-left" id="hsLeft" aria-hidden="true"></span>
 <div class="hs-head"><h2>${L(lang, "Camera set-up", "कैमरा सेट-अप")}</h2>
  ${row ? a4Tool : ""}${o.tool || ""}</div>
 <div class="hs-note" id="hsNote" role="alert" hidden></div>
 <div class="k-card k-lines hs-list">${rows.join("")}${o.extra ? `<div class="hs-extra">${o.extra}</div>` : ""}</div>
 <div class="hs-decl" id="hsDecl"></div>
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

/**
 * Wires the overlay. The page passes what is found now (state()), and what each button does.
 * @param {Document} doc
 * @param {{lang: string, words: (s: any, lang: string) => SetupWords, state: () => SetupState, onBack: () => void, onFind: () => void, onAdjust: () => void, onGround?: () => void, onFlip?: () => void, onDone: () => void, declNodes: Element[], rows?: string[], open?: boolean,
 *   tune?: {fields: ReadonlyArray<any>, values: () => Record<string, number|boolean>, defaults: Record<string, number|boolean>, onSave: (v: Record<string, number|boolean>|null) => void}}} o
 *   rows: the ids of the test's own rows; open: the sheet starts open although the declarations are given; tune: the debug settings; onSave(null) resets to the defaults
 * @returns {{refresh: () => void, sheet: ReturnType<typeof attachSheet>|null}}
 */
export function bindSetupSheet(doc, o) {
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
    const s = o.state(), w = o.words(s, o.lang), key = JSON.stringify([s, w.pill]);
    if (key === last) return;      // called every frame: the page is touched only when something changed
    last = key;
    const good = w.good ?? (s.a4 === "found" && !s.problem), words = [w.problem, s.note, w.need].filter(Boolean).flatMap(x => String(x).split("\n")).filter(Boolean);
    const pill = $("hsPill"); if (pill) { pill.innerHTML = (good ? TICK : w.good === false ? "" : `<span class="hs-spin" aria-hidden="true"></span>`) + `<span>${esc(w.pill)}${s.tilt ? `<small class="hs-tilt">${esc(s.tilt)}</small>` : ""}</span>`; pill.classList.toggle("ok", good); }
    const a4t = $("hsA4Txt"); if (a4t) a4t.textContent = w.a4;
    const grt = $("hsGrTxt"); if (grt) grt.textContent = w.ground;
    const a4o = $("hsA4Ok"); if (a4o) a4o.classList.toggle("on", s.a4 === "found" && s.problem !== "sheet");
    const gro = $("hsGrOk"); if (gro) { gro.classList.toggle("on", s.ground !== "none"); gro.classList.toggle("hs-off", s.ground === "none"); }      // no empty circle: it looked like something still to do (owner, 24 Dec 2026)
    for (const id of o.rows || []) {
      const txt = $(`${id}Txt`), ok = $(`${id}Ok`), set = !!(s.rows && s.rows[id]);
      if (txt) txt.textContent = (w.rows && w.rows[id]) || "";
      if (ok) { ok.classList.toggle("on", set); ok.classList.toggle("hs-off", !set); }
    }
    if (decl) decl.hidden = !s.declNeeded;
    const note = $("hsNote"); if (note) { note.innerHTML = words.map(x => `<span class="hs-w"><i aria-hidden="true">!</i><span>${esc(x)}</span></span>`).join(""); note.hidden = !words.length; }
    const left = $("hsLeft"); if (left) left.textContent = words.length ? L(o.lang, `${words.length} to do`, `${words.length} काम बाकी`) : L(o.lang, "Camera set-up", "कैमरा सेट-अप");
    if (done) (/** @type {HTMLButtonElement} */ (done)).disabled = !w.done;
  };
  refresh();
  // The sheet collapses to a strip above Done that says how much is left to do (owner, 25 Dec 2026), so the camera has the screen (owner request 23 Dec 2026); it opens by itself while the declarations are needed.
  const sheetEl = $("hsSheet");
  const sh = sheetEl ? attachSheet({
    sheet: /** @type {HTMLElement} */ (sheetEl), scroller: /** @type {HTMLElement} */ (sheetEl), handle: $("hsGrab"),
    closed: () => Math.max(0, sheetEl.offsetHeight - STRIP_PX),
    onMove: (off, max) => { const shut = max > 0 && max - off < 4; if (shut !== sheetEl.classList.contains("shut")) sheetEl.classList.toggle("shut", shut); },
    start: o.open || o.state().declNeeded ? "open" : "closed",
  }) : null;
  return { refresh, sheet: sh };
}

/** The styles of the new camera screens, for every page with the class "ht" (set-up, the hand-marking of the sheet, the recording screen). Black and grey;
 * the only colour is the Done button (the page's accent). The camera box fills the screen while setting up. */
export const SETUP_SHEET_CSS = `
.gcam.ht .cam-wrap{background:#111318}
.gcam.ht .cam-wrap video:not([data-live]){opacity:0}
.hs-starting{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;gap:10px;color:#E3E5E8;font-size:var(--t-s);z-index:1;pointer-events:none}
.cam-wrap.live .hs-starting{display:none}
.hs-starting .hs-spin{border-color:#111318;border-top-color:#E3E5E8}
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
.hs-dbox{width:100%;max-height:85dvh;overflow-y:auto;background:#fff;color:#111318;border-radius:var(--r-4) var(--r-4) 0 0;padding:20px 20px calc(16px + var(--sb,0px));display:flex;flex-direction:column;gap:12px}
.hs-dbox h2{margin:0;font-size:var(--t-l);font-weight:700}.hs-dbox p{margin:0;font-size:var(--t-s);color:#5F646D}
.hs-dr{display:flex;align-items:center;gap:12px;font-size:var(--t-s);font-weight:600}.hs-dr>span:first-child{flex:1;display:flex;flex-direction:column}.hs-dr small{font-weight:400;color:#5F646D;font-size:var(--t-xs)}
.hs-dv{display:flex;align-items:center;gap:4px}.hs-dv input{width:76px;height:40px;border:0;border-radius:var(--r-2);background:#F2F3F5;text-align:right;padding:0 10px;font-family:inherit;font-weight:600;font-size:var(--t-m);color:#111318}
.hs-dr input[type=checkbox]{width:24px;height:24px}
.hs-da{display:flex;gap:8px;margin-top:6px}.hs-da button{flex:1;height:48px;border:0;border-radius:999px;background:#F2F3F5;color:#111318;font-family:inherit;font-weight:600;font-size:var(--t-m)}.hs-da button.p{background:var(--k-accent);color:#fff}
.hs-pill{margin-top:4px;max-width:calc(100% - 120px);display:flex;align-items:center;justify-content:center;gap:8px;min-height:36px;padding:7px 14px;box-sizing:border-box;border-radius:var(--r-3);background:#fff;color:#111318;font-size:var(--t-s);font-weight:600;line-height:1.3;text-align:center;box-shadow:var(--sh-2)}
.hs-tilt{display:block;font-size:var(--t-xs);font-weight:400;color:#5F646D;font-variant-numeric:tabular-nums}
.hs-spin{width:12px;height:12px;border-radius:50%;border:2px solid #E3E5E8;border-top-color:#111318;animation:spin .9s linear infinite}
@media (prefers-reduced-motion:reduce){.hs-spin{animation:none}}
.hs-sheet{position:absolute;left:0;right:0;bottom:calc(78px + var(--sb,0px));z-index:72;flex-direction:column;gap:0;padding:0 20px 12px;max-height:62dvh;overflow-y:auto}
.hs-bar{position:absolute;left:0;right:0;bottom:0;z-index:73}
.hs-head{display:flex;align-items:center;gap:8px;margin-bottom:4px}
.hs-head h2{flex:1;margin:0;font-size:var(--t-l);font-weight:700;letter-spacing:-.01em}
.hs-head .k-plain{height:40px;font-size:var(--t-s)}
.hs-sel select{height:40px;border:0;border-radius:999px;background:#F2F3F5;color:#111318;font-family:inherit;font-weight:600;font-size:var(--t-s);padding:0 30px 0 14px;appearance:none;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='14' height='14' viewBox='0 0 24 24' fill='none' stroke='%23111318' stroke-width='2' stroke-linecap='round'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E");background-repeat:no-repeat;background-position:right 10px center}
.hs-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
.hs-decl{display:flex;flex-direction:column;gap:8px;padding:10px 0 4px;border-top:1px solid #F2F3F5;font-size:var(--t-s);color:#5F646D}
.hs-decl .chk,.hs-decl span,.hs-decl .field label{font-size:var(--t-s)}.hs-decl .field input{font-size:var(--t-m)}
.hs-decl[hidden]{display:none}
.hs-note{margin:4px 0 0;padding:10px 12px;border-radius:var(--r-2);background:#FBEFE8;color:#A84B22;font-size:var(--t-s);line-height:1.4}
.hs-note[hidden]{display:none}
.gcam.ht .sp .sptop{background:none;padding:calc(14px + var(--st,0px)) 16px 0;align-items:center;gap:12px}
.gcam.ht .sp .sptop button.k-round{flex:none;width:44px;height:44px;margin:0;padding:0;border:0;border-radius:50%;background:#fff;color:#111318;font-size:0;display:flex;align-items:center;justify-content:center;box-shadow:var(--sh-2)}      /* the shared round button (.k-round), over the older picker rule */
.gcam.ht .sp .sptop button svg{position:static;inset:auto;width:20px;height:20px}      /* the picker's own rule stretches every svg inside it over the whole picture */
.gcam.ht .sp .sptop>div{background:#fff;color:#111318;border-radius:var(--r-3);padding:8px 14px;box-shadow:var(--sh-2)}
.gcam.ht .sp .sptop b{font-size:var(--t-m);font-weight:600}.gcam.ht .sp .sptop span{font-size:var(--t-xs);color:#5F646D;opacity:1}.gcam.ht .sp .sptop span.bad{color:#A84B22}
.gcam.ht .sp .sph{border-color:#fff;background:rgba(255,255,255,.15)}.gcam.ht .sp .sph::after{background:#fff;box-shadow:0 0 0 1.5px #111318}.gcam.ht .sp .sph.on{border-color:#fff;border-width:3px}
.gcam.ht .sp #spLine{stroke:#fff}.gcam.ht .sp #spCands circle{fill:rgba(255,255,255,.18);stroke:#fff}
.gcam.ht .sp #spLoupe{border-color:#fff}
.gcam.ht .sp .spbot{background:#fff;color:#111318;border-radius:var(--r-4) var(--r-4) 0 0;padding:18px 16px calc(14px + var(--sb,0px));gap:10px}
.gcam.ht .sp .spfind{height:48px;min-height:0;margin:0;border-radius:999px;box-shadow:none;background:#F2F3F5;color:#111318;font-size:var(--t-m);font-weight:600}
.gcam.ht .sp .spseg button{box-shadow:none;border-radius:var(--r-2);background:var(--k-chip);color:var(--k-ink);font-size:var(--t-xs)}.gcam.ht .sp .spseg button[aria-checked=true]{background:var(--k-ink);color:var(--k-card)}.gcam.ht .sp .spseg b{font-size:var(--t-m)}.gcam.ht .sp .spother input{box-shadow:none;background:var(--k-chip);color:var(--k-ink)}
.gcam.ht .sp .spact button{height:56px;border-radius:999px;font-size:var(--t-m)}
.gcam.ht .sp #spCancel{background:var(--k-chip);color:var(--k-ink);box-shadow:none}.gcam.ht .sp #spSave{background:var(--k-accent);color:#fff}
.gcam.ht .sp .spinfo{color:#5F646D;font-size:var(--t-s)}
.gcam.ht .jr .jrtop,.gcam.ht .jg .jgtop{margin:calc(12px + var(--st,0px)) 16px 0;padding:12px 16px;border-radius:var(--r-3);background:#fff;color:#111318;box-shadow:var(--sh-2)}
.gcam.ht .jr .jrtop b,.gcam.ht .jg .jgtitle{font-size:var(--t-m);font-weight:600}
.gcam.ht .jr .jrtop span,.gcam.ht .jg .jgsub{font-size:var(--t-s);color:#5F646D;opacity:1;font-weight:400}
.gcam.ht .jg.t-fix .jgsub{color:#A84B22;font-weight:600}
.gcam.ht .jg .jgstep{color:#5F646D;opacity:1;font-size:var(--t-xs)}.gcam.ht .jg .jghint{color:#A84B22;font-size:var(--t-s)}
.gcam.ht .jg .jgtimer{font-size:var(--t-n);font-weight:700;color:#fff;text-shadow:0 1px 8px rgba(0,0,0,.6)}
.gcam.ht .jr .jrbot,.gcam.ht .jg .jgbot{background:none}
.gcam.ht .jr .jrbot #jrCancel,.gcam.ht .jg .jgbot #jgCancel{position:absolute;left:16px;top:calc(14px + var(--st,0px));width:44px;height:44px;min-height:0;padding:0;background:#fff;color:#111318}      /* the shared round button (.k-round), at the top left as on every other screen; the older rules for these two made it see-through */
.gcam.ht .jr .jrtop,.gcam.ht .jg .jgtop{margin-left:76px}.gcam.ht #jrGo,.gcam.ht #jgStop{grid-column:2}
.gcam.ht .glh span{left:50%;top:34px;transform:translateX(-50%);background:#fff;color:#111318;font-size:var(--t-xs)}
/* only the white knob can be dragged: the band is as wide as the screen and a stray touch used to move the line */
.gcam.ht .camworld .glh{pointer-events:none}.gcam.ht .camworld .glh::before{pointer-events:auto}
.gcam.ht .glh::before{background:#fff}.gcam.ht .glh::after{background:#111318;box-shadow:0 5px 0 #111318}
`;
