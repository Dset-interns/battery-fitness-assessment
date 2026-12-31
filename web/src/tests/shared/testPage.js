// The test page every test shares (owner decision 23 Dec 2026, first built for Height): a drawing at the top, a
// panel that slides, steps that each open with their own arrow, the readings, and Start fixed at the bottom; and
// the page to type a result by hand. Pure: data in, HTML out. A test supplies its drawing and words; buttons use
// the page's own data-act hooks (back, manualfromcell, savemanual) and the id btnOpenCamera, so the page's click
// handling is the same for every test.

/** @typedef {"en"|"hi"} Lang */
/**
 * One earlier reading, as the list shows it.
 * @typedef {AttemptRow} Earlier
 */
/** @typedef {{title: string, detail: string, tips: boolean}} Step  the tips row has one tip per line in detail */
import { attachSheet } from "../../ui/parts/bottomSheet.js";
import { ICON, esc as escHtml, kBack, kBtn, kGrab } from "../../ui/parts/kit.js";
import { outdoorNoteHtml } from "./outdoors.js";

/** @param {Lang|string} lang @param {string} en @param {string} hi */
export const L = (lang, en, hi) => (lang === "hi" ? hi : en);

const CHEV = `<span class="hp2-chev">${ICON.chevDown}</span>`;

/**
 * One recorded attempt in the list. entry: its place in the history, by which the page opens its result; no:
 * the number it is called by.
 * @typedef {{entry: number, no: number, value: string|null, band: "G"|"A", kind:
 *   "counted"|"not_saved"|"set_aside"|"not_counted"|"replaced"|"earlier", when: string}} AttemptRow
 */
/** So many attempts are shown at once; the older ones open with one tap. Layout only. */
export const ATTEMPTS_SHOWN = 3;

/**
 * The attempts, newest first: the value, measured or an estimate, and when. A tap opens the result page of that
 * attempt, where the reasons and Retake are.
 * @param {string} lang @param {AttemptRow[]} rows @returns {string}
 */
export function attemptListHtml(lang, rows) {
  if (!rows.length) return "";
  const word = {
    counted: "",
    not_saved: "",
    replaced: L(lang, "Replaced", "बदली गई"),
    set_aside: L(lang, "Set aside", "अलग रखी गई"),
    not_counted: L(lang, "Not counted", "गिनी नहीं गई"),
    earlier: L(lang, "Earlier assessment", "पहले का मूल्यांकन"),
  };
  const kind = (/** @type {AttemptRow} */ r) =>
    !r.value
      ? ["sn-no", L(lang, "Not saved", "सहेजी नहीं गई")]
      : r.band === "G"
        ? ["sn-ok", L(lang, "Measured", "मापा गया")]
        : ["sn-est", L(lang, "Estimate", "अनुमान")];
  const row = (/** @type {AttemptRow} */ r) =>
    `<button type="button" class="k-row ${kind(r)[0]}" data-act="attempt" data-n="${r.entry}"><span class="k-ico">${r.kind === "earlier" ? "–" : r.no}</span><span class="k-tx"><b>${r.value ? escHtml(r.value) : L(lang, "No result", "कोई नतीजा नहीं")}</b><small>${[word[r.kind], escHtml(r.when)].filter(Boolean).join(" · ")}</small></span><span class="sn-v">${kind(r)[1]}</span>${ICON.chevRight}</button>`;
  const all = [...rows].sort((a, b) => b.entry - a.entry);
  const old = all.slice(ATTEMPTS_SHOWN);
  return `<div class="k-card k-lines" id="attemptsList">${all.slice(0, ATTEMPTS_SHOWN).map(row).join("")}${old.length ? `<details id="attemptsOther"><summary class="k-row"><span class="k-tx"><b>${L(lang, "Older", "पुराने")} (${old.length})</b></span>${ICON.chevDown}</summary>${old.map(row).join("")}</details>` : ""}</div>`;
}

/** @typedef {{value: string, no: number, entry: number, band: "G"|"A", when: string, lines?: string|null}} Latest */
/**
 * The readings of a test where the latest one counts (Height, Weight).
 * @param {{lang: Lang|string, latest: Latest|null, earlier: Earlier[]}} d
 * @returns {string}
 */
export const readingsHtml = d =>
  attemptListHtml(d.lang, [
    ...(d.latest ? [{ ...d.latest, kind: /** @type {const} */ ("counted") }] : []),
    ...d.earlier,
  ]);

/**
 * For a test with a fixed number of attempts: one box for each, the best one marked; under them the list of
 * what was recorded.
 * @param {{lang: Lang|string, permitted: number, used: number, canRecord: boolean, slots: Array<{value:
 *   string|null, best: boolean}>, rows: AttemptRow[], awaiting: number|null}} d slots: the attempts used, in
 *   order (value null: not saved)
 * @returns {string}
 */
