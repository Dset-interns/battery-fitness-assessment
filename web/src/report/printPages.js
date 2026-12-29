// @ts-nocheck
// The A4 pages of the reports and of the consent form.
import { athSummary, retestList, sess, sessDate } from "../app/roster.js";
import { state } from "../app/state.js";
import { ATH, NB } from "../app/view.js";
import { t } from "../shared/i18n.js";
import { TESTS, UNIT, tname } from "../tests/batteryTests.js";
import { esc, shape } from "../ui/parts/html.js";
import { bandOf, fmtDate, fmtV } from "../ui/parts/values.js";
import { consentItems, relLabel } from "../ui/screens/consent.js";
import { recordBody } from "../ui/screens/report.js";
import { BW } from "../ui/texts.js";

// Inside the Android and iPhone apps the page is shown in a WebView, which cannot print or download by itself; the app
// offers a bridge (NB) for both. In a browser these fall through to the browser's own print and download.
export const printPage = () => {
  if (NB && NB.print) NB.print();
  else window.print();
};

// ---- A4 PDF pages (print-root) -----------------------------------------------
function pdfHead(title) {
  return `<div class="ph"><img class="lg" src="sai-logo.png" alt="SAI"><div class="org"><b>Sports Authority of India</b><span>${t("National Hackathon on AI-Powered Battery Fitness Assessment", "AI-संचालित बैटरी फिटनेस मूल्यांकन पर राष्ट्रीय हैकथॉन")}</span></div><div class="ti"><b>${title}</b><div class="ptri"><i></i><i></i><i></i></div></div></div>`;
}

function pdfFoot(i, n, guardian = true) {
  return `<div class="pf"><div class="sig"><div>${t("Assessor", "मूल्यांकनकर्ता")}: ${esc(state.assessor) || "&nbsp;"}<span>${t("Signature and date", "हस्ताक्षर और तिथि")}</span></div>${guardian ? `<div>${t("Parent / guardian", "अभिभावक")}<span>${t("Signature and date", "हस्ताक्षर और तिथि")}</span></div>` : '<div style="border:0"></div>'}</div><div class="fl"><span>${t("Video was processed on the assessor's phone and is kept there for audit. It leaves the phone only if the assessor chooses to upload it to the SAI or NeGD servers. Share this report only with the athlete, guardian, school and SAI officials.", "वीडियो मूल्यांकनकर्ता के फ़ोन पर प्रोसेस हुआ और ऑडिट के लिए वहीं रखा है। वह फ़ोन से तभी बाहर जाता है जब मूल्यांकनकर्ता उसे SAI या NeGD सर्वर पर अपलोड करना चुने। यह रिपोर्ट केवल एथलीट, अभिभावक, स्कूल और SAI अधिकारियों के साथ साझा करें।")}</span><span class="ds"><img src="dset_logo.png" alt="">DSeT Consulting</span><span style="white-space:nowrap;font-weight:700;color:#111318">${t("Page", "पृष्ठ")} ${i} ${t("of", "/")} ${n}</span></div></div>`;
}

export function pdfAthlete(a, i, n) {
  return `<section class="page">${pdfHead(t("Battery Fitness Report Card", "बैटरी फिटनेस रिपोर्ट कार्ड"))}<div class="pb">${recordBody(a, false)}</div>${pdfFoot(i, n)}</section>`;
}

