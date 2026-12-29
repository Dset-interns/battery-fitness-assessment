// @ts-nocheck
// The athlete's height used as a scale: measured, or estimated from the age, and why.
import { cellKey } from "../../app/roster.js";
import { state } from "../../app/state.js";
import { reason as rsn } from "../../scoring/reasons.js";

// Used ONLY as Rung 3b fallback for Sit & Reach / Vertical Jump when the user
// has NOT yet run Test 1 (Height) and has NOT tapped a ruler in frame.
// (Test 1 Height itself NEVER uses this — it measures purely from camera pixels!)
export function getAthleteRefHeightCm(athlete) {
  return refHeightInfo(athlete).cm;
}

// Which height scaled this test, as the reason a result without a tape reference is amber: the athlete's Test 1
// result, or the age table.
export function refHeightReason(athlete) {
  const r = refHeightInfo(athlete);
  return r.fromTest1
    ? rsn("NO_TAPE_REFERENCE", { cm: Number(r.cm.toFixed(1)) })
    : rsn("NO_TAPE_REFERENCE_AGE", { cm: r.cm });
}

export function refHeightInfo(athlete) {
  const res = athlete ? state.results[cellKey(athlete.id, "height")] : null;
  // A saved height outside 90–220 cm is a bad reading and would scale every other test wrongly
  if (res && res.valid !== false && res.value >= 90 && res.value <= 220) return { cm: res.value, fromTest1: true };
  return { cm: ageTableHeightCm(athlete), fromTest1: false };
}

function ageTableHeightCm(athlete) {
  const age = Number(athlete?.age) || 16;
  // Athletes are saved with gender "M" / "F"
  const isMale = /^m/i.test(athlete?.gender || "");
  if (age <= 6) return isMale ? 115 : 114;
  if (age <= 8) return isMale ? 126 : 125;
  if (age <= 10) return isMale ? 137 : 137;
  if (age <= 12) return isMale ? 148 : 149;
  if (age <= 14) return isMale ? 160 : 155;
  if (age <= 16) return isMale ? 167 : 157;
  return isMale ? 170 : 158;
}
