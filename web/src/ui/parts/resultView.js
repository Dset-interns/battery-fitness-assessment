// @ts-nocheck
// A stored result as the pages show it: short reason, method, details.
import { cellKey } from "../../app/roster.js";
import { state } from "../../app/state.js";
import { rules } from "../../protocol/active.js";
import { permittedAttempts } from "../../protocol/profiles.js";
import { validLegs } from "../../report/legs.js";
import { t } from "../../shared/i18n.js";
import { meterHtml } from "./meterView.js";
import { replacedLine } from "../screens/testAttempts.js";
import { X } from "../texts.js";
import { storedHeightView } from "../../vision/heightVertex.js";
import { attemptsView } from "../../scoring/attempts.js";
import { renderAudit, renderMethod, renderReason } from "../../scoring/reasons.js";

// ---- Data adapter: real result objects -> design shape -------------------- Why an attempt was rejected, in the
// language the screen is in now (the words are made here, from the stored code and its numbers).
export function shortWhy(x) {
  let s =
    x && x.reasons && x.reasons[0]
      ? renderReason(x.reasons[0], state.lang)
      : (x && x.legacy && x.legacy.method) || t("Rejected", "अस्वीकृत");
  if (x && x.reasons && x.reasons[0] && x.reasons[0].code === "LEGACY_TEXT" && x.legacy && x.legacy.method)
    s = x.legacy.method; // an older record: its own words, as they were
  s = s.replace(/^[^A-Za-z0-9ऀ-ॿ]+/, "");
  return s.length > 170 ? s.slice(0, 167) + "…" : s;
}

// How a valid result was measured, as words. An older record whose method could not be read shows its own text.
export function methodText(r) {
  return (
    (r.method && r.method.code === "LEGACY_TEXT" && r.legacy && r.legacy.method
      ? r.legacy.method
      : renderMethod(r.method, state.lang)) + scaleText(r)
  );
}

// The broad jump's two scales (kept in its audit): the A4 sheet and the athlete's height, and how far apart they
// are, shown with the attempt.
function scaleText(r) {
  const p = r && r.audit && r.audit[0] && r.audit[0].params;
  if (!p || !("bodyMmPerPx" in p)) return "";
  const sh = p.sheetMmPerPx;
  const b = p.bodyMmPerPx;
  if (sh != null && b != null)
    return (
      " · " +
      t(
        `Scale: A4 sheet ${sh} mm/px, athlete's height ${b} mm/px, ${p.scaleOffPct} % apart`,
        `स्केल: A4 शीट ${sh} mm/px, एथलीट की ऊँचाई ${b} mm/px, ${p.scaleOffPct} % का अंतर`,
      )
    );
  if (sh != null)
    return (
      " · " +
      t(
        `Scale: A4 sheet ${sh} mm/px (no height scale: no camera height from today, or no 1.5 s stand)`,
        `स्केल: A4 शीट ${sh} mm/px (ऊँचाई स्केल नहीं: आज की कैमरा ऊँचाई नहीं, या 1.5 सेकंड खड़े नहीं रहे)`,
      )
    );
  if (b != null)
    return " · " + t(`Scale: athlete's height ${b} mm/px (no sheet)`, `स्केल: एथलीट की ऊँचाई ${b} mm/px (शीट नहीं)`);
  return "";
}

function isManualEntry(x) {
  return !!(x && x.method && (x.method.code === "METHOD_MANUAL_ENTRY" || x.method.code === "METHOD_MANUAL_OVERRIDE"));
}

