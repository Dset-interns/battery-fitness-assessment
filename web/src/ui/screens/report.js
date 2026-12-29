// @ts-nocheck
// The report card of one athlete.
import { athSummary, headline, spreadOf } from "../../app/roster.js";
import { state } from "../../app/state.js";
import { ATH, VW, curA } from "../../app/view.js";
import { vidStats } from "../../capture/scoreAndSave.js";
import { BMI_AXIS, bmiScale } from "../../report/bmiScale.js";
import { legRows } from "../../report/legs.js";
import { safeName } from "../../report/saveFile.js";
import { t } from "../../shared/i18n.js";
import { fmtMB } from "../../storage/videoStore.js";
import { GROUPS, TESTS, dT, tname, tsub } from "../../tests/batteryTests.js";
import { LOGO, barH, chipH, esc, parH, shape, triH, valH } from "../parts/html.js";
import { ICON } from "../parts/kit.js";
import { bandOf, bmiOf, fmtDate, fmtS, fmtV } from "../parts/values.js";
import { BW } from "../texts.js";
import { relLabel } from "./consent.js";

function bmiH(a) {
  const b = bmiOf(a);
  if (!b) return "";
  if (b.bad)
    return `<div class="bmi"><p>${t("BMI is not shown: check the recorded height and weight.", "BMI नहीं दिखाया गया: दर्ज ऊँचाई और वज़न जाँचें।")}</p></div>`;
  const sc = bmiScale(b.v, a.age);
  const v = sc.value;
  const name = {
    UNDER: t("Underweight", "कम वज़न"),
    NORMAL: t("Normal", "सामान्य"),
    OVER: t("Overweight", "अधिक वज़न"),
    OBESE: t("Obese", "मोटापा"),
  };
  const X = f => 6 + f * 288;
  const axis = BMI_AXIS.max - BMI_AXIS.min;
  const at = q => X((Math.min(BMI_AXIS.max, Math.max(BMI_AXIS.min, q)) - BMI_AXIS.min) / axis);
  const lo = x => (x.from === null ? BMI_AXIS.min : x.from);
  const hi = x => (x.to === null ? BMI_AXIS.max : x.to);
  const scale = `<svg viewBox="0 0 300 40" role="img" aria-label="BMI ${v} ${name[sc.current]}">${sc.bands.map(x => `<rect x="${at(lo(x)).toFixed(1)}" y="16" width="${(at(hi(x)) - at(lo(x))).toFixed(1)}" height="9" fill="${x.current ? "var(--k-accent)" : "var(--k-chip)"}" stroke="var(--k-grey)" stroke-width=".6"/><text x="${((at(lo(x)) + at(hi(x))) / 2).toFixed(1)}" y="36" text-anchor="middle" font-size="7" fill="var(--k-grey)">${name[x.key]}</text>`).join("")}${sc.bands
    .slice(1)
    .map(
      x =>
        `<text x="${at(x.from).toFixed(1)}" y="13" text-anchor="middle" font-size="6.5" fill="var(--k-grey)">${x.from}</text>`,
    )
    .join("")}<path d="M${X(sc.markerFraction).toFixed(1)} 26 l-4 -7 h8 z" fill="var(--k-ink)"/></svg>`;
  const note = t(
    "Universal BMI scale. Indicative only, not a diagnosis.",
    "सार्वभौमिक BMI पैमाना। केवल संकेतात्मक, निदान नहीं।",
  );
  const young = sc.ageReferenceNotApplied
    ? " " +
      t(
        "For athletes under 18 an age- and sex-specific reference is not applied; read the band with care.",
        "18 वर्ष से कम के एथलीट के लिए आयु और लिंग आधारित संदर्भ लागू नहीं है; श्रेणी को सावधानी से पढ़ें।",
      )
    : "";
  return `<div class="bmi"><div class="bmi-h"><span class="l">BMI</span><b>${b.est ? "≈ " : ""}${v.toFixed(1)}</b><span class="u">kg/m²</span><span class="bd">${name[sc.current]} · ${t("indicative", "संकेतात्मक")}</span></div>${scale}<p>${note}${young}${b.est ? " " + t("Based on an estimated height.", "अनुमानित ऊँचाई पर आधारित।") : ""}</p></div>`;
}

