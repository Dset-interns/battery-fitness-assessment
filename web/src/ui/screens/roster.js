// @ts-nocheck
// The report of a group.
import { ageGrp, athSummary, sess, sessDate } from "../../app/roster.js";
import { ATH } from "../../app/view.js";
import { t } from "../../shared/i18n.js";
import { TESTS, tname } from "../../tests/batteryTests.js";
import { barH, esc, shape } from "../parts/html.js";
import { ICON } from "../parts/kit.js";
import { bandOf, fmtDate } from "../parts/values.js";
import { BW } from "../texts.js";

export function rosterScreen() {
  const s = sess();
  let rec = 0;
  let ai = 0;
  ATH.forEach(a => {
    const m = athSummary(a);
    rec += m.rec;
    ai += m.ai;
  });
  const bw = BW();
  return `<div class="scr pg sn">${barH(t("Roster summary", "सूची सारांश"), `${fmtDate(sessDate())} · ${ATH.length} ${t("athletes", "एथलीट")}`)}
<main class="main" style="gap:16px">
 <div class="stats"><div class="k-card stat"><b>${rec}<small>/${ATH.length * 10}</small></b><span>${t("Tests recorded", "दर्ज टेस्ट")}</span></div><div class="k-card stat"><b>${ai}</b><span>${t("Measured by AI", "AI द्वारा मापे")}</span></div><div class="k-card stat"><b>${s.rj}</b><span>${bw.R}</span></div></div>
 <div class="k-card rt-wrap"><table class="rtb"><thead><tr><th class="stk" style="padding-left:14px;font-family:var(--font);text-align:left">${t("Athlete", "एथलीट")}</th>${TESTS.map(te => `<th scope="col" title="${esc(te.en)}">${te.n}</th>`).join("")}<th style="padding:0 14px">${t("Rec.", "दर्ज")}</th></tr></thead>
 <tbody>${ATH.map(
   a =>
     `<tr><td class="stk"><button data-act="go" data-s="report" data-a="${a.id}">${esc(a.name)}<small>${a.age} · ${ageGrp(a)}</small></button></td>${TESTS.map(
       te => {
         const b = bandOf(a, te.id);
         return `<td class="c"><button data-act="go" data-s="report" data-a="${a.id}" aria-label="${esc(a.name)}, ${tname(a, te)}: ${bw[b]}">${shape(b, 18)}</button></td>`;
       },
     ).join("")}<td class="n">${athSummary(a).rec}/10</td></tr>`,
 ).join("")}</tbody></table></div>
 <div class="legend" style="padding:0 4px"><span>${shape("G", 12)}${bw.G}</span><span>${shape("A", 12)}${bw.A}</span><span>${shape("R", 12)}${bw.R}</span><span>${shape("P", 12)}${bw.P}</span><span>${shape("N", 12)}${bw.N}</span></div>
 <div class="k-card" style="padding:14px 16px"><div class="small" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px 12px;color:var(--k-ink)">${TESTS.map(te => `<span><b class="num" style="color:var(--k-grey);margin-right:4px">${te.n}</b>${esc(te.en)}</span>`).join("")}</div></div>
 <div class="k-card stack" style="gap:8px;padding:14px 16px"><span class="eyebrow">${t("Pilot files (CSV)", "पायलट फ़ाइलें (CSV)")}</span>
  <div class="row" style="gap:8px;flex-wrap:wrap"><button class="k-btn k-plain" data-act="csvresults">${ICON.dl}${t("Results (CSV)", "परिणाम (CSV)")}</button><button class="k-btn k-plain" data-act="csvreference">${ICON.dl}${t("Reference sheet (CSV)", "संदर्भ शीट (CSV)")}</button></div></div>
</main>
<div class="k-bar k-fix k-duo"><button class="k-btn k-main" data-act="print" data-k="roster">${ICON.print}${t("Export roster PDF", "सूची PDF निर्यात")}</button></div></div>`;
}
