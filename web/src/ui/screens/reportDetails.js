// @ts-nocheck
// The report card: the sheet with the details of one result, its picture of the attempts.
import { spreadOf } from "../../app/roster.js";
import { VW, curA } from "../../app/view.js";
import { safeName } from "../../report/saveFile.js";
import { t } from "../../shared/i18n.js";
import { fmtMB } from "../../storage/videoStore.js";
import { dT, tname, tsub } from "../../tests/batteryTests.js";
import { chipH, esc, shape, valH } from "../parts/html.js";
import { ICON } from "../parts/kit.js";
import { bandOf, fmtS, fmtV } from "../parts/values.js";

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
