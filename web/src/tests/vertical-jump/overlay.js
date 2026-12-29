// What the vertical jump screen says at each step, and the report after an attempt. Text and markup only: no
// measuring here (src/tests/vertical-jump/guide.js, jumpChecklist.js).
import { ICON } from "../../ui/parts/kit.js";

/** @typedef {"en"|"hi"} Lang */

const PHASE = {
  scale: {
    en: ["Step 1 · Set the scale", "Tap the two ends of the A4 sheet on the wall, then press Start"],
    hi: ["चरण 1 · स्केल तय करें", "दीवार पर लगी A4 शीट के दोनों सिरों पर टैप करें, फिर शुरू दबाएँ"],
  },
  side: {
    en: ["Stand straight, side-on", "Arms down, one shoulder to the phone, head to feet in the picture"],
    hi: ["बगल से सीधे खड़े हों", "हाथ नीचे, एक कंधा फ़ोन की ओर, सिर से पैर तक तस्वीर में"],
  },
  arm: {
    en: ["Raise one arm", "Straight up, heels flat, on the same spot"],
    hi: ["एक हाथ उठाएँ", "सीधा ऊपर, एड़ियाँ ज़मीन पर, उसी जगह"],
  },
  hold: {
    en: ["Keep your hand up and stay still", "Line 1: your standing reach"],
    hi: ["हाथ ऊपर रखें और स्थिर रहें", "रेखा 1: खड़े होकर पहुँच"],
  },
  jump: {
    en: ["Now jump with your hand up", "Line 2: straight up from the spot, hand up until you land"],
    hi: ["अब हाथ ऊपर रखकर कूदें", "रेखा 2: उसी जगह से सीधा ऊपर, उतरने तक हाथ ऊपर"],
  },
  landed: { en: ["Landed", "Stay still for a moment"], hi: ["उतर गए", "एक पल स्थिर रहें"] },
  done: { en: ["Done", "Checking the attempt…"], hi: ["हो गया", "प्रयास जाँचा जा रहा है…"] },
};

const WHY = {
  nobody: { en: "Step into the picture, head to feet", hi: "फ़्रेम में आएँ, सिर से पैर तक" },
  side: { en: "Turn side-on: one shoulder towards the camera", hi: "बगल से मुड़ें: एक कंधा कैमरे की ओर" },
  arm: { en: "Hand down. Raise it fully: the timer starts again", hi: "हाथ नीचे है। पूरा ऊपर उठाएँ: टाइमर फिर शुरू होगा" },
  heels: {
    en: "Heels moved. Put both flat on the floor: the timer starts again",
    hi: "एड़ियाँ उठीं। दोनों ज़मीन पर रखें: टाइमर फिर शुरू होगा",
  },
  still: { en: "Hand moved. Keep it still: the timer starts again", hi: "हाथ हिला। स्थिर रखें: टाइमर फिर शुरू होगा" },
  late: { en: "Too late. Raise the arm again", hi: "देर हो गई। हाथ फिर उठाएँ" },
  whole: { en: "Head and feet must both be in the picture", hi: "सिर और पैर दोनों तस्वीर में दिखें" },
  down: { en: "Arms down first", hi: "पहले हाथ नीचे रखें" },
  room: { en: "Little room above. Move the phone back if you can", hi: "ऊपर जगह कम है। हो सके तो फ़ोन पीछे करें" },
  scale: { en: "Set the scale first", hi: "पहले स्केल तय करें" },
};

/** The phases in the order the athlete goes through them, for the row of dots on screen. */
export const PHASE_ORDER = /** @type {const} */ (["side", "arm", "hold", "jump", "landed"]);

/** The step number shown (of 4): get ready, arm up, hold still, jump. */
export const STEP_NO = /** @type {Record<string, number>} */ ({
  side: 1,
  arm: 2,
  hold: 3,
  jump: 4,
  landed: 4,
  done: 4,
});

/**
 * @param {string} phase @param {string|null} why @param {number|null} holdLeftMs @param {Lang} lang @param
 *   {number|null} [jumpLeftMs] @param {string|null} [hint]
 * @returns {{title: string, sub: string, timer: string|null, tone: "go"|"wait"|"fix", step: string, hint:
 *   string}}
 */
export function overlayText(phase, why, holdLeftMs, lang, jumpLeftMs = null, hint = null) {
  const p = /** @type {any} */ (PHASE)[phase] || PHASE.side;
  const w = why ? /** @type {any} */ (WHY)[why] : null;
  const timer =
    phase === "hold" && holdLeftMs !== null
      ? String(Math.max(1, Math.ceil(holdLeftMs / 1000)))
      : phase === "jump" && jumpLeftMs !== null
        ? String(Math.ceil(jumpLeftMs / 1000))
        : null;
  const n = /** @type {any} */ (STEP_NO)[phase];
  const h = hint ? /** @type {any} */ (WHY)[hint] : null;
  return {
    title: p[lang][0],
    sub: w ? w[lang] : p[lang][1],
    timer,
    tone: phase === "jump" ? "go" : w ? "fix" : "wait",
    step: n ? (lang === "hi" ? `चरण ${n} / 4` : `Step ${n} of 4`) : "",
    hint: h ? h[lang] : "",
  };
}

const esc = (/** @type {string} */ s) =>
  String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] || c);

/**
 * What was checked in an attempt, for the result sheet: a folded list, open when something was not met. A
 * failed rule says what to do.
 * @param {Array<import("./checklist.js").Rule>} rules
 * @param {{codes: string[], notes?: string[]}} result codes: the scoring's own reason codes (VJ_...); notes:
 *   why this attempt is not green, in words
 * @param {Lang} lang
 */
export function checksHtml(rules, result, lang) {
  const hi = lang === "hi";
  const failed = rules.filter(r => r.ok === false);
  const rows = rules
    .map(r => {
      const mark = r.ok === true ? "✓" : r.ok === false ? "✗" : "–";
      const cls = r.ok === true ? "ok" : r.ok === false ? "bad" : "na";
      return `<li class="jgr ${cls}"><span class="jgm">${mark}</span><span class="jgt">${esc(hi ? r.hi : r.en)}<br><span class="jgv">${esc(r.value)}${r.ok === false ? ` · ${hi ? "चाहिए" : "needed"}: ${esc(r.need)}` : ""}</span>${r.ok === false ? `<br><span class="jgh">${esc(hi ? r.hintHi : r.hint)}</span>` : ""}</span></li>`;
    })
    .join("");
  const sum = failed.length
    ? hi
      ? `${failed.length} पूरे नहीं हुए`
      : `${failed.length} not met`
    : hi
      ? "सब पूरे"
      : "all met";
  const notes =
    result.notes && result.notes.length
      ? `<ul class="ks-why">${result.notes.map(n => `<li>${esc(n)}</li>`).join("")}</ul>`
      : "";
  const codes = result.codes.length
    ? `<div class="jgc">${hi ? "सिस्टम कोड" : "System code"}: ${result.codes.map(esc).join(", ")}</div>`
    : "";
  return `<details class="ks-checks" id="savedChecks"${failed.length ? " open" : ""}><summary><span>${hi ? "कूद की जाँच" : "Checks of the jump"} · ${sum}</span><span class="hp2-chev">${ICON.chevDown}</span></summary>${notes}<ul>${rows}</ul>${codes}</details>`;
}
