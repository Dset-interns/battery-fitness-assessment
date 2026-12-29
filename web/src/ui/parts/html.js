// @ts-nocheck
// Small pieces of markup: safe text, icons, chips, bars.
import { t } from "../../shared/i18n.js";
import { BW } from "../texts.js";
import { ICON } from "./kit.js";
import { bandOf, fmtV } from "./values.js";

// No long dashes in anything shown: a pair around a phrase becomes brackets, one between two parts becomes a
// colon. (The scoring functions are frozen, so their texts are cleaned where they are shown.)
export const noDash = s =>
  String(s ?? "")
    .replace(/\s—\s(.+?)\s—\s/g, " ($1) ")
    .replace(/\s—\s/g, ": ")
    .replace(/—/g, "-");

export const esc = v =>
  String(v ?? "").replace(
    /[&<>"']/g,
    c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );

// ---- Icons, shapes, logos -----------------------------------------------
export const sv = (p, s = 24, w = 2) =>
  `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;

export function shape(b, s = 16) {
  const v = `width="${s}" height="${s}" viewBox="0 0 16 16" class="sh ${b}" aria-hidden="true"`;
  if (b === "G") return `<svg ${v}><circle cx="8" cy="8" r="6.5" fill="currentColor"/></svg>`;
  if (b === "A") return `<svg ${v}><path d="M8 1.2l7 12.6H1z" fill="currentColor"/></svg>`;
  if (b === "R")
    return `<svg ${v}><path d="M3 3l10 10M13 3L3 13" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>`;
  if (b === "N")
    return `<svg ${v}><path d="M3.5 8h9" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>`;
  return `<svg ${v}><circle cx="8" cy="8" r="5.6" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="2.6 2.1"/></svg>`;
}

export const chipH = (b, label) =>
  `<span class="k-pill k-${{ G: "g", A: "a", R: "r" }[b] || "n"}">${shape(b, 13)}${label || BW()[b]}</span>`;

export const triH = '<span class="tri" aria-hidden="true"><i></i><i></i><i></i></span>';

export const LOGO = {
  sai: sub =>
    `<div class="sai"><span class="lg"><img src="sai-logo.png" alt="SAI"></span><div><b>Sports Authority of India</b><span>${sub || t("Battery Fitness Assessment", "बैटरी फिटनेस मूल्यांकन")}</span></div></div>`,
  dset: txt =>
    `<span class="dset"><img src="dset_logo.png" alt="DSeT Consulting">${txt || t("Built by DSeT Consulting", "DSeT Consulting द्वारा निर्मित")}</span>`,
};

export const barH = (title, sub, right = "", cls = "") =>
  `<header class="bar ${cls}"><button class="k-round" data-act="back" aria-label="${t("Back", "वापस")}">${ICON.back}</button><h1>${title}${sub ? `<small>${sub}</small>` : ""}</h1>${right}</header>`;

export const icoH = (i, bg) => `<span class="k-ico" ${bg ? `style="background:${bg}"` : ""}>${i}</span>`;

export function valH(a, te, cls = "") {
  const r = a.r[te.id];
  const b = bandOf(a, te.id);
  if (b === "R") return `<div class="val rej ${cls}"><span class="w">${t("Rejected", "अस्वीकृत")}</span></div>`;
  if (b === "P" || b === "N")
    return `<div class="val nr ${cls}"><span class="w">${b === "N" ? t("Not available yet", "अभी उपलब्ध नहीं") : t("Not recorded", "दर्ज नहीं")}</span></div>`;
  const f = fmtV(te, r.best);
  if (b === "A")
    return `<div class="val est ${cls}"><span class="ap">≈</span><span class="v">${f.v}</span><span class="u">${f.u}</span></div>`;
  return `<div class="val ${cls}"><span class="v">${f.v}</span><span class="u">${f.u}</span></div>`;
}

export const parH = a => {
  const f = (c, sr) =>
    c
      ? `${c} cm (${sr === "measured" ? t("measured", "मापी") : t("self-reported", "स्वयं बताई")})`
      : t("not recorded", "दर्ज नहीं");
  return `${t("Mother", "माँ")} ${f(a.motherCm, a.motherSrc)} · ${t("Father", "पिता")} ${f(a.fatherCm, a.fatherSrc)}`;
};
