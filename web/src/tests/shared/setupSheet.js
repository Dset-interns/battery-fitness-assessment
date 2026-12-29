// The camera set-up screen every camera test shares (owner design E, 23 Dec 2026, first built for Height). The
// camera fills the screen; a pill at the top says whether the A4 sheet is found; a small sheet at the bottom has
// the reference (A4 sheet, the only one), a Find button, the two things that must be ready (the sheet, and one row
// of the test's own), the declarations when they are not given yet in this session, and Done. The assessor is
// never asked to "calibrate". Page wiring only: the page says what is found and what each button does; nothing
// here measures or saves.
import { attachSheet } from "../../ui/parts/bottomSheet.js";
import { ICON, esc, kBack, kBtn, kGrab, kRow } from "../../ui/parts/kit.js";

/** @param {string} lang @param {string} en @param {string} hi */
const L = (lang, en, hi) => (lang === "hi" ? hi : en);

/** What stays in view of the closed set-up sheet (px): the handle and one line. Own design. */
const STRIP_PX = 46;

const TICK = ICON.tick;

/**
 * The tests whose camera screens (set-up, marking the sheet by hand, recording) have the new look. The page
 * gives their camera box the class "ht". A test is added here when its screens are built.
 */
const NEW_CAMERA_SCREENS = Object.freeze([
  "height",
  "vertical_jump",
  "sprint_30m",
  "shuttle_run",
  "endurance_run",
  "sit_ups",
  "medicine_ball_throw",
  "broad_jump",
  "sit_and_reach",
]);

/** @param {string} testKey @returns {boolean} */
export const hasNewCameraScreens = testKey => NEW_CAMERA_SCREENS.includes(testKey);

/**
 * @typedef {{a4: "found"|"finding"|"moved"|"lost", ground: "auto"|"manual"|"none", declNeeded: boolean, ready:
 *   boolean, note?: string, problem?: "phone"|"sheet"|"turn"|null, turnTo?: "right"|"left"|null, tilt?: string,
 *   rows?: Record<string, boolean>}} SetupState rows: for a test without the A4 sheet, which of its own rows are
 *   set; ground: the state of the test's own row; tilt: the phone's tilt in words, under the pill's message note:
 *   a problem the page found that stops or limits the recording (the camera too slow, storage full), shown above
 *   Done
 */
/**
 * @typedef {{pill: string, a4: string, ground: string, problem: string, need: string, done: boolean, rows?:
 *   Record<string, string>, good?: boolean}} SetupWords the words of the pill, the two rows (or the test's own
 *   rows) and the note; good: the pill's tick, for a test without the A4 sheet; done: whether Done can be pressed
 */

/**
 * The overlay's HTML, put inside the camera box. Built from the shared pieces (src/ui/parts/kit.js).
 * @param {string} lang
 * @param {{icon: string, title: string, fixed?: boolean}|null} row the test's own second row, under the A4
 *   sheet (Height: the ground line); fixed: a reminder only, nothing to tap; null for a test without the A4 sheet
 * @param {{rows?: ReadonlyArray<{id: string, icon: string, title: string, fixed?: boolean, attrs?:
 *   Record<string, string>}>, tool?: string, extra?: string}} [o] rows: its own rows instead, one for each thing
 *   to set; tool: a button beside the title; extra: more controls under the rows (safe HTML)
 * @returns {string}
 */