function donutH(sm) {
  const segs = [
    [sm.g, "var(--green)"],
    [sm.am, "var(--amber-mark)"],
    [sm.rj, "var(--red)"],
    [sm.nr, "var(--k-line)"],
  ];
  let off = 25;
  const arcs = segs
    .filter(x => x[0] > 0)
    .map(([n, c]) => {
      const L = (n / 10) * 100;
      const d = Math.max(L - 1, 0.1);
      const e = `<circle cx="21" cy="21" r="15.9155" fill="none" stroke="${c}" stroke-width="5" stroke-dasharray="${d} ${100 - d}" stroke-dashoffset="${off}"/>`;
      off -= L;
      return e;
    })
    .join("");
  return `<svg viewBox="0 0 42 42" class="dn" role="img" aria-label="${sm.rec} ${t("of 10 recorded", "/10 दर्ज")}"><circle cx="21" cy="21" r="15.9155" fill="none" stroke="var(--k-chip)" stroke-width="5"/>${arcs}<text x="21" y="22.6" text-anchor="middle" font-family="var(--font-num)" font-weight="700" font-size="10" fill="var(--k-ink)">${sm.rec}<tspan font-size="5.2" fill="var(--k-grey)">/10</tspan></text><text x="21" y="28.4" text-anchor="middle" font-size="3.4" fill="var(--k-grey)">${t("recorded", "दर्ज")}</text></svg>`;
}

// Attempts mini chart: every attempt on a line, best marked, spread stated. Raw data only.
function attH(te, r) {
  const W = 150;
  const y = 17;
  const dash = `<svg viewBox="0 8 ${W} 18" class="ac" aria-hidden="true"><line x1="4" y1="${y}" x2="${W - 4}" y2="${y}" stroke="var(--k-grey)" stroke-width="1.4" stroke-dasharray="3 3"/></svg>`;
  if (te.m === "planned" || !r.attempts || !r.attempts.length) return dash;
  // set aside, beyond the permitted number, or replaced: listed in the retakes box, not plotted as attempts
  const at = r.attempts.filter(x => !(x.set || x.beyond || x.superseded));
  if (te.id === "situps" && r.status === "rec") {
    const fo = (r.fouls || []).map(f => f.rep);
    const d = Math.max(Math.round(r.best) + fo.length, 1);
    const w = (W - 8) / d;
    const bars = Array.from({ length: d }, (_, k) => {
      const f = fo.includes(k + 1);
      return `<rect x="${(4 + k * w + 0.3).toFixed(2)}" y="${f ? 2 : 8}" width="${Math.max(w - 0.8, 1).toFixed(2)}" height="${f ? 24 : 18}" rx=".8" fill="${f ? "var(--red)" : "var(--green)"}"/>`;
    }).join("");
    return `<svg viewBox="0 0 ${W} 24" class="ac" aria-hidden="true">${bars}</svg><em>${d} ${t("seen", "मिले")} · ${fo.length} ${t("not counted", "नहीं गिने")}</em>`;
  }
  const ok = at.filter(x => x.ok);
  const nrej = at.length - ok.length;
  if (!ok.length)
    return `<svg viewBox="0 0 ${W} 24" class="ac" aria-hidden="true">${at.map((x, k) => `<path d="M${36 + k * 16} ${y - 5}l9 9m0-9l-9 9" stroke="var(--red)" stroke-width="2.4" stroke-linecap="round" fill="none"/>`).join("")}</svg><em>${nrej} ${t("of", "/")} ${at.length} ${t("rejected", "अस्वीकृत")}</em>`;
  const v = ok.map(x => x.v);
  const mn = Math.min(...v);
  const mx = Math.max(...v);
  const pad = Math.max((mx - mn) * 0.6, te.id === "height" || te.id === "weight" ? 0.5 : 2);
  const lo = mn - pad;
  const hi = mx + pad;
  const span = W - 30 - (nrej ? 16 : 0);
  const X = q => 15 + ((q - lo) / (hi - lo)) * span;
  const band =
    ok.length > 1
      ? `<rect x="${X(mn).toFixed(1)}" y="${y - 4.5}" width="${(X(mx) - X(mn)).toFixed(1)}" height="9" rx="4.5" fill="var(--k-soft)"/>`
      : "";
  const dots = ok
    .map(x => {
      const b = x.v === r.best;
      const cx = X(x.v).toFixed(1);
      return `<circle cx="${cx}" cy="${y}" r="${b ? 4.6 : 3.4}" fill="${b ? "var(--k-accent)" : "var(--k-card)"}" stroke="${b ? "var(--k-accent)" : "var(--k-grey)"}" stroke-width="1.8"/><text x="${cx}" y="8" text-anchor="middle" font-size="8" font-family="var(--font-num)" font-weight="${b ? 700 : 500}" fill="var(--k-ink)">${fmtV(te, x.v).v}</text>`;
    })
    .join("");
  const rej = nrej
    ? `<path d="M${W - 14} ${y - 4}l8 8m0-8l-8 8" stroke="var(--red)" stroke-width="2.2" stroke-linecap="round" fill="none"/>`
    : "";
  const cap =
    ok.length > 1
      ? `${at.length} ${t("attempts", "प्रयास")} · ${t("spread", "अंतर")} ${fmtS(te, mx - mn)}`
      : t("1 reading", "1 रीडिंग");
  return `<svg viewBox="0 0 ${W} 24" class="ac" aria-hidden="true"><line x1="4" y1="${y}" x2="${W - 4}" y2="${y}" stroke="var(--k-line)" stroke-width="1.4"/>${band}${dots}${rej}</svg><em>${cap}${nrej ? ` · ${nrej} ${t("rejected", "अस्वीकृत")}` : ""}</em>`;
}

