// @ts-nocheck
// The list of reports.
import { athSummary } from "../../app/roster.js";
import { state } from "../../app/state.js";
import { ATH } from "../../app/view.js";
import { t } from "../../shared/i18n.js";
import { syncCardH } from "../../sync/syncCard.js";
import { TESTS } from "../../tests/batteryTests.js";
import { barH, esc } from "../parts/html.js";
import { ICON } from "../parts/kit.js";
import { navHtml } from "./homePage.js";

export function reportsScreen() {
  const rows = ATH.map(a => ({ a, sm: athSummary(a) }));
  const ready = rows.filter(x => x.sm.rec);
  const full = rows.filter(x => x.sm.rec === TESTS.length).length;
  const say = sm =>
    sm.rec === TESTS.length
      ? t("Complete", "पूरा")
      : sm.rec
        ? `${sm.rec} / ${TESTS.length}`
        : t("Not started", "शुरू नहीं");
  return `<div class="scr pg sn">${barH(t("Reports", "रिपोर्ट"))}
<main class="main">
 <section class="k-blue sn-new"><div class="sn-h" style="margin:0"><div><h2>${full} ${t("of", "/")} ${ATH.length} ${t("complete", "पूरे")}</h2></div><button class="sn-b" data-act="modal" data-v="shareall" ${ready.length ? "" : "disabled"}>${t("Save PDF", "PDF सहेजें")}</button></div></section>
 ${rows.length ? `<section class="k-card k-lines">${rows.map(({ a, sm }, i) => `<button class="k-row" data-act="go" data-s="report" data-a="${a.id}"><span class="k-ico">${i + 1}</span><span class="k-tx">${esc(a.name)}<small>${say(sm)}</small></span>${ICON.chevRight}</button>`).join("")}</section>` : `<section class="k-card"><p class="k-sub">${t("No athletes on this phone yet.", "इस फ़ोन पर अभी कोई एथलीट नहीं।")}</p></section>`}
 <section class="k-card k-lines"><button class="k-row" data-act="go" data-s="roster"><span class="k-ico">${ICON.list}</span><span class="k-tx">${t("Summary of the session", "सत्र का सारांश")}</span>${ICON.chevRight}</button></section>
 ${syncCardH()}
</main>${navHtml(state.lang, "reports")}</div>`;
}