export function attemptsHtml(d) {
  const { lang } = d;
  const box = Array.from({ length: d.permitted }, (_, i) => {
    const s = d.slots[i];
    return `<li class="${s && s.best ? "best" : ""}"><b>${s ? (s.value ? escHtml(s.value) : L(lang, "Not saved", "सहेजी नहीं")) : "–"}</b><small>${s && s.best ? L(lang, "Best", "सर्वश्रेष्ठ") : `${L(lang, "Attempt", "प्रयास")} ${i + 1}`}</small></li>`;
  }).join("");
  const note = !d.canRecord
    ? `<p class="hp2-foot" id="attemptsFull">${L(lang, d.permitted === 1 ? "The attempt is used. If it was not fair to the student, tap that attempt, then Retake." : `All ${d.permitted} attempts are used. If one was not fair to the student, tap that attempt, then Retake.`, d.permitted === 1 ? "प्रयास हो चुका है। यदि वह विद्यार्थी के लिए निष्पक्ष नहीं था, तो उस प्रयास पर टैप करें, फिर दोबारा लें।" : `सभी ${d.permitted} प्रयास हो चुके हैं। यदि कोई विद्यार्थी के लिए निष्पक्ष नहीं था, तो उस प्रयास पर टैप करें, फिर दोबारा लें।`)}</p>`
    : d.awaiting !== null
      ? `<p class="hp2-foot" id="attemptsAwaiting">${L(lang, `Attempt ${d.awaiting} was set aside. Record a new one to replace it.`, `प्रयास ${d.awaiting} अलग रखा गया। उसकी जगह नया रिकॉर्ड करें।`)}</p>`
      : "";
  return `<ol class="hp2-tries" style="--n:${d.permitted}">${box}</ol>${note}${attemptListHtml(lang, d.rows)}`;
}

/**
 * The latest reading that counts and the others, from a test's attempts (src/scoring/attempts.js attemptsView).
 * @template {{status: string, no: number, attempt: any}} E
 * @param {E[]} entries @param {number} before  how many belong to an earlier assessment (they are not numbered)
 * @param {{value: (v: number) => string, when: (ms: number) => string}} words
 * @returns {{last: E|null, earlier: Earlier[]}}
 */
export function readingsOf(entries, before, words) {
  const good = entries.filter(e => e.status === "counted" && e.attempt.valid && e.attempt.value !== null);
  const last = good[good.length - 1] || null;
  return {
    last,
    earlier: entries
      .filter(e => e !== last)
      .map(e => ({
        entry: e.no,
        no: e.no - before,
        band: e.attempt.confidence === "GREEN" ? /** @type {const} */ ("G") : /** @type {const} */ ("A"),
        kind:
          e.status === "earlier"
            ? "earlier"
            : e.status === "superseded"
              ? "replaced"
              : e.status === "retaken"
                ? "set_aside"
                : "not_saved",
        value: e.attempt.valid && e.attempt.value !== null ? words.value(e.attempt.value) : null,
        when: words.when(e.attempt.atMs),
      })),
  };
}

/** The steps, each opens with its arrow. @param {Step[]} list @returns {string} */
const stepsHtml = list =>
  `<ol class="hp2-steps">${list
    .map(
      st =>
        `<li class="hp2-step${st.tips ? " tips" : ""}"><details><summary><span class="hp2-dot" aria-hidden="true"></span><span class="hp2-t">${escHtml(st.title)}</span>${CHEV}</summary>${
          st.tips
            ? `<ul class="hp2-tips">${st.detail
                .split("\n")
                .map(x => `<li>${escHtml(x)}</li>`)
                .join("")}</ul>`
            : `<p class="hp2-d">${escHtml(st.detail)}</p>`
        }</details></li>`,
    )
    .join("")}</ol>`;

/**
 * The test page: the drawing, a panel that slides down to show the whole drawing, the steps (each opens with
 * its arrow), the latest reading (it opens the earlier ones), and Start fixed at the bottom.
 * @param {{key?: string, lang: Lang|string, title: string, who: string, hero: string, steps: Step[], latest:
 *   Latest|null, earlier: Earlier[], canRecord: boolean, manual: string|null, extra?: string, start?: string}} d
 *   key: the test, for its warning to go outside (outdoors.js); extra: more under the steps, such as the attempts
 *   (safe HTML); start: the words of the button, when not just Start hero: the drawing (SVG, class hp2-svg,
 *   already safe HTML); manual: the words of the "enter by hand" link, null when this test has none
 * @returns {string}
 */