function recRow(a, te, live) {
  const r = a.r[te.id];
  const b = bandOf(a, te.id);
  const bw = BW();
  const sub = tsub(a, te);
  const lbl = b === "N" ? t("Planned", "प्रस्तावित") : bw[b];
  const inner = `<span class="n">${te.n}</span><span class="t"><b>${tname(a, te)}</b>${sub ? `<small>${sub}</small>` : ""}</span><span class="v">${valH(a, te)}</span><span class="c"><span class="cf ${b}">${shape(b, 13)}${lbl}</span></span><span class="a">${attH(te, r)}</span><span class="m">${b === "A" ? `<b>${t("Estimate", "अनुमान")}</b> · ` : ""}${esc(r.reason)}${r.whys && r.whys.length ? `<br>${r.whys.slice(0, 2).map(esc).join("<br>")}` : ""}</span>`;
  const al = `${tname(a, te)}: ${b === "G" || b === "A" ? fmtS(te, r.best) : bw[b]}`;
  return live
    ? `<button class="rec-r ${b}" id="tc-${te.id}" data-act="sheet" data-t="${te.id}" aria-label="${esc(al)}">${inner}</button>`
    : `<div class="rec-r ${b}">${inner}</div>`;
}

// The 4 x 10 m shuttle's four legs and the total, on the report card (and so in the PDF, which prints the same
// body). Nothing for any other test, or for a shuttle result without legs (an older attempt, or one typed in by
// hand).
function shuttleLegsBox(a) {
  const r = a.r.shuttle;
  const v = r && r.status === "rec" ? legRows(r.legs) : null;
  if (!v) return "";
  const li = l =>
    `<li><span class="rp" style="color:var(--k-ink)">${t("Leg", "चरण")} ${l.n}</span>${l.time} s · ${l.out ? t("to the far line", "दूर की रेखा तक") : t("back to the start line", "वापस शुरुआती रेखा तक")}</li>`;
  return `<div class="rec-box"><h3>${t("4 × 10 m shuttle: the four legs", "4 × 10 मी शटल: चारों चरण")}</h3><ul>${v.legs.map(li).join("")}<li><b>${t("Total", "कुल")} ${v.total} s</b></li></ul></div>`;
}