export function pdfRoster(i = 1, n = 1) {
  const s = sess();
  let rec = 0;
  let ai = 0;
  ATH.forEach(a => {
    const m = athSummary(a);
    rec += m.rec;
    ai += m.ai;
  });
  const bw = BW();
  return `<section class="page">${pdfHead(t("Roster summary", "सूची सारांश"))}<div class="pb">
 <div class="det"><div class="nm"><span>${t("Session", "सत्र")}</span><b>${fmtDate(sessDate())}</b></div><div><span>${t("Athletes", "एथलीट")}</span><b>${ATH.length}</b></div><div><span>${t("Tests recorded", "दर्ज टेस्ट")}</span><b>${rec} / ${ATH.length * 10} · ${ai} ${t("by AI", "AI से")}</b></div></div>
 <div class="sum"><b>${bw.G} ${s.g} · ${bw.A} ${s.am} · ${bw.R} ${s.rj}</b><span class="cf">${shape("G", 11)}${bw.G}</span><span class="cf">${shape("A", 11)}${bw.A}</span><span class="cf">${shape("R", 11)}${bw.R}</span><span class="cf">${shape("P", 11)}${bw.P}</span></div>
 <table class="rtp"><thead><tr><th>${t("Athlete", "एथलीट")}</th>${TESTS.map(te => `<th>${te.n}</th>`).join("")}<th>${t("Rec.", "दर्ज")}</th></tr></thead><tbody>
 ${ATH.map(
   a =>
     `<tr><td><b>${esc(a.name)}</b><br><span style="font-size:8.5pt;color:#5F646D">${a.age} · ${a.g}${a.school ? "<br>" + esc(a.school) : ""}</span></td>${TESTS.map(
       te => {
         const b = bandOf(a, te.id);
         const r = a.r[te.id];
         return `<td><span class="cv">${shape(b, 11)}<span style="${b === "A" ? "font-style:italic;font-weight:400" : ""}">${b === "G" ? fmtV(te, r.best).v : b === "A" ? "≈" + fmtV(te, r.best).v : "-"}</span></span></td>`;
       },
     ).join("")}<td><b>${athSummary(a).rec}/10</b></td></tr>`,
 ).join("")}
 </tbody></table>
 <div><h3>${t("Tests", "टेस्ट")}</h3><div class="key">${TESTS.map(te => `<span><b>${te.n}</b> ${esc(te.en)} (${te.id === "run" ? "min" : UNIT[te.u] || te.u})</span>`).join("")}</div></div>
 <div><h3>${t("Re-test suggested", "दोबारा टेस्ट सुझाया")}</h3><ul>${
   retestList()
     .map(x => `<li><b>${esc(x.a.name)} · ${tname(x.a, x.te)}:</b> ${esc(x.why)}</li>`)
     .join("") || `<li>${t("None", "कोई नहीं")}</li>`
 }</ul></div>
 <p class="nb">${t("Raw measurements only. No grades, percentiles or norms. ≈ = estimate. (= not recorded or rejected.", "केवल वास्तविक माप। कोई ग्रेड, पर्सेंटाइल या मानक नहीं। ≈ = अनुमान।) = दर्ज नहीं या अस्वीकृत।")}</p>
 </div>${pdfFoot(i, n, false)}</section>`;
}

export function consentPage(a, sigUrl) {
  const c = a.consent;
  const items = consentItems(a);
  return `<section class="page">${pdfHead(t("Consent form", "सहमति फ़ॉर्म"))}<div class="pb" style="gap:4mm">
 <div class="det"><div class="nm"><span>${t("Athlete", "एथलीट")}</span><b>${esc(a.name)}</b></div><div><span>${t("Age · Gender", "आयु · लिंग")}</span><b>${a.age} · ${a.gender === "F" ? t("Female", "महिला") : a.gender === "M" ? t("Male", "पुरुष") : t("Other", "अन्य")}</b></div><div><span>${t("School", "स्कूल")}</span><b>${esc(a.school) || "-"}</b></div><div><span>${t("Programme ID", "कार्यक्रम ID")}</span><b>${a.idType && a.idType !== "LOCAL" ? esc(a.idType + " · " + (a.externalId || "-")) : t("Not provided", "उपलब्ध नहीं")}</b></div></div>
 <p style="font-size:8.5pt;line-height:1.45">${c.minor ? t("The athlete is under 18. This consent is given by the athlete's parent or guardian.", "एथलीट 18 वर्ष से कम है। यह सहमति एथलीट के माता-पिता या अभिभावक द्वारा दी गई है।") : t("This consent is given by the athlete.", "यह सहमति एथलीट द्वारा दी गई है।")}</p>
 <div style="display:flex;flex-direction:column;gap:2.4mm">${items.map(it => `<div style="display:grid;grid-template-columns:6mm 1fr;gap:2mm;font-size:8.5pt;line-height:1.4"><b style="font-size:12pt;line-height:1">${c.items[it.k] ? "☑" : "☐"}</b><span>${t(it.en, it.hi)}</span></div>`).join("")}</div>
 <p style="font-size:8.5pt;color:#5F646D">${t("Consent can be withdrawn at any time by telling the assessor or the school. Data is handled under SAI's data-protection procedures.", "सहमति किसी भी समय मूल्यांकनकर्ता या स्कूल को बताकर वापस ली जा सकती है। डेटा SAI की डेटा-सुरक्षा प्रक्रियाओं के अनुसार संभाला जाता है।")}</p>
 <div style="display:grid;grid-template-columns:1fr 1fr;gap:10mm;margin-top:4mm"><div><div style="height:22mm;border-bottom:1pt solid #111318;display:flex;align-items:flex-end">${sigUrl ? `<img src="${sigUrl}" alt="" style="max-height:21mm;max-width:100%">` : ""}</div><div style="font-size:8.5pt;margin-top:1.4mm"><b>${esc(c.signer)}</b> · ${relLabel(c.rel)}<br><span style="color:#5F646D">${t("Signed", "हस्ताक्षर")} ${new Date(c.at).toLocaleString(state.lang === "hi" ? "hi-IN" : "en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}</span></div></div>
 <div><div style="height:22mm;border-bottom:1pt solid #111318"></div><div style="font-size:8.5pt;margin-top:1.4mm"><b>${esc(c.assessor) || "-"}</b> · ${t("Assessor", "मूल्यांकनकर्ता")}</div></div></div>
 </div>${pdfFoot(1, 1, false).replace(/<div class="sig">[\s\S]*?<\/div><div class="fl">/, '<div class="fl">')}</section>`;
}
