// Asked when a new assessment is started for someone who already has results today: go on with today's, or really start again. Built from src/ui/kit.js.
import { kBtn, esc } from "./kit.js";

/** @param {{lang: string, names: string[]}} d @returns {string} */
export function sessionAskHtml({ lang, names }) {
  const L = (/** @type {string} */ en, /** @type {string} */ hi) => (lang === "hi" ? hi : en), who = names.length <= 2 ? names.map(esc).join(L(" and ", " और ")) : `${names.length} ${L("students", "विद्यार्थी")}`, one = names.length === 1;
  return `<div class="k-over"><div class="ks-scrim" data-act="back"></div><section class="k-sheet k-ask" role="dialog" aria-modal="true" aria-labelledby="askH">
 <h2 id="askH">${L("Already assessed today", "आज मूल्यांकन हो चुका है")}</h2>
 <p>${L(`${who} ${one ? "has" : "have"} results from today. A new assessment starts every test again; today's results are kept but no longer count.`, `${who} के आज के नतीजे मौजूद हैं। नए मूल्यांकन में हर टेस्ट फिर से शुरू होगा; आज के नतीजे रखे जाएँगे, पर गिने नहीं जाएँगे।`)}</p>
 ${kBtn(L("Continue today's assessment", "आज का मूल्यांकन जारी रखें"), "main", { "data-act": "continuesession" })}
 ${kBtn(L("Start a new one", "नया शुरू करें"), "plain", { "data-act": "freshsession" })}
 ${kBtn(`<b>${L("Cancel", "रद्द करें")}</b>`, "link", { "data-act": "back" })}
</section></div>`;
}