// Every retake the assessor made (with the reason and the attempt that replaced it) and every Height or Weight
// reading that a later one replaced (with its time), for the report card and the PDF (owner decision 8 Dec: every
// retake shows on the report with its reason).
function retakesBox(a) {
  const items = [];
  TESTS.forEach(te =>
    (a.r[te.id].attempts || []).forEach((x, k) => {
      if ((x.set || x.superseded) && x.note)
        items.push(`<li><b>${tname(a, te)}</b> · ${t("attempt", "प्रयास")} ${k + 1}: ${esc(x.note)}</li>`);
    }),
  );
  return items.length
    ? `<div class="rec-box" id="retakesBox"><h3>${t("Retakes and replaced readings", "पुनः लिए गए और बदले गए रीडिंग")}</h3><ul>${items.join("")}</ul></div>`
    : "";
}

export function recordBody(a, live) {
  const sm = athSummary(a);
  const bw = BW();
  const sit = a.r.situps;
  const leg = [
    ["G", sm.g, `${bw.G} · ${t("measured", "मापे")}`],
    ["A", sm.am, `${bw.A} · ${t("estimate", "अनुमान")}`],
    ["R", sm.rj, bw.R],
    ["P", sm.nr, t("Not recorded or planned", "दर्ज नहीं या प्रस्तावित")],
  ];
  const audit =
    sit.status === "rec"
      ? sit.fouls && sit.fouls.length
        ? sit.fouls
            .map(
              f =>
                `<li><span class="rp">${t("Rep", "रेप")} ${f.rep}</span>${esc(f.t)}${f.rule ? ` · ${t("Rule", "नियम")} ${esc(f.rule)}` : ""}</li>`,
            )
            .join("")
        : `<li>${t("No fouls. Every rep counted.", "कोई फाउल नहीं। हर रेप गिना गया।")}</li>`
      : `<li>${t("Sit-ups were not recorded.", "सिट-अप दर्ज नहीं हुए।")}</li>`;
  const rt = sm.rt
    .map(te => `<li><b>${tname(a, te)}:</b> ${esc(a.r[te.id].retest)}</li>`)
    .concat(sm.lim.map(te => `<li><b>${tname(a, te)}:</b> ${esc(a.r[te.id].limit)}</li>`));
  return `<div class="rec">
 <div class="rec-ath">
  <div class="rec-det"><div class="nm"><span>${t("Athlete", "एथलीट")}</span><b>${esc(a.name)}</b></div><div><span>${t("Age · Gender", "आयु · लिंग")}</span><b>${a.age} · ${a.g}</b></div><div style="grid-column:1/-1"><span>${t("Parental height", "माता-पिता की ऊँचाई")}</span><b style="font-size:.85em;font-weight:600">${parH(a)}</b></div><div><span>${t("School", "स्कूल")}</span><b>${esc(a.school) || "-"}</b></div><div><span>${t("Programme ID", "कार्यक्रम ID")}</span><b>${a.idType === "none" ? t("Not provided", "उपलब्ध नहीं") : esc(a.idType + " · " + (a.idNo || "-"))}</b></div><div><span>${t("Assessed", "मूल्यांकन")}</span><b>${fmtDate(a.date)}</b></div><div style="grid-column:1/-1"><span>${t("Consent", "सहमति")}</span><b style="font-size:.85em;font-weight:600">${a.consent ? `${t("Signed by", "हस्ताक्षर:")} ${esc(a.consent.signer)} (${relLabel(a.consent.rel)}) · ${new Date(a.consent.at).toLocaleDateString(state.lang === "hi" ? "hi-IN" : "en-IN", { day: "numeric", month: "short", year: "numeric" })}` : t("Not recorded", "दर्ज नहीं")}</b></div></div>
  <div class="rec-don">${donutH(sm)}<ul>${leg.map(([b, n, l]) => `<li>${shape(b, 12)}<span>${l}<b>${n}</b></span></li>`).join("")}</ul></div>
 </div>
 <div class="rec-sum">${headline(sm)}</div>
 ${bmiH(a)}
 <div class="rec-tbl">
  <div class="rec-h"><span>#</span><span>${t("Test", "टेस्ट")}</span><span>${t("Result", "परिणाम")}</span><span>${t("Confidence", "विश्वसनीयता")}</span><span>${t("Attempts", "प्रयास")}</span><span>${t("How it was measured", "कैसे मापा गया")}</span></div>
  ${GROUPS.map(g => `<div class="rec-g">${t(g.n[0], g.n[1])}</div>` + g.ids.map(id => recRow(a, dT(id), live)).join("")).join("")}
 </div>
 ${shuttleLegsBox(a)}
 ${retakesBox(a)}
 <div class="rec-two">
  <div class="rec-box"><h3>${t("Sit-up rule audit", "सिट-अप नियम ऑडिट")}</h3><ul>${audit}</ul></div>
  <div class="rec-box"><h3>${t("Re-test suggested", "दोबारा टेस्ट सुझाया")}</h3><ul>${rt.length ? rt.join("") : `<li>${t("None", "कोई नहीं")}</li>`}</ul></div>
 </div>
 ${(() => {
   const v = vidStats(a);
   return v.n
     ? `<p class="nb">${v.n} ${v.n === 1 ? t("attempt video is", "प्रयास वीडियो") : t("attempt videos are", "प्रयास वीडियो")} ${t("kept on the assessor's phone", "मूल्यांकनकर्ता के फ़ोन पर रखे हैं")}. ${v.d === v.n ? t("Every video carries the athlete and coach authenticity declaration.", "हर वीडियो के साथ एथलीट और कोच की प्रामाणिकता घोषणा है।") : `${v.d} ${t("of them carry the athlete and coach authenticity declaration.", "के साथ एथलीट और कोच की प्रामाणिकता घोषणा है।")}`}</p>`
     : "";
 })()}
 <p class="nb">${t("Raw measurements only. No grades, percentiles or norms are applied, because validated Indian norm data does not exist yet. ≈ marks an estimate. ✕ marks a rejected attempt.", "केवल वास्तविक माप। कोई ग्रेड, पर्सेंटाइल या मानक लागू नहीं, क्योंकि मान्य भारतीय मानक डेटा अभी उपलब्ध नहीं है। ≈ अनुमान दर्शाता है। ✕ अस्वीकृत प्रयास दर्शाता है।")}</p>
</div>`;
}