export function adaptResult(a, te) {
  if (te.m === "planned") return { status: "notrec", reason: X("plan"), method: X("plan"), attempts: [] };
  const stored = state.results[cellKey(a.id, te.key)];
  if (!stored) return { status: "notrec", reason: X("notRun"), method: "", attempts: [] };
  // A height stored as GREEN from an estimated or unknown head top is shown as AMBER (render time only; the stored
  // copy is not changed)
  const r = te.key === "height" ? storedHeightView(stored) : stored;
  const hist = r.attemptsHistory?.length ? r.attemptsHistory : [r];
  // Only the attempts that count make the score: the first N permitted, not those the assessor set aside (KHOJ;
  // ruling C23). The others are listed, marked, with the audit line naming the replaced attempt.
  const view = attemptsView(hist, permittedAttempts(rules(a.raw), te.key).count);
  // recorded only in an earlier assessment
  if (r.earlierOnly) return { status: "notrec", reason: X("notRun"), method: "", attempts: [] };
  const attempts = view.entries
    .filter(e => e.status !== "earlier")
    .map(e => {
      const x = e.attempt;
      const video = x.video || null;
      const note = replacedLine(e, view);
      if (e.status === "superseded") return { ok: 0, superseded: true, v: x.value, note, video };
      if (e.status === "technical") return { ok: 0, why: shortWhy(x), tech: true, note, video };
      if (e.status === "retaken")
        return { ok: 0, set: true, v: x.valid && x.value != null ? x.value : null, note, video };
      if (e.status === "not_counted")
        return {
          ok: 0,
          beyond: true,
          note: t("Not counted: only the first attempts count", "गिना नहीं गया: केवल पहले प्रयास गिने जाते हैं"),
          video,
        };
      // What this one attempt was rated and why (tapped open in the list): its band, its own reasons, how it was
      // measured.
      const det = {
        conf: x.confidence || "",
        whys: (x.reasons || []).map(q => renderReason(q, state.lang)),
        how: x.method ? methodText(x) : "",
        meter: meterHtml({
          lang: state.lang,
          testKey: te.key,
          meter: x.meter,
          confidence: x.confidence,
          reasons: x.reasons,
        }),
      };
      return x.valid && x.value !== null
        ? { v: x.value, ok: 1, note, video, det }
        : { ok: 0, why: shortWhy(x), note, video, det };
    });
  if (r.retakePending)
    return {
      status: "notrec",
      reason: t("Retake pending: record a new attempt", "दोबारा लेना बाकी: नया प्रयास रिकॉर्ड करें"),
      method: "",
      attempts,
    };
  if (!(r.valid && r.value !== null)) {
    const why = shortWhy(r);
    // technical attempts used no attempt
    const used = attempts.filter(x => !x.set && !x.beyond && !x.superseded && !x.tech).length;
    return {
      status: "rejected",
      band: "R",
      reason: used > 1 ? `${t("All", "सभी")} ${used} ${t("attempts rejected", "प्रयास अस्वीकृत")}: ${why}` : why,
      method: "",
      attempts,
      retest: `${why}. ${t("Fix this, then re-test.", "इसे ठीक करके दोबारा टेस्ट करें।")}`,
    };
  }
  const manual = isManualEntry(r);
  const band = (!manual && r.confidence === "GREEN") || (manual && te.m === "manual") ? "G" : "A";
  let reason;
  let limit;
  let retest;
  if (manual)
    reason =
      te.id === "weight" ? X("scale") : te.id === "mball" ? X("tape") : te.id === "run" ? X("watch") : X("manual");
  else if (te.id === "sprint") reason = band === "G" ? X("sprintM") : X("sprintA");
  else if (te.id === "shuttle") reason = X("shuttleA");
  else if (te.id === "run") reason = band === "G" ? X("runM") : X("runA");
  else if (te.id === "mball") reason = band === "G" ? X("ballM") : X("ballA");
  else if (te.id === "situps") reason = X("reps");
  else if (
    te.id === "height" &&
    band === "A" &&
    r.method &&
    ["METHOD_HEIGHT_TAPE", "METHOD_HEIGHT_A4", "METHOD_HEIGHT_WALL"].includes(r.method.code)
  )
    reason = X("scaleAmber"); // a scale from the sheet was used: the words must not say there was none
  else if (
    te.id === "vjump" &&
    band === "A" &&
    r.valid &&
    r.method &&
    r.method.code === "METHOD_VJUMP" &&
    r.reasons &&
    r.reasons.length &&
    !r.reasons.some(x => /^NO_TAPE_REFERENCE/.test(x.code || ""))
  )
    reason = X("scaleAmber"); // the jump the same: no reason says the scale was missing
  else reason = band === "G" ? X("measured") : X("estimate");
  if (te.id === "height" && !manual) limit = X("limHair");
  if (te.id === "vjump" && !manual && band === "A") limit = X("limFps");
  if (te.id === "sprint") limit = X("limSprint");
  if (te.id === "shuttle") limit = X("limShuttle");
  if (te.id === "run" && !manual) limit = X("limRun");
  if (te.id === "mball" && !manual) limit = X("limBall");
  if (te.id === "sprint" && band === "A") retest = X("retSprint");
  else if (te.id === "mball" && band === "A" && !manual) retest = X("retBall");
  else if (
    band === "A" &&
    te.m === "ai" &&
    !manual &&
    te.id !== "vjump" &&
    te.id !== "situps" &&
    te.id !== "shuttle" &&
    te.id !== "run"
  ) {
    retest =
      te.id === "height"
        ? t("Set the scale with the A4 sheet, then re-measure for a measured result", "A4 शीट से स्केल तय करें, फिर मापें")
        : t(
            "Place a physical reference (floor tape or box scale) in frame, then re-test for a measured result",
            "फ़्रेम में भौतिक संदर्भ (फ़र्श टेप / बॉक्स स्केल) रखकर दोबारा टेस्ट करें",
          );
  }
  // Every amber result says why, from the stored reasons (KI-006); a green one has none.
  const whys = band === "A" ? (r.reasons || []).map(x => renderReason(x, state.lang)) : [];
  const out = {
    status: "rec",
    band,
    best: r.value,
    reason,
    whys,
    method: methodText(r),
    limit,
    retest,
    attempts,
    photo: r.photo || null,
    legs: te.id === "shuttle" && validLegs(r.legs) ? r.legs : null,
  };
  if (te.id === "situps") {
    // The rep list comes from the structured audit: the rep number, the rule id and the foul codes, never from
    // reading words.
    out.fouls = (r.audit || [])
      .filter(x => x.code === "REP_FOUL" || x.code === "REP_INCOMPLETE" || x.code === "REP_IN_PROGRESS")
      .map(x =>
        x.code === "REP_FOUL"
          ? {
              rep: x.params.n,
              rule: x.rule || "",
              t: (x.params.fouls || []).map(c => renderReason({ code: c }, state.lang)).join(" · "),
            }
          : { rep: x.params.n, rule: "", t: renderAudit(x, state.lang) },
      );
  }
  return out;
}
