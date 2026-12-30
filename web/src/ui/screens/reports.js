// @ts-nocheck
// The list of reports.
import { athSummary } from "../../app/roster.js";
import { state } from "../../app/state.js";
import { ATH } from "../../app/view.js";
import { t } from "../../shared/i18n.js";
import { syncRowH } from "../../sync/syncCard.js";
import { TESTS } from "../../tests/batteryTests.js";
import { barH, esc } from "../parts/html.js";
import { ICON } from "../parts/kit.js";
import { navHtml } from "./homePage.js";

export function reportsScreen() {
  const rows = ATH.map(a => ({ a, sm: athSummary(a) }));
  const ready = rows.filter(x => x.sm.rec);
  const full = rows.filter(x => x.sm.rec === TESTS.length).length;
  // the same words as in the list of an open assessment (sessionPage.js)
  const say = sm => {
    const left = TESTS.length - sm.rec;
    return left ? t(`${left} left`, `${left} बाकी`) : `${ICON.tick}${t("Done", "हो गया")}`;
  };
  const list = rows.length
    ? `<section class="k-card k-lines">${rows.map(({ a, sm }, i) => `<button class="k-row" data-act="go" data-s="report" data-a="${a.id}"><span class="k-ico">${i + 1}</span><span class="k-tx">${esc(a.name)}</span><span class="sn-v">${say(sm)}</span>${ICON.chevRight}</button>`).join("")}</section>`
    : `<section class="k-card"><p class="k-sub">${t("No athletes on this phone yet.", "इस फ़ोन पर अभी कोई एथलीट नहीं।")}</p></section>`;
  return `<div class="scr pg sn lit">${barH(t("Reports", "रिपोर्ट"))}
<main class="main">
 <div class="lit-top"><div class="sn-h"><h2>${full} ${t("of", "/")} ${ATH.length} ${t("complete", "पूरे")}</h2><button class="sn-b" data-act="modal" data-v="shareall" ${ready.length ? "" : "disabled"}>${t("Save PDF", "PDF सहेजें")}</button></div></div>
 <div class="lit-sheet">${list}
 <section class="k-card k-lines"><button class="k-row" data-act="go" data-s="roster"><span class="k-ico">${ICON.list}</span><span class="k-tx">${t("Summary of the session", "सत्र का सारांश")}</span>${ICON.chevRight}</button>${syncRowH()}</section></div>
</main>${navHtml(state.lang, "reports")}</div>`;
}