export function reportScreen() {
  const a = curA();
  const i = ATH.indexOf(a);
  const multi = ATH.length > 1;
  const nav2 = multi
    ? `<button class="k-round" data-act="ath" data-d="-1" aria-label="${t("Previous athlete", "पिछला एथलीट")}" ${i ? "" : 'disabled style="opacity:.35"'}>${ICON.back}</button><button class="k-round" data-act="ath" data-d="1" aria-label="${t("Next athlete", "अगला एथलीट")}" ${i < ATH.length - 1 ? "" : 'disabled style="opacity:.35"'}>${ICON.chevRight}</button>`
    : "";
  return `<div class="scr pg sn">${barH(t("Report card", "रिपोर्ट कार्ड"), `${i + 1} ${t("of", "/")} ${ATH.length}`, nav2)}
<main class="main" style="gap:12px">
 <article class="k-card recsheet">
  <div class="rec-top"><div class="grow">${LOGO.sai(t("National Hackathon on AI-Powered Battery Fitness Assessment", "AI-संचालित बैटरी फिटनेस मूल्यांकन पर राष्ट्रीय हैकथॉन"))}</div></div>
  <div class="rec-ti" style="text-align:left"><b style="font-size:var(--t-l)">${t("Battery Fitness Report Card", "बैटरी फिटनेस रिपोर्ट कार्ड")}</b>${triH}</div>
  ${recordBody(a, true)}
  <div class="small">${t("Assessor", "मूल्यांकनकर्ता")}: <b style="color:var(--k-ink)">${esc(state.assessor) || "-"}</b></div>
  <div class="rec-by">${LOGO.dset(t("Assessment platform by DSeT Consulting", "मूल्यांकन प्लेटफ़ॉर्म: DSeT Consulting"))}</div>
 </article>
</main>
<div class="k-bar k-fix k-duo"><button class="k-btn k-main" data-act="modal" data-v="share">${ICON.dl}${t("Download PDF", "PDF डाउनलोड करें")}</button></div></div>`;
}

