// What the vertical jump screen says at each step, and the report after an attempt. Text and markup only: no measuring here (src/core/jumpGuide.js, jumpChecklist.js).
/** @typedef {"en"|"hi"} Lang */

const PHASE = {
  scale:  { en: ["Step 1 · Set the scale", "Tap the two ends of the A4 sheet on the wall, then press Start"], hi: ["चरण 1 · स्केल तय करें", "दीवार पर लगी A4 शीट के दोनों सिरों पर टैप करें, फिर शुरू दबाएँ"] },
  side:   { en: ["Get ready", "Stand beside the wall with your whole body in the picture"], hi: ["तैयार हों", "दीवार के पास खड़े हों, पूरा शरीर फ़्रेम में"] },
  arm:    { en: ["Raise your hand", "Put your jumping hand straight up, as high as you can, heels flat"], hi: ["हाथ ऊपर उठाएँ", "कूदने वाला हाथ सीधा ऊपर, जितना ऊँचा हो सके, एड़ियाँ ज़मीन पर"] },
  hold:   { en: ["Keep your hand up and stay still", "Point 1: your standing reach. Do not move your hand or feet until the timer ends"], hi: ["हाथ ऊपर रखें और स्थिर रहें", "बिंदु 1: खड़े होकर पहुँच। टाइमर खत्म होने तक हाथ या पैर न हिलाएँ"] },
  jump:   { en: ["Now jump", "Point 2: jump straight up from the spot and reach as high as you can with the same hand"], hi: ["अब कूदें", "बिंदु 2: उसी जगह से सीधा ऊपर कूदें और उसी हाथ से जितना ऊँचा हो सके पहुँचें"] },
  landed: { en: ["Landed", "Stay still for a moment"], hi: ["उतर गए", "एक पल स्थिर रहें"] },
  done:   { en: ["Done", "Checking the attempt…"], hi: ["हो गया", "प्रयास जाँचा जा रहा है…"] },
};
const WHY = {
  nobody: { en: "Step into the picture, head to feet", hi: "फ़्रेम में आएँ, सिर से पैर तक" },
  side:   { en: "Turn a little more side-on to the wall", hi: "दीवार की ओर थोड़ा और बगल से मुड़ें" },
  arm:    { en: "Raise the arm fully above the head", hi: "हाथ को सिर के ऊपर पूरा उठाएँ" },
  heels:  { en: "Heels moved. Put both flat on the floor: the timer starts again", hi: "एड़ियाँ उठीं। दोनों ज़मीन पर रखें: टाइमर फिर शुरू होगा" },
  still:  { en: "Hand moved. Keep it still: the timer starts again", hi: "हाथ हिला। स्थिर रखें: टाइमर फिर शुरू होगा" },
  late:   { en: "Too late. Raise the arm again", hi: "देर हो गई। हाथ फिर उठाएँ" },
  scale:  { en: "Set the scale first", hi: "पहले स्केल तय करें" },
};
/** The phases in the order the athlete goes through them, for the row of dots on screen. */
export const PHASE_ORDER = /** @type {const} */ (["side", "arm", "hold", "jump", "landed"]);
/** The step number shown (of 4): get ready, arm up, hold still, jump. */
export const STEP_NO = /** @type {Record<string, number>} */ ({ side: 1, arm: 2, hold: 3, jump: 4, landed: 4, done: 4 });

/**
 * @param {string} phase @param {string|null} why @param {number|null} holdLeftMs @param {Lang} lang @param {number|null} [jumpLeftMs] @param {string|null} [hint]
 * @returns {{title: string, sub: string, timer: string|null, tone: "go"|"wait"|"fix", step: string, hint: string}}
 */
export function overlayText(phase, why, holdLeftMs, lang, jumpLeftMs = null, hint = null) {
  const p = /** @type {any} */ (PHASE)[phase] || PHASE.side;
  const w = why ? /** @type {any} */ (WHY)[why] : null;
  const timer = phase === "hold" && holdLeftMs !== null ? (Math.ceil(holdLeftMs / 100) / 10).toFixed(1)
    : phase === "jump" && jumpLeftMs !== null ? String(Math.ceil(jumpLeftMs / 1000)) : null;
  const n = /** @type {any} */ (STEP_NO)[phase];
  const h = hint ? /** @type {any} */ (WHY)[hint] : null;
  return { title: p[lang][0], sub: w ? w[lang] : p[lang][1], timer, tone: phase === "jump" ? "go" : (w ? "fix" : "wait"), step: n ? (lang === "hi" ? `चरण ${n} / 4` : `Step ${n} of 4`) : "", hint: h ? h[lang] : "" };
}

const esc = (/** @type {string} */ s) => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] || c));

/**
 * The report after an attempt: the result line, then every rule with the number it was judged on. Failed rules say what to do.
 * @param {Array<import("../core/jumpChecklist.js").Rule>} rules
 * @param {{headline: string, codes: string[]}} result  headline: the result in words; codes: the scoring's own reason codes (VJ_...)
 * @param {Lang} lang
 */
export function reportHtml(rules, result, lang) {
  const hi = lang === "hi";
  const failed = rules.filter(r => r.ok === false);
  const rows = rules.map(r => {
    const mark = r.ok === true ? "✓" : r.ok === false ? "✗" : "–";
    const cls = r.ok === true ? "ok" : r.ok === false ? "bad" : "na";
    return `<li class="jgr ${cls}"><span class="jgm">${mark}</span><span class="jgt"><b>${esc(hi ? r.hi : r.en)}</b><br><span class="jgv">${esc(r.value)} · ${hi ? "चाहिए" : "needed"}: ${esc(r.need)}</span>${r.ok === false ? `<br><span class="jgh">${esc(hi ? r.hintHi : r.hint)}</span>` : ""}</span></li>`;
  }).join("");
  const codes = result.codes.length ? `<div class="jgc">${hi ? "सिस्टम कोड" : "System code"}: ${result.codes.map(esc).join(", ")}</div>` : "";
  const sum = failed.length ? (hi ? `${failed.length} नियम पूरे नहीं हुए` : `${failed.length} rule${failed.length > 1 ? "s" : ""} not met`) : (hi ? "सभी जाँचे पूरी हुईं" : "All checks passed");
  return `<div class="jgrp"><h2>${esc(result.headline)}</h2><div class="jgs">${esc(sum)}</div><ul>${rows}</ul>${codes}<button class="btn primary" id="jgClose">${hi ? "ठीक है" : "OK"}</button></div>`;
}