export function testPageHtml(d) {
  const { lang } = d;
  const latest = readingsHtml(d);
  return `<div class="scr hp2">
 <div class="hp2-hero" id="hp2Hero">${d.hero}</div>
 <div class="hp2-topl">${kBack(L(lang, "Back", "वापस"), { "data-act": "back" })}</div>
 <section class="k-sheet hp2-panel" id="hp2Panel">
  ${kGrab(L(lang, "Show the drawing", "चित्र दिखाएँ"), { id: "hp2Grab" })}
  <div class="hp2-body">
   <h1 class="k-h1">${escHtml(d.title)}</h1><p class="k-sub hp2-who">${escHtml(d.who)}</p>
   ${outdoorNoteHtml(d.key || "", lang)}${stepsHtml(d.steps)}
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

/**
 * How far the panel slides down to show the whole drawing (px), and where the panel's top is when it is up (px
 * from the top of the screen).
 */
export const PANEL_DROP = 330;
export const PANEL_TOP = 236;

/**
 * Makes the panel a bottom sheet (src/ui/parts/bottomSheet.js): drag it anywhere or flick it; the steps scroll first,
 * and pulling down at their top closes the panel; the drawing grows into the space. Page wiring only.
 * @param {Document} doc
 * @returns {{set: (open: boolean) => void, isOpen: () => boolean, offset: () => number}|null}
 */
export function bindTestPage(doc) {
  const grab = doc.getElementById("hp2Grab");
  const panel = doc.getElementById("hp2Panel");
  const hero = doc.getElementById("hp2Hero");
  if (!grab || !panel || !hero) return null;
  const hi = doc.documentElement.lang === "hi";
  return attachSheet({
    sheet: panel,
    scroller: /** @type {HTMLElement|null} */ (panel.querySelector(".hp2-body")),
    handle: grab,
    closed: () => PANEL_DROP,
    onMove: (off, closed, anim) => {
      hero.style.transition = anim ? "height var(--ms-page) cubic-bezier(.2,.8,.2,1)" : "none";
      hero.style.height = `${PANEL_TOP + off}px`; // the drawing fills the space above the panel, whole
      // for a drawing that moves with the panel (the vertical jump's)
      hero.style.setProperty("--open", String(closed ? off / closed : 0));
      hero.style.setProperty("--slide", anim ? "var(--ms-page)" : "0ms");
      grab.setAttribute(
        "aria-label",
        off > closed / 2 ? (hi ? "चरण दिखाएँ" : "Show the steps") : hi ? "चित्र दिखाएँ" : "Show the drawing",
      );
    },
  });
}

/**
 * The page to type a result measured by hand. Buttons use the page's own hooks (data-f2=val for the field,
 * savemanual, back). With a drawing it is a test of its own (Weight) and looks like the test page: the panel that
 * slides and the steps; without one it is only the field and a few hints.
 * @param {{lang: Lang|string, title: string, who: string, field: string, aria: string, unit: string,
 *   placeholder: string, val: string, hints?: string[], steps?: Step[], hero?: string, extra?: string}} d hero: the
 *   drawing (safe HTML); extra: more under the hints or the steps (safe HTML)
 * @returns {string}
 */
export function typedPageHtml(d) {
  const { lang } = d;
  const title = `<h1 class="k-h1">${escHtml(d.title)}</h1><p class="k-sub hp2-who">${escHtml(d.who)}</p>`;
  const field = `<label class="hpm-field"><span class="hpm-k">${escHtml(d.field)}</span><span class="hpm-in"><input data-f2="val" value="${escHtml(d.val)}" inputmode="decimal" aria-label="${escHtml(d.aria)}" placeholder="${escHtml(d.placeholder)}"><span class="hpm-u">${escHtml(d.unit)}</span></span></label>`;
  const back = `<div class="hp2-topl">${kBack(L(lang, "Back", "वापस"), { "data-act": "back" })}</div>`;
  const save = kBtn(L(lang, "Save", "सहेजें"), "main", { "data-act": "savemanual" });
  if (d.hero)
    return `<div class="scr hp2 hpm hpm-d">
 <div class="hp2-hero" id="hp2Hero">${d.hero}</div>
 ${back}
 <section class="k-sheet hp2-panel" id="hp2Panel">
  ${kGrab(L(lang, "Show the drawing", "चित्र दिखाएँ"), { id: "hp2Grab" })}
  <div class="hp2-body">
   ${title}${field}${stepsHtml(d.steps || [])}${d.extra || ""}
  </div>
 </section>
 <div class="k-bar hp2-bar">${save}</div>
</div>`;
  return `<div class="scr hp2 hpm">
 ${back}
 <section class="hpm-body">
  ${title}
  ${field}
  <ul class="hpm-hints">${(d.hints || []).map(x => `<li>${escHtml(x)}</li>`).join("")}</ul>${d.extra || ""}
 </section>
 <div class="k-bar hp2-bar">${save}${kBtn(`<b>${L(lang, "Cancel", "रद्द करें")}</b>`, "link", { "data-act": "back" })}</div>
</div>`;
}