function plot(te, r) {
  const at = r.attempts.filter(x => x.ok);
  if (!at.length) return "";
  const v = at.map(x => x.v);
  const mn = Math.min(...v);
  const mx = Math.max(...v);
  const pad = Math.max((mx - mn) * 0.6, te.id === "height" || te.id === "weight" ? 0.5 : 2);
  const lo = mn - pad;
  const hi = mx + pad;
  const Xp = x => 24 + ((x - lo) / (hi - lo)) * 272;
  return `<svg viewBox="0 0 320 76" width="100%" role="img" aria-label="${t("Attempts on a line", "प्रयास एक रेखा पर")}"><line x1="8" y1="42" x2="312" y2="42" stroke="var(--k-line)" stroke-width="2" stroke-linecap="round"/>${v.length > 1 ? `<rect x="${Xp(mn)}" y="36" width="${Xp(mx) - Xp(mn)}" height="12" rx="6" fill="var(--k-soft)"/><line x1="${Xp(mn)}" y1="64" x2="${Xp(mx)}" y2="64" stroke="var(--k-grey)" stroke-width="1.5"/><line x1="${Xp(mn)}" y1="59" x2="${Xp(mn)}" y2="69" stroke="var(--k-grey)" stroke-width="1.5"/><line x1="${Xp(mx)}" y1="59" x2="${Xp(mx)}" y2="69" stroke="var(--k-grey)" stroke-width="1.5"/>` : ""}
 ${at
   .map(x => {
     const b = x.v === r.best;
     return `<circle cx="${Xp(x.v)}" cy="42" r="${b ? 9 : 6}" fill="${b ? "var(--k-accent)" : "var(--k-card)"}" stroke="${b ? "var(--k-accent)" : "var(--k-grey)"}" stroke-width="2.5"/><text x="${Xp(x.v)}" y="22" text-anchor="middle" font-size="14" font-family="var(--font-num)" font-weight="${b ? 700 : 500}" fill="var(--k-ink)">${fmtV(te, x.v).v}</text>`;
   })
   .join("")}</svg>`;
}