export function setupSheetHtml(lang, row, o = {}) {
  const a4Tool = `<label class="hs-sel"><span class="hs-sr">${L(lang, "Reference", "संदर्भ")}</span><select id="hsRef"><option value="a4" selected>${L(lang, "A4 sheet", "A4 शीट")}</option></select></label>
  ${kBtn(`${ICON.refresh}${L(lang, "Find", "खोजें")}`, "plain", { id: "hsFind" })}`;
  const rows = (
    row
      ? [
          kRow({
            tag: "button",
            id: "hsA4Row",
            icon: ICON.sheet,
            title: L(lang, "A4 sheet", "A4 शीट"),
            sub: "",
            subId: "hsA4Txt",
            end: "tick",
            tickId: "hsA4Ok",
          }),
          kRow({
            tag: row.fixed ? "div" : "button",
            id: "hsGrRow",
            icon: row.icon,
            title: row.title,
            sub: "",
            subId: "hsGrTxt",
            end: "tick",
            tickId: "hsGrOk",
          }),
        ]
      : []
  ).concat(
    (o.rows || []).map(r =>
      kRow({
        tag: r.fixed ? "div" : "button",
        id: r.id,
        icon: r.icon,
        title: r.title,
        sub: "",
        subId: `${r.id}Txt`,
        end: "tick",
        tickId: `${r.id}Ok`,
        ...r.attrs,
      }),
    ),
  );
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
 * The debug settings sheet (field tuning, src/app/tuning.js).
 * @param {string} lang
 * @param {ReadonlyArray<{key: string, pct: boolean, min: number, max: number, step: number, en: string, hi:
 *   string}>} fields
 * @param {Record<string, number|boolean>} values in force now
 * @param {Record<string, number|boolean>} defaults
 * @returns {string}
 */
export function tuningSheetHtml(lang, fields, values, defaults) {
  const show = (/** @type {{pct: boolean}} */ f, /** @type {number} */ v) =>
    f.pct ? String(Math.round(v * 1000) / 10) : String(v);
  const rows = fields
    .map(
      f =>
        `<label class="hs-dr"><span>${esc(lang === "hi" ? f.hi : f.en)}<small>${L(lang, "default", "डिफ़ॉल्ट")} ${show(f, /** @type {number} */ (defaults[f.key]))}${f.pct ? " %" : ""}</small></span><span class="hs-dv"><input type="number" inputmode="decimal" data-tk="${f.key}" data-pct="${f.pct ? 1 : 0}" min="${show(f, f.min)}" max="${show(f, f.max)}" step="${show(f, f.step)}" value="${show(f, /** @type {number} */ (values[f.key]))}">${f.pct ? "%" : ""}</span></label>`,
    )
    .join("");
  return `<div class="hs-dbox"><h2>${L(lang, "Debug settings", "डीबग सेटिंग")}</h2><p>${L(lang, "For testing only. Saved on this phone; changed values are written to the log with each recording.", "केवल जाँच के लिए। इसी फ़ोन पर सहेजा जाता है; बदले मान हर रिकॉर्डिंग के साथ लॉग में लिखे जाते हैं।")}</p>
${rows}<label class="hs-dr"><span>${L(lang, "Keep 30 fps in dim light (exposure guard)", "कम रोशनी में 30 fps रखें (एक्सपोज़र गार्ड)")}</span><input type="checkbox" data-tk="exposureGuard" ${values.exposureGuard ? "checked" : ""}></label>
<div class="hs-da"><button type="button" id="hsDbgReset">${L(lang, "Reset", "रीसेट")}</button><button type="button" id="hsDbgClose">${L(lang, "Cancel", "रद्द")}</button><button type="button" id="hsDbgSave" class="p">${L(lang, "Save", "सहेजें")}</button></div></div>`;
}

/**
 * Wires the overlay. The page passes what is found now (state()), and what each button does.
 * @param {Document} doc
 * @param {{lang: string, words: (s: any, lang: string) => SetupWords, state: () => SetupState, onBack: () =>
 *   void, onFind: () => void, onAdjust: () => void, onGround?: () => void, onFlip?: () => void, onDone: () =>
 *   void, declNodes: Element[], rows?: string[], open?: boolean, tune?: {fields: ReadonlyArray<any>, values: ()
 *   => Record<string, number|boolean>, defaults: Record<string, number|boolean>, onSave: (v: Record<string,
 *   number|boolean>|null) => void}}} o rows: the ids of the test's own rows; open: the sheet starts open although
 *   the declarations are given; tune: the debug settings; onSave(null) resets to the defaults
 * @returns {{refresh: () => void, sheet: ReturnType<typeof attachSheet>|null}}
 */
export function bindSetupSheet(doc, o) {
  const $ = (/** @type {string} */ id) => doc.getElementById(id);
  const decl = $("hsDecl");
  // the page's own declaration controls (their words and handlers), moved here
  if (decl) for (const n of o.declNodes) if (n) decl.appendChild(n);
  const back = $("hsBack");
  const find = $("hsFind");
  const row = $("hsA4Row");
  const done = $("hsDone");
  if (back) back.onclick = () => o.onBack();
  if (find) find.onclick = () => o.onFind();
  if (row) row.onclick = () => o.onAdjust();
  const flip = $("hsFlip");
  if (flip)
    flip.onclick = () => {
      if (o.onFlip) o.onFlip();
    };
  const gr = $("hsGrRow");
  if (gr)
    gr.onclick = () => {
      if (o.onGround) o.onGround();
    };
  const gear = $("hsGear");
  const dbg = $("hsDbg");
  const tn = o.tune;
  if (gear && !tn) gear.hidden = true;
  if (gear && dbg && tn) {
    const close = () => {
      dbg.hidden = true;
    };
    gear.onclick = () => {
      dbg.innerHTML = tuningSheetHtml(o.lang, tn.fields, tn.values(), tn.defaults);
      dbg.hidden = false;
      const q = (/** @type {string} */ id) => doc.getElementById(id);
      const c = q("hsDbgClose");
      const r = q("hsDbgReset");
      const sv = q("hsDbgSave");
      if (c) c.onclick = close;
      if (r)
        r.onclick = () => {
          tn.onSave(null);
          close();
        };
      if (sv) {
        sv.onclick = () => {
          /** @type {Record<string, number|boolean>} */ const v = {};
          dbg.querySelectorAll("[data-tk]").forEach(el => {
            const i = /** @type {HTMLInputElement} */ (el);
            const k = i.dataset.tk || "";
            if (i.type === "checkbox") v[k] = i.checked;
            else {
              const n = parseFloat(i.value);
              if (Number.isFinite(n)) v[k] = i.dataset.pct === "1" ? n / 100 : n;
            }
          });
          tn.onSave(v);
          close();
        };
      }
    };
  }
  if (done)
    done.onclick = () => {
      if (!(/** @type {HTMLButtonElement} */ (done).disabled)) o.onDone();
    };
  let last = "";
  const refresh = () => {
    const s = o.state();
    const w = o.words(s, o.lang);
    const key = JSON.stringify([s, w.pill]);
    if (key === last) return; // called every frame: the page is touched only when something changed
    last = key;
    const good = w.good ?? (s.a4 === "found" && !s.problem);
    const words = [w.problem, s.note, w.need]
      .filter(Boolean)
      .flatMap(x => String(x).split("\n"))
      .filter(Boolean);
    const pill = $("hsPill");
    if (pill) {
      pill.innerHTML =
        (good ? TICK : w.good === false ? "" : `<span class="hs-spin" aria-hidden="true"></span>`) +
        `<span>${esc(w.pill)}${s.tilt ? `<small class="hs-tilt">${esc(s.tilt)}</small>` : ""}</span>`;
      pill.classList.toggle("ok", good);
    }
    const a4t = $("hsA4Txt");
    if (a4t) a4t.textContent = w.a4;
    const grt = $("hsGrTxt");
    if (grt) grt.textContent = w.ground;
    const a4o = $("hsA4Ok");
    if (a4o) a4o.classList.toggle("on", s.a4 === "found" && s.problem !== "sheet");
    const gro = $("hsGrOk");
    if (gro) {
      gro.classList.toggle("on", s.ground !== "none");
      gro.classList.toggle("hs-off", s.ground === "none");
    } // no empty circle: it looked like something still to do (owner, 24 Dec 2026)
    for (const id of o.rows || []) {
      const txt = $(`${id}Txt`);
      const ok = $(`${id}Ok`);
      const set = !!(s.rows && s.rows[id]);
      if (txt) txt.textContent = (w.rows && w.rows[id]) || "";
      if (ok) {
        ok.classList.toggle("on", set);
        ok.classList.toggle("hs-off", !set);
      }
    }
    if (decl) decl.hidden = !s.declNeeded;
    const note = $("hsNote");
    if (note) {
      note.innerHTML = words
        .map(x => `<span class="hs-w"><i aria-hidden="true">!</i><span>${esc(x)}</span></span>`)
        .join("");
      note.hidden = !words.length;
    }
    const left = $("hsLeft");
    if (left)
      left.textContent = words.length
        ? L(o.lang, `${words.length} to do`, `${words.length} काम बाकी`)
        : L(o.lang, "Camera set-up", "कैमरा सेट-अप");
    if (done) /** @type {HTMLButtonElement} */ (done).disabled = !w.done;
  };
  refresh();
  // The sheet collapses to a strip above Done that says how much is left to do (owner, 25 Dec 2026), so the camera
  // has the screen (owner request 23 Dec 2026); it opens by itself while the declarations are needed.
  const sheetEl = $("hsSheet");
  const sh = sheetEl
    ? attachSheet({
        sheet: /** @type {HTMLElement} */ (sheetEl),
        scroller: /** @type {HTMLElement} */ (sheetEl),
        handle: $("hsGrab"),
        closed: () => Math.max(0, sheetEl.offsetHeight - STRIP_PX),
        onMove: (off, max) => {
          const shut = max > 0 && max - off < 4;
          if (shut !== sheetEl.classList.contains("shut")) sheetEl.classList.toggle("shut", shut);
        },
        start: o.open || o.state().declNeeded ? "open" : "closed",
      })
    : null;
  return { refresh, sheet: sh };
}
