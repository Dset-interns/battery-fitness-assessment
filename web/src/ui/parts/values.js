// @ts-nocheck
// Results, times and dates as text, and the colour of a result.
import { state } from "../../app/state.js";
import { rules } from "../../protocol/active.js";
import { formatMinSec } from "../../shared/format.js";
import { t } from "../../shared/i18n.js";
import { UNIT, dT } from "../../tests/batteryTests.js";

export function bandOf(a, tid) {
  const r = a.r[tid];
  const te = dT(tid);
  if (te.m === "planned") return "N";
  if (r.status === "rejected") return "R";
  if (r.status === "notrec") return "P";
  return r.band;
}

// The ball's weight comes from the rules in force (KHOJ Test 6: male 2 kg, female 1 kg; the Concept Note differs
// for boys under 12).
export function ballWeightHtml(a) {
  const kg = rules(a.raw || {}).ballKg;
  return `<div><span class="k-pill ${kg ? "k-n" : "k-a"}">${kg ? t("Ball for this athlete: ", "इस एथलीट के लिए गेंद: ") + kg + " kg" : t("Ball weight not set: gender needed", "गेंद का वज़न तय नहीं: लिंग चाहिए")}</span></div>`;
}

export function fmtV(te, v) {
  if (v == null) return { v: "", u: "" };
  if (te.id === "run") return { v: formatMinSec(v), u: "min" };
  if (te.id === "situps") return { v: String(Math.round(v)), u: UNIT.reps };
  const n = +v;
  if (te.id === "weight") return { v: String(Math.round(n)), u: "kg" }; // nearest kg
  if (te.id === "mball") return { v: (n / 100).toFixed(2), u: "m" }; // metres and centimetres
  if (te.id === "sprint" || te.id === "shuttle") return { v: n.toFixed(2), u: "s" }; // two decimals
  return { v: te.id === "height" || !Number.isInteger(n) ? n.toFixed(1) : String(n), u: UNIT[te.u] || te.u };
}

export const fmtS = (te, v) => {
  const f = fmtV(te, v);
  return f.v + " " + f.u;
};

export const fmtDate = d =>
  new Date(d + "T00:00").toLocaleDateString(state.lang === "hi" ? "hi-IN" : "en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

// ---- Attempts and the assessor's retake (KHOJ: best of the permitted attempts; ruling C23). The rules are in
// src/scoring/attempts.js and src/protocol/. ---- The line that names the attempt a retake set aside, or the one a
// new attempt replaced, made from the stored reason code in the language of the moment. The time an attempt was
// recorded, for the audit lines (the clock of the phone, in the page's local time).
export function timeText(ms) {
  return typeof ms === "number"
    ? new Date(ms).toLocaleString(state.lang === "hi" ? "hi-IN" : "en-GB", { dateStyle: "short", timeStyle: "short" })
    : "–";
}

// BMI from the recorded height (cm) and weight (kg). Ruling C44: the universal scale is shown with the score, for
// every age, as indicative. The bands and the marker come from src/report/bmiScale.js. For an athlete under 18 an
// age-and-sex-specific reference is not applied, and the card says so (organiser question c,
// docs/requirements/ORGANISER_QUESTIONS.md, still open).
export function bmiOf(a) {
  const h = a.r.height;
  const w = a.r.weight;
  if (!h || !w || h.status !== "rec" || w.status !== "rec") return null;
  const hc = +h.best;
  const wk = +w.best;
  if (!(hc >= 100 && hc <= 220 && wk >= 15 && wk <= 200)) return { bad: true };
  return { v: Math.round((wk / (hc / 100) ** 2) * 10) / 10, est: bandOf(a, "height") === "A" };
}