export function sheetHTML() {
  const a = curA();
  const te = dT(VW.sheet);
  const r = a.r[te.id];
  const b = bandOf(a, te.id);
  const sp = spreadOf(te, r);
  const valid = r.attempts.filter(x => x.ok).length;
  const sub = tsub(a, te);
  const fouls = r.fouls || [];
  const ticks =
    te.id === "situps" && r.status === "rec"
      ? (() => {
          const d = Math.max(Math.round(r.best) + fouls.length, 1);
          const fr = fouls.map(f => f.rep);
          const w = 300 / d;
          return `<svg viewBox="0 0 300 30" width="100%" aria-hidden="true">${Array.from({ length: d }, (_, k) => {
            const f = fr.includes(k + 1);
            return `<rect x="${k * w + 0.8}" y="${f ? 0 : 8}" width="${Math.max(w - 1.6, 1.5)}" height="${f ? 30 : 22}" rx="1.5" fill="${f ? "var(--red)" : "var(--green)"}" opacity="${f ? 1 : 0.85}"/>`;
          }).join("")}</svg>`;
        })()
      : "";
  const canRetest = r.retest || (r.status === "notrec" && te.m !== "planned");
  return `<div class="scrim" data-act="back"></div><div class="k-sheet sheet" role="dialog" aria-modal="true" aria-label="${tname(a, te)}"><div class="k-grab-line"></div>
 <div class="shd"><div class="grow" style="padding-top:8px"><span class="eyebrow">${t("Test", "टेस्ट")} ${te.n} · ${te.m === "ai" ? "AI" : te.m === "manual" ? t("Manual", "मैन्युअल") : t("Planned", "प्रस्तावित")}${sub ? " · " + sub : ""}</span><h2 style="font-size:var(--t-l);line-height:1.25;font-weight:700">${tname(a, te)}</h2></div><button class="k-round" data-act="back" aria-label="${t("Close", "बंद करें")}">${ICON.close}</button></div>
 <div class="sbody">
  <div class="stack" style="gap:8px"><div class="row" style="justify-content:space-between;align-items:flex-end">${valH(a, te, "big")}${chipH(b === "N" ? "P" : b, b === "A" ? t("Amber · estimate", "पीला · अनुमान") : null)}</div><div class="sub">${esc(r.reason)}</div></div>
  ${r.whys && r.whys.length ? `<div class="note am"><span>${shape("A", 18)}</span><span>${r.whys.map(esc).join("<br>")}</span></div>` : ""}
  ${r.limit ? `<div class="note am"><span>${shape("A", 18)}</span><span>${esc(r.limit)}</span></div>` : ""}
  ${
    r.attempts.length
      ? `<div class="sec"><div class="sec-h" style="padding:0"><span class="eyebrow">${r.attempts.length === 1 ? t("1 attempt", "1 प्रयास") : r.attempts.length + " " + t("attempts", "प्रयास")}</span><span class="small">${valid > 1 ? `${t("Spread", "अंतर")} <b class="num" style="color:var(--k-ink)">${fmtS(te, sp)}</b>` : valid === 1 ? t("One valid attempt", "एक वैध प्रयास") : t("No valid attempt", "कोई वैध प्रयास नहीं")}</span></div>${te.id !== "situps" ? plot(te, r) : ""}
   <div>${r.attempts.map((x, k) => `<details class="attd"><summary class="att"><span class="k">${t("Attempt", "प्रयास")} ${k + 1}</span>${x.ok ? `<span class="v">${fmtS(te, x.v)}</span>${x.v === r.best && valid > 1 ? `<span class="k-pill k-n ai">${t("Best", "सर्वश्रेष्ठ")}</span>` : ""}` : x.superseded ? `<span class="k-pill k-n">${t("Replaced", "बदला गया")}</span><span class="v" style="text-decoration:line-through;opacity:.6">${fmtS(te, x.v)}</span>` : x.set ? `<span class="k-pill k-n">${t("Set aside", "अलग रखा")}</span>${x.v != null ? `<span class="v" style="text-decoration:line-through;opacity:.6">${fmtS(te, x.v)}</span>` : ""}` : x.beyond ? `<span class="k-pill k-n">${t("Not counted", "गिना नहीं गया")}</span>` : `${shape("R", 14)}<span class="grow"><b style="color:var(--red)">${t("Rejected", "अस्वीकृत")}</b> · ${esc(x.why)}</span>`}${x.det ? `<span class="chev" aria-hidden="true">›</span>` : ""}</summary>${attDetailHtml(x)}</details>${x.note ? `<div class="small" style="padding:0 0 8px">${esc(x.note)}</div>` : ""}`).join("")}</div></div>`
      : ""
  }
  ${(() => {
    const rows = [];
    r.attempts.forEach((x, k) => {
      if (x.video)
        rows.push(
          `<div class="att"><span class="k">${t("Attempt", "प्रयास")} ${k + 1}</span><span class="grow small">${x.video.localDeleted ? t("Video uploaded; deleted from this phone", "वीडियो अपलोड हुआ; इस फ़ोन से हटाया गया") : x.video.sizeBytes ? `${t("Video saved", "वीडियो सहेजा")} · ${Math.round(x.video.durationSec || 0)} s · ${fmtMB(x.video.sizeBytes)}${x.video.uploaded ? ` · ${t("uploaded", "अपलोड हुआ")}` : ""}${x.video.oversize ? ` · ${t("over the size limit", "आकार सीमा से अधिक")}` : ""}${x.video.decl ? ` · ${t("declared by athlete and coach", "एथलीट और कोच द्वारा घोषित")}` : ""}` : t("Video not stored", "वीडियो सहेजा नहीं गया")}</span>${x.video.sizeBytes && !x.video.localDeleted ? `<button class="k-btn k-link" style="flex:0 0 auto;width:auto;min-height:40px;padding:4px 12px" data-act="dlmedia" data-k="${esc(x.video.key)}" data-n="${esc(safeName(a.name) + "_" + te.id + "_attempt" + (k + 1))}">${ICON.dl}</button>` : ""}</div>`,
        );
    });
    if (r.photo && r.photo.sizeBytes)
      rows.push(
        `<div class="att"><span class="k">${t("Photo", "फोटो")}</span><span class="grow small">${t("Scale display", "मशीन का डिस्प्ले")} · ${fmtMB(r.photo.sizeBytes)}</span><button class="k-btn k-link" style="flex:0 0 auto;width:auto;min-height:40px;padding:4px 12px" data-act="dlmedia" data-k="${esc(r.photo.key)}" data-n="${esc(safeName(a.name) + "_weight_photo")}">${ICON.dl}</button></div>`,
      );
    return rows.length
      ? `<div class="sec"><span class="eyebrow">${t("Recordings kept on this phone", "इस फ़ोन पर रखी रिकॉर्डिंग")}</span><div>${rows.join("")}</div></div>`
      : "";
  })()}
  ${
    te.id === "situps" && r.status === "rec"
      ? `<div class="sec"><span class="eyebrow">${t("Rule audit", "नियम ऑडिट")}</span><div style="font-weight:600">${Math.round(r.best) + fouls.length} ${t("reps detected", "रेप मिले")} · ${Math.round(r.best)} ${t("counted", "गिने गए")} · ${fouls.length} ${t("not counted", "नहीं गिने")}</div>${ticks}
   <div class="tl">${fouls.length ? fouls.map(f => `<div class="ev"><span class="rp">${t("Rep", "रेप")} ${f.rep}</span><span>${esc(f.t)}${f.rule ? ` <span class="small">· ${t("Rule", "नियम")} ${esc(f.rule)}</span>` : ""}</span></div>`).join("") : `<div class="small">${t("No fouls", "कोई फाउल नहीं")}</div>`}</div></div>`
      : ""
  }
  ${r.method ? `<div class="sec"><span class="eyebrow">${t("How it was measured", "कैसे मापा गया")}</span><span>${esc(r.method)}</span></div>` : ""}
 </div>
 <div class="k-bar k-fix k-duo">${canRetest ? `<button class="k-btn k-plain" data-act="back">${t("Close", "बंद करें")}</button><button class="k-btn k-main" data-act="retest" data-t="${te.key}">${t("Re-test now", "अभी दोबारा टेस्ट")}</button>` : `<button class="k-btn k-plain" data-act="back">${t("Close", "बंद करें")}</button>`}</div></div>`;
}

// One attempt opened: how it was rated, each reason it is not green, and how it was measured. Only what is stored
// with that attempt.
function attDetailHtml(x) {
  const d = x.det;
  if (!d) return "";
  const band =
    d.conf === "GREEN"
      ? t("Green", "हरा")
      : d.conf === "AMBER"
        ? t("Amber", "पीला")
        : d.conf === "RED"
          ? t("Red", "लाल")
          : "";
  const why = d.whys.length
    ? `<ul>${d.whys.map(w => `<li>${esc(w)}</li>`).join("")}</ul>`
    : x.ok && d.conf === "GREEN"
      ? `<div>${t("No reason to lower it: this attempt is green.", "कम करने का कोई कारण नहीं: यह प्रयास हरा है।")}</div>`
      : "";
  return `<div class="attx">${band ? `<div><b>${t("Rating", "रेटिंग")}:</b> ${band}</div>` : ""}${why}${d.how ? `<div><b>${t("How it was measured", "कैसे मापा गया")}:</b> ${esc(d.how)}</div>` : ""}${d.meter || ""}</div>`;
}
