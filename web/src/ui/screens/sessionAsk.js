// Asked when a new assessment is started for someone who already has results today: go on with today's, or really
// start again. Built from src/ui/parts/kit.js.
import { kBtn } from "../parts/kit.js";

/** @param {{lang: string}} d @returns {string} */
export function sessionAskHtml({ lang }) {
  const L = (/** @type {string} */ en, /** @type {string} */ hi) => (lang === "hi" ? hi : en);
  return `<div class="k-over"><div class="ks-scrim" data-act="back"></div><section class="k-sheet k-ask" role="dialog" aria-modal="true" aria-labelledby="askH">
 <h2 id="askH">${L("Continue today's assessment?", "आज का मूल्यांकन जारी रखें?")}</h2>
 ${kBtn(L("Continue", "जारी रखें"), "main", { "data-act": "continuesession" })}
 ${kBtn(L("Start new", "नया शुरू करें"), "plain", { "data-act": "freshsession" })}
 ${kBtn(`<b>${L("Cancel", "रद्द करें")}</b>`, "link", { "data-act": "back" })}
</section></div>`;
}
